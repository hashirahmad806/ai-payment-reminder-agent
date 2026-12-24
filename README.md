# AI Payment Reminder Agent

> **Live design preview:** [Open the interactive PayPulse prototype](https://hashirahmad806.github.io/ai-payment-reminder-agent/design/). Share this link with your project manager.

An automated payment reminder backend that ingests customer and invoice records from Excel, validates data quality, tracks payment schedules, drafts personalized reminders with an AI agent, enforces approval rules, and delivers notifications via WhatsApp.

> **Current Status:** Excel ingestion/validation (`app/data/`), SQLite/configurable DB ORM models (`app/database/`), customer/payment/reminder/report tools (`app/tools/`), reminder message/approval/mock & live WhatsApp Cloud API delivery (`app/services/`, `app/integrations/whatsapp/`), Groq/OpenAI + WhatsApp configuration (`app/config/`), the streaming LangChain agent CLI (`app/agent/`), the FastAPI web service + Render blueprint (`app/main.py`, `render.yaml`), and 29 automated tests (`tests/`) are implemented and runnable. Only the APScheduler job runner, repository wrappers, and Meta delivery webhook handlers remain scaffolded for upcoming implementation.

---

## Project Workflow

```mermaid
stateDiagram-v2
    [*] --> Data_Pipeline : Workbook provided

    state Data_Pipeline {
        [*] --> Read_Excel
        Read_Excel --> Check_Customers : Customers and Payments loaded
        Check_Customers --> Check_Payments : Customers valid
        Check_Customers --> Flag_Customer_Issues : Invalid phone, email, or ID
        Flag_Customer_Issues --> Check_Payments : Issues logged
        Check_Payments --> Data_Ready : Payments and links valid
        Check_Payments --> Flag_Payment_Issues : Bad amount, date, or status
        Flag_Payment_Issues --> Data_Ready : Issues reported
    }

    Data_Pipeline --> Sync_Database : Validated records imported
    Sync_Database --> Reminder_Agent_Flow : Scheduler triggers check

    state Reminder_Agent_Flow {
        [*] --> Scan_Due_Invoices
        Scan_Due_Invoices --> Draft_AI_Reminder : Pending or overdue found
        Scan_Due_Invoices --> No_Action_Needed : All invoices paid
        Draft_AI_Reminder --> Check_Approval : Message generated
        Check_Approval --> Send_WhatsApp : Approved
        Check_Approval --> Hold_Reminder : Rejected or held
        Send_WhatsApp --> Record_Log : Delivery tracked
        Hold_Reminder --> Record_Log : Decision logged
        No_Action_Needed --> Record_Log : Cycle logged
    }

    Reminder_Agent_Flow --> [*] : Reminder cycle complete
```

> **Diagram Scope:** `Data_Pipeline`, `Sync_Database`, the LangChain AI agent (`app/agent/`), customer/payment/reminder/report tools (`app/tools/`), interactive approval, and both mock and live Meta WhatsApp Cloud API delivery (`app/services/`, `app/integrations/whatsapp/`) are implemented and runnable today. Automated background scheduling (`app/scheduler/`) remains planned across the scaffolded modules.

### Step-by-Step Flow

1. **Excel Input (`data/sample_customers.xlsx`)** — Customer contact details and payment/invoice records are maintained in a two-sheet Excel workbook (`Customers` and `Payments`).
2. **Read Workbook (`app/data/excel_reader.py`)** — `load_excel_data()` verifies the workbook exists and is non-empty, then loads both sheets into `pandas` DataFrames while keeping `phone` values as strings.
3. **Validate Data (`app/data/data_validator.py`)** — `validate_all()` checks for missing fields, duplicate IDs, malformed Pakistani phone numbers, invalid emails, non-positive amounts, invalid due dates, unrecognized payment statuses, and orphan `customer_id` references.
4. **Import & Persistence (`app/data/importer.py`, `app/database/`)** — `create_tables.py` initializes SQLite tables (`customers`, `payments`, `reminders`), and `import_excel_data()` imports new records while skipping existing IDs. *(Repository classes are scaffolded.)*
5. **Scheduled Monitoring (`app/scheduler/`)** *(Planned)* — APScheduler jobs periodically scan pending and overdue invoices to decide which customers need a reminder.
6. **AI Agent & Approval (`app/agent/`, `app/tools/`, `app/services/`)** — The LangChain agent (`create_agent`) inspects customer/payment records via registered tools, generates polite reminder drafts, enforces explicit human approval (`reviewer_confirmed=True` or `approval_service.py`), and streams progress in real time.
7. **WhatsApp Delivery & Reporting (`app/integrations/whatsapp/`, `app/services/reminder_service.py`, `app/tools/report_tools.py`)** — Approved reminders are dispatched via the Meta WhatsApp Cloud API client (`send_text_message()` / `send_template_message()`), `reminders.status` + `sent_at` are updated in SQLite, and `report_tools.py` summarizes lifecycle history.

---

## Module Overview

| Module | Responsibility | Status |
| :--- | :--- | :--- |
| `app/data/` | Excel loading, DataFrame validation, and SQLite import | Implemented (`excel_reader.py`, `data_validator.py`, `importer.py`, `test_validation.py`) |
| `app/schemas/` | Pydantic validation & dispatch schemas | Implemented (`reminder.py`); Scaffold (`customer.py`, `payment.py`) |
| `app/database/` | SQLAlchemy engine, ORM models, and repositories | Implemented (`connection.py`, `models.py`); Scaffold (repositories) |
| `app/services/` | Message generation, approval, mock & live WhatsApp delivery | Implemented (`message_service.py`, `approval_service.py`, `mock_whatsapp_service.py`, `reminder_service.py`); Scaffold (`payment_service.py`) |
| `app/agent/` | LangChain agent, system prompt, Groq/OpenAI LLM, tools & streaming CLI | Implemented (`agent.py`, `cli_ui.py`, `executor.py`, `llm.py`, `prompts.py`, `tools.py`) |
| `app/tools/` | Customer, payment, reminder, and report tools | Implemented (`customer_tools.py`, `payment_tools.py`, `reminder_tools.py`, `report_tools.py`) |
| `app/integrations/whatsapp/` | Meta WhatsApp Cloud API client and message payloads | Implemented (`client.py`, `templates.py`) |
| `app/scheduler/` | APScheduler setup and recurring reminder jobs | Scaffold |
| `app/config/` & `app/utils/` | Environment settings, date helpers, and logging config | Implemented (`settings.py`); Scaffold (`app/utils/`) |
| `app/main.py` | FastAPI web service (`/` & `/health`, customer/payment/reminder/send/agent APIs, startup Excel seeding) | Implemented (`app/main.py`, `render.yaml`, `.python-version`) |
| `tests/` | Automated unit and integration tests | Implemented (`test_agent.py`, `test_api.py`, `test_customer_tools.py`, `test_whatsapp.py`) |

---

## Data Validation Details (`app/data/`)

### Expected Workbook Schema

- **`Customers` sheet:** `customer_id`, `full_name`, `phone`, `email`
- **`Payments` sheet:** `payment_id`, `customer_id`, `invoice_number`, `amount`, `currency`, `due_date`, `status` (`pending`, `paid`, `overdue`), `paid_date`

### Validation Checks Run by `validate_all()`

| Check Key | Function | What It Detects |
| :--- | :--- | :--- |
| `missing_customer_values` | `check_missing_values()` | Null counts per column in `Customers` |
| `missing_payment_values` | `check_missing_values()` | Null counts per column in `Payments` |
| `duplicate_customer_ids` | `check_duplicate_ids()` | Duplicate non-null `customer_id` rows |
| `duplicate_payment_ids` | `check_duplicate_ids()` | Duplicate non-null `payment_id` rows |
| `invalid_phones` | `validate_phone_numbers()` | Phone numbers not matching `(?:\+92\|92\|0)3\d{9}` |
| `invalid_emails` | `validate_emails()` | Non-null email addresses failing format check |
| `invalid_amounts` | `validate_payment_amounts()` | Missing, non-numeric, or `<= 0` payment amounts |
| `invalid_dates` | `validate_payment_dates()` | Missing or unparseable `due_date` values |
| `invalid_statuses` | `validate_payment_status()` | Statuses outside `pending`, `paid`, `overdue` |
| `unknown_customers` | `validate_customer_references()` | Payments referencing a `customer_id` absent from `Customers` |

---

## Quick Start

### 1. Create Virtual Environment & Install Dependencies

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. Preview Sample Excel Data

```powershell
.venv\Scripts\python.exe app\data\excel_reader.py
```

### 3. Run Data Validation Checks

```powershell
# Run directly
.venv\Scripts\python.exe app\data\test_validation.py

# Or run as a Python module
.venv\Scripts\python.exe -m app.data.test_validation
```

### 4. Initialize & Verify SQLite Database

```powershell
.venv\Scripts\python.exe data\test_connection.py
.venv\Scripts\python.exe create_tables.py
.venv\Scripts\python.exe check_tables.py
```

### 5. Import Excel Data & Verify Row Counts

```powershell
.venv\Scripts\python.exe app\data\importer.py
.venv\Scripts\python.exe verify_import.py
```

### 6. Run Reminder, Approval & Mock WhatsApp Flows

```powershell
.venv\Scripts\python.exe app\tools\payment_tools.py
.venv\Scripts\python.exe -m app.tools.reminder_tools
.venv\Scripts\python.exe test_message.py
.venv\Scripts\python.exe test_all_messages.py
.venv\Scripts\python.exe -m app.services.approval_service
.venv\Scripts\python.exe check_reminder_status.py
.venv\Scripts\python.exe -m app.services.mock_whatsapp_service
```

### 7. Live WhatsApp Cloud API & Streaming AI Agent

Copy `.env.example` to `.env` and fill in your Meta WhatsApp Cloud API and LLM credentials (Groq or OpenAI):

```env
WHATSAPP_ACCESS_TOKEN=your_meta_whatsapp_access_token
WHATSAPP_PHONE_NUMBER_ID=your_whatsapp_phone_number_id
WHATSAPP_API_VERSION=v22.0

# Groq (or set OPENAI_API_KEY / OPENAI_MODEL instead)
GROQ_API_KEY=your_groq_api_key
MODEL=openai/gpt-oss-120b
MODEL_PROVIDER=groq
```

Run the real-time streaming AI agent CLI (supports `/status`, `/help`, `/clear`, `exit`):

```powershell
.venv\Scripts\python.exe -m app.agent.executor
```

Preview approved reminders safely (`dry-run` by default), send live, or run the full test suite:

```powershell
# Safe dry-run preview
.venv\Scripts\python.exe -m app.services.reminder_service

# Send live approved reminders
.venv\Scripts\python.exe -m app.services.reminder_service --send

# Run unit tests (mocked HTTP, FakeChatModel, TestClient & in-memory SQLite)
.venv\Scripts\python.exe -m pytest -v

# Start FastAPI web service locally (Swagger UI at http://127.0.0.1:8000/docs)
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 8. Deploying to Render (Web Service)

1. Push the repository to GitHub (`render.yaml` and `.python-version` are included at the repo root).
2. In Render **New Web Service**, leave **Root Directory** **blank** (do not set `app/`), set **Build Command** to `pip install -r requirements.txt`, and set **Start Command** to:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
3. Add your secrets under **Environment** (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION=v22.0`, `GROQ_API_KEY`, `MODEL_PROVIDER=groq`, `MODEL=openai/gpt-oss-120b`, and optionally `APP_API_KEY` to protect routes with `X-API-Key`).

**Adding borrowers in bulk:** the workspace reads Excel and CSV files (template in `frontend/public/paypulse-borrowers-template.xlsx`) and photos of a register, and saves nothing until a person has checked the rows. Photos are sent to the AI provider and not stored. `VISION_MODEL` picks the photo model; `VISION_MAX_TOKENS` (default 1000, about 20 lines a photo) can be raised on a paid plan.

---

## Tech Stack

- **AI & Orchestration:** `langchain`, `langchain-core`, `langchain-community`, `langchain-openai`
- **Data Processing:** `pandas`, `openpyxl`
- **API & Persistence:** `fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pydantic`, `email-validator`
- **Scheduling & Messaging:** `apscheduler`, `requests`, `httpx`
- **Configuration, Logging & Testing:** `python-dotenv`, `loguru`, `pytest`, `pytest-asyncio`

---

## Repository Layout

```text
ai-payment-reminder-agent/
├── app/
│   ├── agent/
│   │   ├── agent.py
│   │   ├── cli_ui.py
│   │   ├── executor.py
│   │   ├── llm.py
│   │   ├── prompts.py
│   │   └── tools.py
│   ├── config/
│   │   └── settings.py
│   ├── data/
│   │   ├── data_validator.py
│   │   ├── excel_reader.py
│   │   ├── importer.py
│   │   └── test_validation.py
│   ├── database/
│   │   ├── connection.py
│   │   └── models.py
│   ├── integrations/whatsapp/
│   │   ├── client.py
│   │   └── templates.py
│   ├── scheduler/
│   ├── schemas/
│   │   └── reminder.py
│   ├── services/
│   │   ├── approval_service.py
│   │   ├── message_service.py
│   │   ├── mock_whatsapp_service.py
│   │   └── reminder_service.py
│   ├── tools/
│   │   ├── customer_tools.py
│   │   ├── payment_tools.py
│   │   ├── reminder_tools.py
│   │   └── report_tools.py
│   ├── utils/
│   └── main.py
├── data/
│   ├── sample_customers.xlsx
│   └── test_connection.py
├── docs/
├── tests/
│   ├── test_agent.py
│   ├── test_api.py
│   ├── test_customer_tools.py
│   └── test_whatsapp.py
├── .env.example
├── .gitignore
├── .python-version
├── check_reminder_status.py
├── check_tables.py
├── create_tables.py
├── LICENSE
├── render.yaml
├── requirements.txt
├── test_all_messages.py
├── test_message.py
└── verify_import.py
```
