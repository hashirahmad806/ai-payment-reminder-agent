# Operational & AI Agent Workflow — AI WhatsApp Payment Reminder Agent

## 1. End-to-End Execution Pipeline

```mermaid
flowchart LR
    A["1. Excel Workbook (data/sample_customers.xlsx)"] --> B["2. Data Validation (data_validator.py)"]
    B --> C["3. SQLite Import (importer.py to payment_reminder.db)"]
    C --> D["4. Classification & Creation (reminder_tools.py)"]
    D --> E["5. Draft Message Rendering (message_service.py)"]
    E --> F{"6. Human Approval Gate"}
    F -- "Rejected" --> G["Rejected (Never Sent)"]
    F -- "Skipped" --> H["Remains Pending"]
    F -- "Approved" --> I{"7. Dispatch Mode"}
    I -- "Mock" --> J["mock_whatsapp_service.py (Status: mock_sent)"]
    I -- "Dry Run" --> K["reminder_service.py (Preview Only)"]
    I -- "Live Send" --> L["Meta WhatsApp Cloud API (WhatsAppClient)"]
    L -- "2xx Accepted" --> M["Status: sent + sent_at (message_id returned)"]
    L -- "API / Network Error" --> N["Status: failed (errors and results recorded)"]
    N -- "Issue Fixed + Explicit Confirm" --> F
```

---

## 2. Phase-by-Phase Workflow

### Phase 1: Environment Setup & Excel Ingestion

1. Copy `.env.example` to `.env` and set credentials:
   - WhatsApp Cloud API: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION` (default `v22.0`).
   - LLM provider: either Groq (`GROQ_API_KEY`, `MODEL_PROVIDER=groq`, `MODEL=openai/gpt-oss-120b`) or OpenAI (`OPENAI_API_KEY`, `OPENAI_MODEL=gpt-4o-mini`).
2. Validate and import workbook records into SQLite:
   ```powershell
   .venv\Scripts\python.exe app\data\excel_reader.py
   .venv\Scripts\python.exe -m app.data.test_validation
   .venv\Scripts\python.exe create_tables.py
   .venv\Scripts\python.exe app\data\importer.py
   .venv\Scripts\python.exe verify_import.py
   ```
   - `import_excel_data()` is idempotent on primary keys (`customer_id`, `payment_id`): newly added rows in Excel are inserted while existing database rows are skipped cleanly.

---

### Phase 2: Due-Date Classification & Duplicate-Safe Draft Creation

Deterministic date classification lives in `get_payments_needing_reminders(today_date=None, upcoming_days=3)` (`app/tools/reminder_tools.py`):

- Only rows where `Payment.status` is `'pending'` or `'overdue'` are eligible; `'paid'` rows are never queued.
- Classification against `today = today_date or date.today()`:
  - `due_date < today` -> `reminder_type = "overdue"`
  - `due_date == today` -> `reminder_type = "due_today"`
  - `today < due_date <= today + timedelta(days=upcoming_days)` -> `reminder_type = "upcoming"`
  - Further out than `upcoming_days` -> ignored until within window.
- Calling `create_reminder_records()` (or `create_pending_reminders_tool`) inserts `Reminder(status="pending")` rows and skips any existing `(payment_id, reminder_type)` pair enforced by `unique_payment_reminder_type`.
- `generate_reminder_message()` (`app/services/message_service.py`) produces the customer message text based on `reminder_type` (`PKR {amount:,.2f}`, invoice number, and due date).

---

### Phase 3: Mandatory Human Approval Gate

No WhatsApp service — mock or live — dispatches `pending`, `rejected`, or `failed` reminders. Only rows with `Reminder.status == "approved"` are eligible.

Two sanctioned approval paths exist:

1. **Interactive Approval Script (`app/services/approval_service.py`):**
   ```powershell
   .venv\Scripts\python.exe -m app.services.approval_service
   ```
   Displays each `pending` draft message and prompts `[A]pprove`, `[R]eject`, or `[S]kip`.

2. **AI Agent Tool (`record_human_approval_tool` -> `set_reminder_approval_status()`):**
   - Rejects any call without `reviewer_confirmed=True`.
   - Only accepts reminders currently in `pending` status unless the user explicitly asks to retry a `failed` reminder (`allow_retry_failed=True`).

---

### Phase 4: Dispatch (Mock, Dry-Run, Live WhatsApp)

#### A. Offline Mock Simulation
```powershell
.venv\Scripts\python.exe -m app.services.mock_whatsapp_service
```
Reads `status == "approved"`, validates non-empty phone/message via `mock_send_message()`, and sets `status = "mock_sent"` with `sent_at`.

#### B. Live Meta WhatsApp Cloud API (`app/services/reminder_service.py`)
```powershell
# Safe dry-run preview (default; sends zero HTTP requests)
.venv\Scripts\python.exe -m app.services.reminder_service

# Send all approved reminders live
.venv\Scripts\python.exe -m app.services.reminder_service --send

# Target a single approved reminder by ID
.venv\Scripts\python.exe -m app.services.reminder_service --send --reminder-id 15

# Send using an approved Meta template instead of free-form text
.venv\Scripts\python.exe -m app.services.reminder_service --send --reminder-id 15 --template hello_world --language en_US
```

What happens on each approved item:
1. `normalize_whatsapp_phone()` normalizes Pakistani local mobiles (`03xxxxxxxxx` -> `923xxxxxxxxx`) and strips spaces/hyphens/`+`/`00` prefixes (`7-15` digits).
2. Builds either a free-form `text` payload (`build_text_message_payload()`) or a `template` payload (`build_template_message_payload()` with `[full_name, formatted_amount, invoice_number, due_date]`).
3. Sends via `WhatsAppClient._post_payload()` (`timeout=15.0`).
4. On `2xx` success: marks `reminder.status = "sent"`, sets `sent_at = datetime.now()`, commits, and appends `message_id` (`wamid...`) to `summary.results`.
5. On `WhatsAppAPIError` or network/phone error: rolls back, marks `reminder.status = "failed"`, appends error text to `summary.errors` and `summary.results`, and continues remaining items cleanly.

> **Meta Delivery Notes:**
> - Temporary Meta Graph API Explorer tokens expire after ~24 hours (`401 OAuthException`, `code: 190`, `error_subcode: 463`). Refresh `WHATSAPP_ACCESS_TOKEN` in `.env` or use a System User token before retrying `failed` reminders.
> - Meta delivers free-form `text` messages only inside an active 24-hour customer service window; outside that window (or on fresh sandbox recipients), use an approved Meta template via `template_name` / `--template`.

---

## 3. Interactive AI Agent Workflow (`app/agent/`)

Launch the streaming terminal UI:
```powershell
.venv\Scripts\python.exe -m app.agent.executor
```

### Runtime Turn Sequence

```mermaid
sequenceDiagram
    actor Operator
    participant CLI as "executor.py & cli_ui.py"
    participant Agent as "LangChain Agent (create_agent)"
    participant Tools as "app/agent/tools.py"
    participant DB_API as "SQLite / Meta Cloud API"

    Operator->>CLI: Natural-language prompt (e.g. "View upcoming")
    CLI->>CLI: compact_history() trims turns (<= 8 msgs / 3,200 chars)
    CLI->>Agent: stream_agent_instruction(stream_mode=["messages", "updates"])
    Note over CLI: TerminalSpinner starts ("Thinking...")
    alt Provider Parse Error Before Output
        Agent-->>CLI: Groq 400 Parsing failed / tool_use_failed
        CLI->>Agent: Automatic single retry ("Retrying response...")
    end
    Agent->>Tools: Invoke tool (e.g. classify_due_payments_tool(reminder_type="upcoming"))
    Tools->>DB_API: Deterministic query / action (verbose=False)
    DB_API-->>Tools: JSON result / structured errors[]
    Tools-->>CLI: ToolMessage ("✓ tool_name (elapsed)")
    Agent-->>CLI: Token stream via StreamMarkdownRenderer
    CLI-->>Operator: Formatted response + timing footer
```

### Supported Slash Commands
- `/status` — Prints live `generate_reminder_report()` payment/reminder snapshot without calling the LLM.
- `/help` — Displays available commands and sample instructions.
- `/clear` — Clears in-memory `history`.
- `exit`, `quit`, `/exit`, `/quit` — Exits cleanly.

### Typical Operator Prompts
1. **Filter only upcoming payments:** `"View upcoming"` -> calls `classify_due_payments_tool(reminder_type="upcoming")`.
2. **Create pending drafts safely:** `"Create pending reminders"` -> calls `create_pending_reminders_tool()`.
3. **Inspect pending drafts before deciding:** `"Show pending drafts"` -> calls `draft_reminder_messages_tool()`.
4. **Approve & send one targeted reminder:** `"Approve and send reminder #15"` -> calls `record_human_approval_tool(reminder_id=15, decision="approved", reviewer_confirmed=True)` followed by `send_approved_reminders_tool(dry_run=False, reminder_id=15)`.
5. **Retry a failed reminder after fixing `.env`:** `"Re-approve reminder #15 for retry and send only reminder #15"` -> sets `allow_retry_failed=True` and dispatches only `#15`.

---

## 4. FastAPI Web Service & Render Deployment Workflow (`app/main.py`)

Run locally with Uvicorn:
```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Interactive OpenAPI docs are available at `/docs`.

### Exposed Endpoints
- `GET /` — Public service metadata & non-sensitive config status.
- `GET /health` — Render health check verifying database connectivity (`SELECT 1`).
- `GET /customers`, `GET /customers/{customer_id}/payments` — Search customers & inspect payment records.
- `GET /payments`, `GET /payments/due` — Filter payments or classify `overdue` / `due_today` / `upcoming`.
- `POST /reminders/drafts`, `GET /reminders` — Create pending drafts idempotently and view history.
- `POST /reminders/{reminder_id}/approval` — Enforce `reviewer_confirmed=true` and optional `allow_retry_failed=true`.
- `POST /reminders/send` — Defaults to `dry_run=true`; supports targeting a single `reminder_id` or `template_name`.
- `GET /reports/summary` — Payment & reminder totals snapshot.
- `POST /agent/chat` — Single-turn LangChain agent execution with compacted history and automatic parse-error retry.
- `POST /agent/chat/stream` — Server-Sent Events (`text/event-stream`) emitting live `status`, `tool_start`, `tool_done`, `token`, and `done` events for real-time agent streaming.

### Render Web Service Configuration
- **Root Directory:** *(leave blank — commands must execute from repo root)*
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/health`
- **Environment Variables:** `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `GROQ_API_KEY` (or `OPENAI_API_KEY`), `MODEL_PROVIDER`, `MODEL`, plus optional `APP_API_KEY` (`X-API-Key` header protection), `DATABASE_URL`, and `CORS_ORIGINS`.
- On startup, `ensure_database_ready()` creates missing tables and seeds `customers`/`payments` from `data/sample_customers.xlsx` automatically when empty (useful on ephemeral Render Free filesystems).
