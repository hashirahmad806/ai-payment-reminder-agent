# System Architecture — AI WhatsApp Payment Reminder Agent

## 1. Architectural Overview

The **AI Payment Reminder Agent** separates natural-language reasoning from deterministic business logic, database persistence, human approval enforcement, and WhatsApp delivery:

1. **AI Orchestration Layer (`app/agent/`)** — Uses LangChain (`create_agent`) backed by Groq or OpenAI (`ChatOpenAI`), a policy-enforcing system prompt (`SYSTEM_PROMPT`), token-bounded conversation compaction (`compact_history()`), automatic single-turn retry on provider parse failures, and both a real-time streaming terminal UI (`cli_ui.py` + `executor.py`) and HTTP access via FastAPI.
2. **Web Service & Deployment Layer (`app/main.py`, `render.yaml`, `.python-version`)** — Exposes REST + Swagger UI endpoints over FastAPI/Uvicorn (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`), runs `ensure_database_ready()` on startup (table creation + idempotent Excel seed when empty), serves `/health` for Render, and enforces optional `X-API-Key` (`APP_API_KEY`) authentication.
3. **Deterministic Tool Layer (`app/tools/`)** — Exposes verified Python functions for customer lookups, payment queries, date-based reminder classification, duplicate-safe reminder creation, approval transitions, and lifecycle reporting.
4. **Business Services & Integrations (`app/services/`, `app/integrations/whatsapp/`)** — Handles polite message drafting, interactive approval, mock WhatsApp simulation, and live Meta WhatsApp Cloud API delivery over `httpx`.
5. **Data Ingestion & Persistence (`app/data/`, `app/database/`)** — Loads and validates two-sheet Excel workbooks (`Customers`, `Payments`) with `pandas`/`openpyxl` and persists relational state in SQLite (`data/payment_reminder.db`, or optional `DATABASE_URL`) via SQLAlchemy 2 ORM models.
6. **Configuration & Schemas (`app/config/`, `app/schemas/`)** — Loads `.env` credentials safely (`SecretStr`) and validates dispatch payloads and summaries with Pydantic v2.

```mermaid
flowchart TB
    User["Operator / HTTP Client"] --> Executor["app/agent/executor.py & cli_ui.py"]
    User --> FastAPI["app/main.py (FastAPI + Uvicorn)"]
    FastAPI --> Agent
    FastAPI --> DomainTools
    FastAPI --> ReminderSvc
    Executor --> Agent["app/agent/agent.py (LangChain create_agent)"]
    Agent --> LLM["app/agent/llm.py (Groq / OpenAI via ChatOpenAI)"]
    Agent --> Prompt["app/agent/prompts.py (SYSTEM_PROMPT + Current Date)"]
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
| `app/config/settings.py` | `WhatsAppSettings`, `LLMSettings`, `get_whatsapp_settings()`, `get_llm_settings()`, `normalize_api_version()`, `GROQ_OPENAI_BASE_URL` | Loads `.env` (`override=False`), validates Meta credentials (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION` normalized e.g. `v22.0`) and LLM credentials (`GROQ_API_KEY` + `MODEL_PROVIDER`/`MODEL` with default `llama-3.3-70b-versatile`, or `OPENAI_API_KEY` with default `gpt-4o-mini`, plus `LLM_TEMPERATURE`), wraps secrets in `SecretStr`, and resolves Groq's OpenAI-compatible base URL (`https://api.groq.com/openai/v1`). |

### B. Data Ingestion & Validation (`app/data/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/data/excel_reader.py` | `DEFAULT_WORKBOOK_PATH`, `load_excel_data()` | Validates workbook existence and non-zero size, then reads `Customers` (`phone` preserved as `"string"` dtype) and `Payments` sheets from `data/sample_customers.xlsx`. |
| `app/data/data_validator.py` | `validate_all()`, `check_missing_values()`, `check_duplicate_ids()`, `validate_phone_numbers()`, `validate_emails()`, `validate_payment_amounts()`, `validate_payment_dates()`, `validate_payment_status()`, `validate_customer_references()` | Runs 10 DataFrame integrity checks across customer and payment sheets before import. |
| `app/data/importer.py` | `import_excel_data()` | Imports `Customers` (flushing first) and `Payments` into DB (accepting `session_factory` and `verbose`) while skipping existing primary keys and in-batch duplicate IDs. |
| `app/data/test_validation.py` | `main()` | Standalone CLI runner that prints all 10 validation checks on the sample workbook. |

### C. Database & Schemas (`app/database/`, `app/schemas/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/database/connection.py` | `BASE_DIR`, `DATABASE_DIR`, `DATABASE_PATH`, `DATABASE_URL`, `engine`, `SessionLocal`, `enable_foreign_keys()` | Resolves optional `DATABASE_URL` env var (defaulting to SQLite `data/payment_reminder.db`), normalizes `postgres://`, applies SQLite `check_same_thread=False` + `PRAGMA foreign_keys=ON`, and exposes `SessionLocal`. |
| `app/database/models.py` | `Base`, `Customer`, `Payment`, `Reminder` | Defines ORM tables: `customers`, `payments` (`CHECK amount > 0`, `CHECK status IN ('pending', 'paid', 'overdue')`), and `reminders` (`UniqueConstraint('payment_id', 'reminder_type')`). |
| `app/schemas/reminder.py` | `ReminderMessagePayload`, `WhatsAppSendResult`, `ReminderDispatchSummary` | Pydantic v2 contracts for prepared reminder payloads, Meta send results (`success`, `recipient`, `message_id`, `raw_response`), and dispatch summaries (`total`, `sent`, `failed`, `errors`, `results`). |

### D. Deterministic Domain Tools (`app/tools/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/tools/customer_tools.py` | `_serialize_customer()`, `get_customer_by_id()`, `search_customers()`, `get_customer_payments()` | Exact customer lookup, case-insensitive `ilike` search across ID/name/phone/email, and per-customer payment retrieval. |
| `app/tools/payment_tools.py` | `ALLOWED_PAYMENT_STATUSES`, `get_payments_by_status()`, `get_pending_payments()`, `get_overdue_payments()`, `get_total_outstanding()` | Joined payment/customer queries filtered by status (`all`, `pending`, `overdue`, `paid`) and unpaid balance aggregation (`pending` + `overdue`). |
| `app/tools/reminder_tools.py` | `get_payments_needing_reminders()`, `create_reminder_records()`, `set_reminder_approval_status()` | Classifies unpaid payments into `overdue`, `due_today`, and `upcoming` (`upcoming_days=3`), inserts duplicate-safe `pending` reminders (optional `verbose=False` for tool callers), and enforces guarded approval/rejection transitions (`pending` by default; `pending` or `failed` when `allow_retry_failed=True`). |
| `app/tools/report_tools.py` | `get_reminder_status_summary()`, `get_reminder_history()`, `generate_reminder_report()` | Aggregates reminder counts by status, retrieves newest-first joined history (`include_message=False` supported to reduce LLM token payload), and builds overall payment + reminder summary reports. |
| `app/tools/__init__.py` | Lazy `__getattr__` exports | Re-exports 13 public functions without triggering `runpy` circular/eager-import warnings. |

### E. Business Services & WhatsApp Integration (`app/services/`, `app/integrations/whatsapp/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/services/message_service.py` | `generate_reminder_message()`, `generate_all_reminder_messages()` | Renders polite PKR-formatted message text tailored to `overdue`, `due_today`, and `upcoming` reminder types. |
| `app/services/approval_service.py` | `review_reminder_messages()` | Interactive terminal review workflow (`Approve`, `Reject`, `Skip`) transitioning `pending` reminders in SQLite. |
| `app/services/mock_whatsapp_service.py` | `mock_send_message()`, `mock_send_approved_reminders()` | Offline development simulator processing `approved` reminders and marking them `mock_sent` + `sent_at` (or `failed`). |
| `app/services/reminder_service.py` | `send_approved_reminders()`, `_build_reminder_data()`, `_parse_args()` | Dispatches strictly `approved` reminders (all or a specific `reminder_id`) via Meta Cloud API (`dry_run` by default; `--send`, `--reminder-id`, `--template`, `--language` on CLI), collects per-item `results` and `errors`, updates `sent` + `sent_at` or `failed`, and supports `verbose=False` for tool calls. |
| `app/integrations/whatsapp/templates.py` | `normalize_whatsapp_phone()`, `build_text_message_payload()`, `build_template_message_payload()` | Normalizes Pakistani/international numbers (`03...`, `+92...`, `0092...` -> `923...`, `7-15` digits) and constructs Meta Graph API JSON payloads. |
| `app/integrations/whatsapp/client.py` | `WhatsAppClient`, `WhatsAppAPIError` | Executes `httpx` requests (`timeout=15.0`) to Meta Graph API `/messages`, raises structured `WhatsAppAPIError(status_code, details)` without leaking secrets, and extracts `wamid` message IDs. |
| `app/integrations/whatsapp/__init__.py` | Package exports | Exports `WhatsAppClient`, `WhatsAppAPIError`, and payload builders. |

### F. Streaming AI Agent (`app/agent/`)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/agent/prompts.py` | `SYSTEM_PROMPT`, `build_agent_system_prompt()` | Enforces business rules, human approval gate, database integrity, error reporting, security boundaries, and current ISO date injection. |
| `app/agent/llm.py` | `create_llm()` | Instantiates `ChatOpenAI` from `LLMSettings` (Groq or OpenAI endpoint). |
| `app/agent/tools.py` | `build_agent_tools()`, `DEFAULT_AGENT_TOOLS` | Registers 10 LangChain `@tool` wrappers bound to a configurable `session_factory` and `whatsapp_client`: `lookup_customer_tool`, `get_customer_payments_tool`, `list_payments_tool`, `classify_due_payments_tool(reminder_type, upcoming_days)`, `create_pending_reminders_tool`, `draft_reminder_messages_tool`, `get_reminder_history_tool(include_message=False)`, `get_summary_report_tool`, `record_human_approval_tool(allow_retry_failed)`, and `send_approved_reminders_tool(dry_run, reminder_id, ...)`. |
| `app/agent/agent.py` | `build_payment_reminder_agent()` | Builds the compiled LangChain `payment_reminder_agent` graph via `create_agent()`. |
| `app/agent/cli_ui.py` | `configure_terminal()`, `AnsiTheme`, `TerminalSpinner`, `StreamMarkdownRenderer`, `render_banner()`, `render_help_panel()`, `render_status_panel()` | Configures Windows UTF-8 + VT ANSI escape support, threaded spinner animation, incremental Markdown formatting, and CLI status/help views. |
| `app/agent/executor.py` | `extract_final_reply()`, `run_agent_instruction()`, `iter_agent_stream_events()`, `stream_agent_instruction()`, `compact_history()`, `_is_parse_failure()`, `_is_rate_limit()`, `_format_cli_error()`, `run_interactive_cli()` | Executes single-turn calls, shared LangChain stream events (`status`, `tool_start`, `tool_done`, `token`, `done`), CLI streaming UI, token compaction (`MAX_HISTORY_MESSAGES=8`, `MAX_HISTORY_ENTRY_CHARS=900`, `MAX_HISTORY_TOTAL_CHARS=3200`), automatic single parse-failure retry, and slash commands (`/status`, `/help`, `/clear`, `exit`). |
| `app/agent/__init__.py` | Lazy `__getattr__` exports | Exposes agent builders/runners lazily to prevent `runpy` module warnings when running `python -m app.agent.executor`. |

### G. FastAPI Web Service, React Frontend & Render Configuration (`app/main.py`, `frontend/`, Root)
| File | Key Symbols | Responsibility |
| :--- | :--- | :--- |
| `app/main.py` | `create_app()`, `app`, `ensure_database_ready()`, `DraftRemindersRequest`, `ApprovalRequest`, `SendRemindersRequest`, `AgentChatRequest` | Exposes REST + SSE (`POST /agent/chat/stream`) + `/docs` Swagger UI, seeds DB from Excel on startup when empty, serves `/health`, protects operational routes with optional `X-API-Key` (`APP_API_KEY`), and sets configurable CORS. |
| `frontend/` | React 19 + Vite + Tailwind v4 SPA | Responsive console (`OverviewPage`, `DueQueuePage`, `RemindersPage`, `CustomersPage`, `AgentChatPage`) featuring live SSE tool step timelines and formatted `MarkdownMessage` financial tables. |
| `render.yaml` | Render Blueprint | Defines Render Web Service build/start commands (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`), `/health` check, and environment variable placeholders. |
| `.python-version` | `3.12.10` | Pins the tested Python minor/patch version for Render builds. |

### H. Verification & Utility Scripts (`tests/`, `data/`, Root)
- **Automated Test Suite (`tests/` — 30 tests):**
  - `tests/test_agent.py` (10 tests: LLM settings, tool approval & single-ID/retry dispatch, `classify_due_payments_tool` filtering, offline graph execution, streaming UI & Markdown rendering, `compact_history`, parse-failure auto-retry & `_format_cli_error`)
  - `tests/test_api.py` (4 tests: startup Excel seeding + `/health` + CORS, `X-API-Key` guard + end-to-end approval/send flow, `/agent/chat` error handling, and `/agent/chat/stream` SSE lifecycle events)
  - `tests/test_customer_tools.py` (2 tests: customer/payment queries, reminder classification/creation/approval/reporting)
  - `tests/test_whatsapp.py` (14 test cases: settings normalization, phone validation & rejection, payload building, mocked HTTP send, secret protection, mocked batch dispatch)
- **Operational Scripts:** `create_tables.py`, `check_tables.py`, `verify_import.py`, `check_reminder_status.py`, `test_message.py`, `test_all_messages.py`, `data/test_connection.py`.

---

## 3. Reminder Lifecycle & Approval Guardrails

```mermaid
stateDiagram-v2
    [*] --> Pending : Eligible unpaid payment classified
    Pending --> Approved : Human approves (reviewer_confirmed=True)
    Pending --> Rejected : Human rejects (reviewer_confirmed=True)
    Pending --> Pending : Reviewer skips
    Approved --> Mock_Sent : Mock WhatsApp service
    Approved --> Sent : Live WhatsApp API accepted
    Approved --> Failed : Delivery or API error
    Failed --> Approved : Explicit retry approval (allow_retry_failed=True)
    Rejected --> [*] : Never dispatched
    Mock_Sent --> [*] : Dev cycle complete
    Sent --> [*] : sent_at logged & message_id returned
```

Key architectural invariants enforced by code:
- **No unapproved sends:** Both `send_approved_reminders()` and `mock_send_approved_reminders()` query strictly for `Reminder.status == "approved"`.
- **Explicit confirmation & retry guards:** `record_human_approval_tool` rejects calls unless `reviewer_confirmed=True`; `set_reminder_approval_status()` only accepts `pending` records unless `allow_retry_failed=True` is explicitly provided for a `failed` record.
- **Scoped dispatch & quiet tools:** `send_approved_reminders_tool` accepts an optional `reminder_id` to dispatch one approved record without touching others, runs with `verbose=False` so stdout does not corrupt the terminal spinner, and returns structured `errors` and `results`.
- **No direct LLM SQL or destructive edits:** All reads and reminder updates run exclusively through deterministic Python tools and SQLAlchemy ORM models with foreign-key enforcement enabled.
- **Secret isolation:** `.env` credentials are wrapped in Pydantic `SecretStr`, never printed in error messages or logs, and ignored by Git via `.gitignore`.

---

## 4. Planned Scaffold Modules

The following 0-byte placeholder files (and webhook handlers) remain available for upcoming expansion stages (detailed in [development_roadmap.md](development_roadmap.md)):
- **Scheduler (`app/scheduler/`):** `scheduler.py`, `jobs.py` (APScheduler automated reminder scan jobs).
- **Meta Webhooks (`app/main.py`):** Future Meta WhatsApp webhook endpoints for asynchronous `delivered` / `read` status updates.
- **Repositories, Schemas, Services & Utilities:** `app/database/{customer,payment,reminder}_repository.py`, `app/schemas/{customer,payment}.py`, `app/services/payment_service.py`, `app/utils/{date_utils,logging_config}.py`.
- **Dedicated Test Stubs:** `tests/test_excel_reader.py`, `tests/test_payment_service.py`, `tests/test_reminder_service.py`.
