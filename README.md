# AI Payment Reminder Agent

Python backend project for an AI-assisted payment reminder system built around Excel customer/payment ingestion, data validation, database persistence, scheduling, and WhatsApp notifications.

## Project Structure

```text
ai-payment-reminder-agent/
├── app/
│   ├── agent/                  # AI agent, LLM, prompts, tools, executor (scaffold)
│   ├── config/                 # Configuration & settings (scaffold)
│   ├── data/                   # Excel ingestion and validation (implemented)
│   │   ├── data_validator.py   # Customer & payment DataFrame validation checks
│   │   ├── excel_reader.py     # Excel workbook loader for Customers & Payments sheets
│   │   ├── importer.py         # Data importer (scaffold)
│   │   ├── sample_customers.xlsx # Sample dataset (20 customers, 20 payments)
│   │   └── test_validation.py  # Validation runner script
│   ├── database/               # Connection, ORM models, repositories (scaffold)
│   ├── integrations/
│   │   └── whatsapp/           # WhatsApp client & message templates (scaffold)
│   ├── scheduler/              # APScheduler configuration & jobs (scaffold)
│   ├── schemas/                # Pydantic schemas (scaffold)
│   ├── services/               # Approval, message, payment, reminder services (scaffold)
│   ├── tools/                  # Domain tool wrappers (scaffold)
│   ├── utils/                  # Date & logging helpers (scaffold)
│   └── main.py                 # Application entry point (scaffold)
├── data/                       # Runtime data directory
├── docs/                       # Architecture, database, roadmap & workflow docs
├── tests/                      # Automated test suite
├── .env.example                # Environment variable template
├── .gitignore
├── LICENSE
└── requirements.txt
```

## Dependencies

Core libraries declared in `requirements.txt`:

- **AI Agent:** `langchain`, `langchain-core`, `langchain-community`, `langchain-openai`
- **Excel Processing:** `pandas`, `openpyxl`
- **Database & API:** `sqlalchemy`, `fastapi`, `uvicorn[standard]`
- **HTTP & Messaging:** `requests`, `httpx`
- **Scheduling & Validation:** `apscheduler`, `pydantic`, `email-validator`
- **Utilities & Testing:** `python-dotenv`, `loguru`, `pytest`, `pytest-asyncio`

## Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Excel Data Ingestion & Validation (`app/data`)

### Sample Workbook (`app/data/sample_customers.xlsx`)

Contains two sheets with 20 linked records each:

- **`Customers`:** `customer_id`, `full_name`, `phone`, `email`
- **`Payments`:** `payment_id`, `customer_id`, `invoice_number`, `amount`, `currency`, `due_date`, `status` (`pending`, `paid`, `overdue`), `paid_date`

### Loader (`app/data/excel_reader.py`)

`load_excel_data(file_path=DEFAULT_WORKBOOK_PATH)` verifies that the workbook exists and is non-empty, loads the `Customers` sheet (preserving `phone` as string dtype), and loads the `Payments` sheet.

### Validator (`app/data/data_validator.py`)

Provides modular validation helpers and a combined `validate_all(customers_df, payments_df)` report:

- `check_missing_values(df)` — returns null counts per column
- `check_duplicate_ids(df, column)` — returns rows with duplicate non-null IDs
- `validate_phone_numbers(df)` — checks Pakistani mobile numbers matching `(?:\+92|92|0)3\d{9}` after stripping spaces, hyphens, and trailing `.0`
- `validate_emails(df)` — flags non-null, malformed email strings
- `validate_payment_amounts(df)` — flags missing, non-numeric, or non-positive amounts
- `validate_payment_dates(df)` — flags missing or unparseable `due_date` values
- `validate_payment_status(df)` — allows `pending`, `paid`, and `overdue` (case-insensitive)
- `validate_customer_references(customers_df, payments_df)` — detects payments referencing unknown `customer_id` values

### Running the Data Checks

Preview the sample Excel sheets:

```powershell
.venv\Scripts\python.exe app\data\excel_reader.py
```

Run the full validation report (works both directly and as a module):

```powershell
.venv\Scripts\python.exe app\data\test_validation.py
# or
.venv\Scripts\python.exe -m app.data.test_validation
```
