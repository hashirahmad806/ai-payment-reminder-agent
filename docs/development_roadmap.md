# Development Roadmap — AI WhatsApp Payment Reminder Agent

## 1. Current Delivery Status

The core backend pipeline, Excel validator/importer, SQLite/env-configurable DB layer, deterministic domain tools, approval workflow, Meta WhatsApp Cloud API integration, streaming AI agent CLI, FastAPI HTTP service (`app/main.py` + `render.yaml`), and automated unit test suite are **complete and verified**. Only optional expansion modules (repository wrappers, APScheduler cron triggers, Meta delivery webhooks, structured logging helpers, and additional module test stubs) remain scaffolded as 0-byte placeholders.

```mermaid
flowchart LR
    S1["Stages 1-3: Config, Excel Validation, SQLite ORM (DONE)"] --> S2["Stages 4-6: Domain Tools, Approval, Mock & Live WhatsApp (DONE)"]
    S2 --> S3["Stages 7-9: Agent CLI, FastAPI Web Service & 29 Unit Tests (DONE)"]
    S3 --> S4["Stage 10: Repositories & Typed Schemas (PLANNED)"]
    S4 --> S5["Stage 11: APScheduler Daily Scan Jobs (PLANNED)"]
    S5 --> S6["Stage 12: Meta Webhooks, Loguru & Extra Tests (PLANNED)"]
```

---

## 2. Completed Stages (Implemented in Repository)

| Stage | Scope & Implemented Files | Verified Capabilities |
| :--- | :--- | :--- |
| **1. Configuration & Secrets** | `app/config/settings.py`, `.env.example`, `.gitignore` | Dual LLM provider support (`groq` / `openai`), Meta API version normalization, Pydantic `SecretStr` protection, startup validation. |
| **2. Data Ingestion & Validation** | `app/data/excel_reader.py`, `data_validator.py`, `importer.py`, `test_validation.py` | Reads `Customers` & `Payments` sheets preserving `phone` strings, executes 10 validation checks, and imports records idempotently into SQLite. |
| **3. Database & ORM Layer** | `app/database/connection.py`, `models.py`, `create_tables.py`, `check_tables.py`, `verify_import.py` | SQLite engine with `PRAGMA foreign_keys=ON`, `Customer`/`Payment`/`Reminder` models, amount/status `CHECK` constraints, duplicate reminder `UniqueConstraint`. |
| **4. Deterministic Tools Layer** | `app/tools/{customer,payment,reminder,report}_tools.py`, `app/tools/__init__.py` | Search customers, filter payments, calculate outstanding totals, classify `overdue`/`due_today`/`upcoming`, create duplicate-safe `pending` rows, guard approvals/retries, and build reports. |
| **5. Drafting, Approval & Mock Send** | `app/services/{message,approval,mock_whatsapp}_service.py` | Tailored polite PKR reminder drafts, terminal `A`/`R`/`S` approval workflow, and safe offline mock dispatch (`mock_sent`). |
| **6. Live Meta WhatsApp Cloud API** | `app/integrations/whatsapp/{client,templates}.py`, `app/schemas/reminder.py`, `app/services/reminder_service.py` | Pakistani/E.164 phone normalization, `text` & `template` payloads, `httpx` dispatch with `--send`, `--reminder-id`, `--template`, `--language`, `errors`, and `results` tracking. |
| **7. Streaming AI Agent & CLI UI** | `app/agent/{agent,llm,prompts,tools,cli_ui,executor}.py`, `app/agent/__init__.py` | Compiled LangChain `create_agent` with 10 registered tools, `reminder_type` filtering, single-ID dispatch, token-safe `compact_history()`, spinner/Markdown ANSI terminal UI, slash commands (`/status`, `/help`, `/clear`), and single automatic retry on Groq parse errors. |
| **8. FastAPI Web Service & Render Config** | `app/main.py`, `render.yaml`, `.python-version`, `app/database/connection.py` | REST endpoints + `/docs` Swagger UI, `/health` Render probe, automatic startup Excel seeding (`ensure_database_ready()`), optional `X-API-Key` guard (`APP_API_KEY`), configurable `DATABASE_URL`/`CORS_ORIGINS`. |
| **9. Automated Test Suite** | `tests/{test_agent,test_api,test_customer_tools,test_whatsapp}.py` | **29 passing tests** (`pytest -v`) using isolated in-memory SQLite, FastAPI `TestClient`, `httpx.MockTransport`, and `ToolReadyFakeChatModel` with zero external API calls. |

---

## 3. Planned Stages (Scaffolded Modules)

### Stage 10 — Repositories, Domain Schemas & Payment Service
- **Target files:** `app/database/customer_repository.py`, `app/database/payment_repository.py`, `app/database/reminder_repository.py`, `app/schemas/customer.py`, `app/schemas/payment.py`, `app/services/payment_service.py`.
- **Goal:** Provide reusable typed repository abstractions, Pydantic request/response schemas for `Customer` and `Payment` API serialization, and payment status mutation workflows (e.g., recording received payments and updating `status = "paid"` + `paid_date`).

### Stage 11 — Automated Scheduling (`APScheduler`)
- **Target files:** `app/scheduler/scheduler.py`, `app/scheduler/jobs.py` (`apscheduler` already listed in `requirements.txt`).
- **Goal:**
  - Periodically re-import or sync updated customer/payment records from configured data sources.
  - Roll forward overdue `pending` payment statuses when `due_date < date.today()`.
  - Run `create_reminder_records()` on schedule so newly `upcoming`, `due_today`, and `overdue` invoices enter `pending` automatically without ever bypassing the human approval gate.

### Stage 12 — Meta Delivery Webhooks, Shared Utilities & Extra Tests
- **Target files:** `app/main.py` (webhook routes), `app/utils/date_utils.py`, `app/utils/logging_config.py`, `tests/test_excel_reader.py`, `tests/test_payment_service.py`, `tests/test_reminder_service.py`, `LICENSE`.
- **Goal:**
  - Implement Meta WhatsApp Cloud API webhook verification (`GET`) and status callback handling (`POST`) to persist `delivered` / `read` / async `failed` webhook events against WhatsApp `message_id`s.
  - Requires extending `Reminder` (or adding a `delivery_logs` table) to persist the `wamid` returned by `WhatsAppSendResult.message_id`.
  - Centralize timezone-aware date/window helpers (`date_utils.py`), structured `loguru` logging (`logging_config.py`), and remaining module unit test files.
