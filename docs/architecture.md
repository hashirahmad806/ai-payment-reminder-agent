# System Architecture — AI WhatsApp Payment Reminder Agent

## 1. Architectural Overview

The **AI Payment Reminder Agent** separates natural-language reasoning from deterministic business logic, persistence, and external messaging:

1. **AI Orchestration Layer (`app/agent/`)** — Uses LangChain (`create_agent`) backed by Groq or OpenAI (`ChatOpenAI`), a strict system prompt (`SYSTEM_PROMPT`), and a real-time streaming terminal UI (`cli_ui.py` + `executor.py`).
2. **Deterministic Tool Layer (`app/tools/`)** — Exposes verified Python functions for customer lookups, payment queries, date-based reminder classification, reminder creation, human-approval recording, and summary reporting.
3. **Business Services & Integrations (`app/services/`, `app/integrations/whatsapp/`)** — Handles message drafting, interactive human approval, simulated mock sending, and live Meta WhatsApp Cloud API delivery via `httpx`.
4. **Data Ingestion & Persistence (`app/data/`, `app/database/`)** — Loads and validates two-sheet Excel workbooks (`Customers`, `Payments`) with `pandas`/`openpyxl` and persists relational state in SQLite (`data/payment_reminder.db`) via SQLAlchemy 2 ORM models.
5. **Configuration & Schemas (`app/config/`, `app/schemas/`)** — Loads `.env` credentials safely (`SecretStr`) and validates structured payloads with Pydantic v2.

```mermaid
flowchart TB
    User["Operator / Reviewer (Streaming Terminal UI)"] --> Executor["app/agent/executor.py & cli_ui.py"]
    Executor --> Agent["app/agent/agent.py (LangChain create_agent)"]
    Agent --> LLM["app/agent/llm.py (Groq / OpenAI via ChatOpenAI)"]
    Agent --> Prompt["app/agent/prompts.py (SYSTEM_PROMPT)"]
    Agent --> AgentTools["app/agent/tools.py (10 Registered Tools)"]

    AgentTools --> DomainTools["app/tools/ (customer, payment, reminder, report)"]
    AgentTools --> ReminderSvc["app/services/reminder_service.py"]
    DomainTools --> MessageSvc["app/services/message_service.py"]
    DomainTools --> DB["app/database/ (connection.py & models.py)"]

    ApprovalCLI["app/services/approval_service.py"] --> DB
    MockWA["app/services/mock_whatsapp_service.py"] --> DB
    ReminderSvc --> MessageSvc
    ReminderSvc --> DB
    ReminderSvc --> WAClient["app/integrations/whatsapp/client.py & templates.py"]
    WAClient --> MetaAPI["Meta WhatsApp Business Cloud API"]

    Excel["data/sample_customers.xlsx"] --> Reader["app/data/excel_reader.py"]
    Reader --> Validator["app/data/data_validator.py"]
    Reader --> Importer["app/data/importer.py"]
    Importer --> DB
    DB --> SQLite["data/payment_reminder.db (SQLite)"]
```

---

## 2. Module & File Architecture

### A. Configuration (`app/config/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/config/settings.py` | `WhatsAppSettings`, `LLMSettings`, `get_whatsapp_settings()`, `get_llm_settings()`, `normalize_api_version()` | Loads `.env` via `python-dotenv`, validates Meta WhatsApp credentials (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`) and LLM credentials (`GROQ_API_KEY` + `MODEL_PROVIDER`/`MODEL`, or `OPENAI_API_KEY`), masks secrets with `SecretStr`, and resolves Groq's OpenAI-compatible base URL (`https://api.groq.com/openai/v1`). |

### B. Data Ingestion & Validation (`app/data/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/data/excel_reader.py` | `DEFAULT_WORKBOOK_PATH`, `load_excel_data()` | Reads `Customers` (preserving `phone` as string dtype) and `Payments` sheets from `data/sample_customers.xlsx`, checking file existence and non-zero size. |
| `app/data/data_validator.py` | `validate_all()`, `check_missing_values()`, `check_duplicate_ids()`, `validate_phone_numbers()`, `validate_emails()`, `validate_payment_amounts()`, `validate_payment_dates()`, `validate_payment_status()`, `validate_customer_references()` | Runs 10 DataFrame integrity checks across customer and payment sheets. |
| `app/data/importer.py` | `import_excel_data()` | Imports `Customers` and `Payments` into SQLite while skipping existing or in-batch duplicate IDs. |
| `app/data/test_validation.py` | `main()` | Standalone validation runner supporting direct and module execution. |

### C. Database & Schemas (`app/database/`, `app/schemas/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/database/connection.py` | `BASE_DIR`, `DATABASE_PATH`, `engine`, `SessionLocal`, `enable_foreign_keys()` | Configures SQLite (`data/payment_reminder.db`), enables `PRAGMA foreign_keys=ON` on connect, and exposes `SessionLocal`. |
| `app/database/models.py` | `Base`, `Customer`, `Payment`, `Reminder` | Defines ORM tables: `customers`, `payments` (with `amount > 0` and `status IN ('pending', 'paid', 'overdue')` check constraints), and `reminders` (with `UniqueConstraint('payment_id', 'reminder_type')`). |
| `app/schemas/reminder.py` | `ReminderMessagePayload`, `WhatsAppSendResult`, `ReminderDispatchSummary` | Pydantic v2 contracts for reminder payloads, API send responses, and dispatch summaries. |

### D. Domain Tools (`app/tools/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/tools/customer_tools.py` | `get_customer_by_id()`, `search_customers()`, `get_customer_payments()` | Case-insensitive customer search and per-customer payment lookup. |
| `app/tools/payment_tools.py` | `get_payments_by_status()`, `get_pending_payments()`, `get_overdue_payments()`, `get_total_outstanding()` | Filtered payment queries joined with customer contact info and total unpaid calculation. |
| `app/tools/reminder_tools.py` | `get_payments_needing_reminders()`, `create_reminder_records()`, `set_reminder_approval_status()` | Deterministic due-date classification (`overdue`, `due_today`, `upcoming` within `upcoming_days=3`), duplicate-safe `pending` reminder creation, and pending-only human approval/rejection transitions. |
| `app/tools/report_tools.py` | `get_reminder_status_summary()`, `get_reminder_history()`, `generate_reminder_report()` | Status aggregations, joined history with rendered draft messages, and summary reports. |
| `app/tools/__init__.py` | Lazy `__getattr__` exports | Exposes tool functions cleanly without triggering `runpy` import warnings. |

### E. Services & WhatsApp Integration (`app/services/`, `app/integrations/whatsapp/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/services/message_service.py` | `generate_reminder_message()`, `generate_all_reminder_messages()` | Formats polite customer messages for `overdue`, `due_today`, and `upcoming` reminders. |
| `app/services/approval_service.py` | `review_reminder_messages()` | Interactive terminal review loop (`Approve`, `Reject`, `Skip`) updating `pending` reminders to `approved` or `rejected`. |
| `app/services/mock_whatsapp_service.py` | `mock_send_message()`, `mock_send_approved_reminders()` | Development simulator that processes `approved` reminders and marks them `mock_sent` (or `failed`). |
| `app/services/reminder_service.py` | `send_approved_reminders()` | Dispatches only `approved` reminders via Meta WhatsApp Cloud API (`dry_run` by default on CLI; `--send` for live delivery) and updates status to `sent` + `sent_at` (or `failed`). |
| `app/integrations/whatsapp/templates.py` | `normalize_whatsapp_phone()`, `build_text_message_payload()`, `build_template_message_payload()` | Normalizes Pakistani/international phone numbers (`03...`, `+92...`, `0092...` -> `923...`) and builds Meta Graph API JSON payloads. |
| `app/integrations/whatsapp/client.py` | `WhatsAppClient`, `WhatsAppAPIError` | Sends `text` and `template` messages over `httpx` with explicit timeouts and secret-safe error parsing. |

### F. Streaming AI Agent (`app/agent/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/agent/prompts.py` | `SYSTEM_PROMPT`, `build_agent_system_prompt()` | Enforces business rules, mandatory human approval, DB integrity, security, and communication standards with current system date context. |
| `app/agent/llm.py` | `create_llm()` | Instantiates `ChatOpenAI` from `LLMSettings` (Groq or OpenAI). |
| `app/agent/tools.py` | `build_agent_tools()`, `DEFAULT_AGENT_TOOLS` | Registers 10 LangChain `@tool` wrappers bound to a configurable `session_factory` and `whatsapp_client`. |
| `app/agent/agent.py` | `build_payment_reminder_agent()` | Builds the compiled LangChain agent graph via `create_agent()`. |
| `app/agent/cli_ui.py` | `configure_terminal()`, `AnsiTheme`, `TerminalSpinner`, `StreamMarkdownRenderer`, `render_banner()`, `render_help_panel()`, `render_status_panel()` | Provides UTF-8/ANSI support, live spinner feedback, token-by-token Markdown styling, and instant slash command panels (`/status`, `/help`, `/clear`). |
| `app/agent/executor.py` | `extract_final_reply()`, `run_agent_instruction()`, `stream_agent_instruction()`, `run_interactive_cli()` | Executes single-turn calls and real-time multi-turn streaming (`stream_mode=["messages", "updates"]`) with live tool completion indicators. |
| `app/agent/__init__.py` | Lazy `__getattr__` exports | Prevents `runpy` warnings when launching `python -m app.agent.executor`. |

### G. Verification & Utility Scripts (`tests/`, `data/`, Root)
- **Automated Test Suite (`tests/`):** `tests/test_agent.py`, `tests/test_customer_tools.py`, `tests/test_whatsapp.py` (isolated in-memory SQLite, `httpx.MockTransport`, and `GenericFakeChatModel`).
- **Operational Scripts:** `create_tables.py`, `check_tables.py`, `verify_import.py`, `check_reminder_status.py`, `test_message.py`, `test_all_messages.py`, `data/test_connection.py`.

---

## 3. Reminder Lifecycle & Approval Guardrails

```mermaid
stateDiagram-v2
    [*] --> Pending : Eligible payment classified
    Pending --> Approved : Human reviewer approves
    Pending --> Rejected : Human reviewer rejects
    Pending --> Pending : Reviewer skips
    Approved --> Mock_Sent : Mock WhatsApp service
    Approved --> Sent : Live WhatsApp API accepted
    Approved --> Failed : Delivery error
    Rejected --> [*] : Never dispatched
    Mock_Sent --> [*] : Dev cycle complete
    Sent --> [*] : Message ID logged
    Failed --> [*] : Marked failed
```

Key architectural invariants enforced by code:
- **No unapproved sends:** Both `send_approved_reminders()` and `mock_send_approved_reminders()` query strictly for `Reminder.status == "approved"`.
- **Explicit confirmation gate:** `record_human_approval_tool` requires `reviewer_confirmed=True` and `set_reminder_approval_status()` only transitions rows currently in `pending` status.
- **No direct LLM SQL or destructive edits:** All database reads and reminder writes execute exclusively through registered Python tools and ORM models.
- **Secret isolation:** `.env` credentials are wrapped in Pydantic `SecretStr` and excluded from Git via `.gitignore`.

---

## 4. Planned Scaffold Modules

The following placeholder files are present in the repository for future expansion:
- **Scheduler (`app/scheduler/`):** `scheduler.py`, `jobs.py` (automated APScheduler trigger runs).
- **Web API (`app/main.py`):** FastAPI endpoints for dashboard/UI integration and WhatsApp delivery webhooks (`delivered` / `read` status updates).
- **Repositories & Additional Services/Schemas:** `app/database/{customer,payment,reminder}_repository.py`, `app/schemas/{customer,payment}.py`, `app/services/payment_service.py`, `app/utils/{date_utils,logging_config}.py`.
