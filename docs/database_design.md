# Database Design — AI WhatsApp Payment Reminder Agent

## 1. Storage Engine & Connection Configuration

Persistence is configured in `app/database/connection.py` using SQLAlchemy 2 and SQLite:

- **Database File:** `data/payment_reminder.db` (created inside `BASE_DIR / "data"`, which is ensured at import time via `mkdir(parents=True, exist_ok=True)`).
- **Engine Configuration:** `create_engine(DATABASE_URL, connect_args={"check_same_thread": False})`.
- **Foreign Key Enforcement:** A SQLAlchemy `@event.listens_for(engine, "connect")` listener (`enable_foreign_keys`) runs `PRAGMA foreign_keys=ON` on every new SQLite connection.
- **Session Factory (`SessionLocal`):** Configured with `autoflush=False`, `autocommit=False`, and `expire_on_commit=False`. All tests inject an isolated in-memory SQLite engine (`sqlite:///:memory:` + `StaticPool`) through the `session_factory` parameter rather than touching the on-disk database.

---

## 2. Entity-Relationship Model

Defined in `app/database/models.py`:

```mermaid
erDiagram
    customers ||--o{ payments : "owns"
    customers ||--o{ reminders : "receives"
    payments ||--o{ reminders : "triggers"

    customers {
        VARCHAR_20 customer_id PK
        VARCHAR_100 full_name "NOT NULL"
        VARCHAR_20 phone "NOT NULL"
        VARCHAR_150 email "NULLABLE"
    }

    payments {
        VARCHAR_20 payment_id PK
        VARCHAR_20 customer_id FK "NOT NULL"
        VARCHAR_50 invoice_number UK "NOT NULL"
        FLOAT amount "NOT NULL, CHECK > 0"
        VARCHAR_10 currency "NOT NULL"
        DATE due_date "NOT NULL"
        VARCHAR_20 status "NOT NULL (pending, paid, overdue)"
        DATE paid_date "NULLABLE"
    }

    reminders {
        INTEGER reminder_id PK "AUTOINCREMENT"
        VARCHAR_20 customer_id FK "NOT NULL"
        VARCHAR_20 payment_id FK "NOT NULL"
        VARCHAR_30 reminder_type "NOT NULL"
        DATETIME sent_at "NULLABLE"
        VARCHAR_20 status "NOT NULL, DEFAULT pending"
    }
```

---

## 3. Table Specifications (`app/database/models.py`)

### `customers` (`Customer`)
| Column | SQLAlchemy Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `customer_id` | `String(20)` | `PRIMARY KEY` | External business identifier (e.g., `C001`). |
| `full_name` | `String(100)` | `NOT NULL` | Customer full name used in personalized messages. |
| `phone` | `String(20)` | `NOT NULL` | Stored as text (supports `03...`, `+923...`, `923...`). Normalized on WhatsApp send. |
| `email` | `String(150)` | `NULLABLE` | Optional email contact. |

Relationships:
- `payments`: one-to-many (`Payment.customer`)
- `reminders`: one-to-many (`Reminder.customer`)

---

### `payments` (`Payment`)
| Column | SQLAlchemy Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `payment_id` | `String(20)` | `PRIMARY KEY` | External invoice/payment key (e.g., `P001`). |
| `customer_id` | `String(20)` | `FOREIGN KEY -> customers.customer_id`, `NOT NULL` | References owning customer. |
| `invoice_number` | `String(50)` | `UNIQUE`, `NOT NULL` | Unique invoice code (e.g., `INV-2026-001`). |
| `amount` | `Float` | `NOT NULL`, `CheckConstraint("amount > 0", name="check_positive_amount")` | Positive payment amount. |
| `currency` | `String(10)` | `NOT NULL` | Currency code (e.g., `PKR`). |
| `due_date` | `Date` | `NOT NULL` | Scheduled due date used for classification. |
| `status` | `String(20)` | `NOT NULL`, `CheckConstraint("status IN ('pending', 'paid', 'overdue')", name="check_payment_status")` | Only unpaid statuses (`pending`, `overdue`) trigger reminders. |
| `paid_date` | `Date` | `NULLABLE` | Populated for settled invoices (`paid`). |

Relationships:
- `customer`: many-to-one (`Customer.payments`)
- `reminders`: one-to-many (`Reminder.payment`)

---

### `reminders` (`Reminder`)
| Column | SQLAlchemy Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `reminder_id` | `Integer` | `PRIMARY KEY`, `AUTOINCREMENT` | Surrogate integer ID referenced by approval and send tools. |
| `customer_id` | `String(20)` | `FOREIGN KEY -> customers.customer_id`, `NOT NULL` | Target recipient customer. |
| `payment_id` | `String(20)` | `FOREIGN KEY -> payments.payment_id`, `NOT NULL` | Associated payment record. |
| `reminder_type` | `String(30)` | `NOT NULL` | Logical stage: `upcoming`, `due_today`, or `overdue`. |
| `sent_at` | `DateTime` | `NULLABLE` | Local timestamp recorded when marked `mock_sent` or `sent`. |
| `status` | `String(20)` | `NOT NULL`, `DEFAULT "pending"` | Lifecycle state (`pending`, `approved`, `rejected`, `mock_sent`, `sent`, `failed`). |

Composite Table Constraint:
- `UniqueConstraint("payment_id", "reminder_type", name="unique_payment_reminder_type")`: Prevents creating duplicate reminders for the same `(payment_id, reminder_type)` pair, while allowing a single payment to advance naturally across stages (for example `upcoming` -> `due_today` -> `overdue` on separate days).

---

## 4. Excel Workbook Schema & Ingestion Mapping (`app/data/`)

Source workbook: `data/sample_customers.xlsx` (read by `load_excel_data()` in `app/data/excel_reader.py`).

### Sheet 1: `Customers`
- Required columns read into `Customer`: `customer_id`, `full_name`, `phone` (explicitly loaded with `dtype={"phone": "string"}` to prevent float formatting or leading-zero loss), `email`.

### Sheet 2: `Payments`
- Required columns read into `Payment`: `payment_id`, `customer_id`, `invoice_number`, `amount`, `currency`, `due_date`, `status` (lowercased on import), `paid_date`.

### Pre-Import Validation (`app/data/data_validator.py`)
`validate_all(customers_df, payments_df)` returns 10 diagnostics:
1. `missing_customer_values` / `missing_payment_values` — Null counts per column (`check_missing_values()`).
2. `duplicate_customer_ids` / `duplicate_payment_ids` — Repeated non-null IDs (`check_duplicate_ids()`).
3. `invalid_phones` — Enforces Pakistani mobile format `(?:\+92|92|0)3\d{9}` after stripping spaces, hyphens, and trailing `.0`.
4. `invalid_emails` — Enforces `[^@\s]+@[^@\s]+\.[^@\s]+` for non-null email values.
5. `invalid_amounts` — Flags non-numeric or `<= 0` amounts.
6. `invalid_dates` — Flags unparseable `due_date` cells.
7. `invalid_statuses` — Enforces `status` in `{'pending', 'paid', 'overdue'}` (case-insensitive).
8. `unknown_customers` — Flags `Payments.customer_id` values missing from `Customers.customer_id`.

### Idempotent Import (`app/data/importer.py`)
`import_excel_data()`:
1. Inserts new `Customer` records first, skipping any `customer_id` already present in `seen_customer_ids` or `customers` table.
2. Calls `session.flush()` so foreign-key lookups succeed cleanly in the same transaction.
3. Inserts new `Payment` records, skipping existing `payment_id` values or in-batch duplicates.
4. Commits atomically (rolling back on error) and prints summary counts.

---

## 5. Database Setup & Verification Commands

```powershell
# Verify SQLite connection (SELECT 1)
.venv\Scripts\python.exe data\test_connection.py

# Create customers, payments, and reminders tables
.venv\Scripts\python.exe create_tables.py

# Inspect existing table names
.venv\Scripts\python.exe check_tables.py

# Validate Excel data before import
.venv\Scripts\python.exe -m app.data.test_validation

# Import Customers & Payments into data/payment_reminder.db
.venv\Scripts\python.exe app\data\importer.py

# Compare Excel vs SQLite row counts and check reminder statuses
.venv\Scripts\python.exe verify_import.py
.venv\Scripts\python.exe check_reminder_status.py
```

---

## 6. Future Schema Considerations

- The current `reminders` table records `status` and `sent_at`, while WhatsApp Cloud API `wamid` message IDs are returned directly in `ReminderDispatchSummary.results` and `WhatsAppSendResult.message_id`.
- When webhook delivery tracking (`delivered`, `read`, `failed` events in `app/main.py`) is added, adding a nullable `whatsapp_message_id` column or a dedicated `reminder_delivery_logs` table will enable asynchronous webhook correlation against sent messages.
