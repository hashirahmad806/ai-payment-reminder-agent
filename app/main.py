from collections.abc import Callable
from contextlib import asynccontextmanager
import hmac
import json
import os
from pathlib import Path
from typing import Any, Literal

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request, Security, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, StreamingResponse
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.agent.agent import build_payment_reminder_agent
from app.agent.executor import (
    _format_cli_error,
    _is_parse_failure,
    _is_rate_limit,
    compact_history,
    iter_agent_stream_events,
    run_agent_instruction,
)
from app.config.settings import (
    get_green_api_settings,
    get_llm_settings,
    get_whatsapp_provider,
    get_whatsapp_settings,
)
from app.data.excel_reader import DEFAULT_WORKBOOK_PATH
from app.data.importer import import_excel_data
from app.database.connection import (
    SessionLocal,
    engine,
    ensure_database_schema,
)
from app.database.models import Base, Customer
from app.integrations.whatsapp import GreenAPIClient, WhatsAppClient
from app.schemas.reminder import ReminderDispatchSummary
from app.services.auto_reminders import is_switched_on_here, start_auto_reminders
from app.services.reminder_service import (
    send_approved_reminders,
    sync_green_api_delivery_statuses,
)
from app.services.survey_service import (
    apply_delivery_status,
    InboundMessage,
    green_api_inbound,
    meta_inbound,
    process_inbound,
    send_followup,
)
from app.services.connections import ConnectionProblem, build_whatsapp_client, get_connection
from app.services.webhook_service import (
    process_green_api_webhook_payload,
    process_whatsapp_webhook_payload,
    verify_webhook_signature,
    whatsapp_receipts,
)
from app.services.whatsapp_diagnostics import get_whatsapp_diagnostics
from app.tools.customer_tools import (
    get_customer_by_id,
    get_customer_payments,
    search_customers,
)
from app.tools.payment_tools import get_payments_by_status, get_total_outstanding
from app.tools.reminder_tools import (
    create_reminder_records,
    get_payments_needing_reminders,
    set_reminder_approval_status,
)
from app.tools.report_tools import generate_reminder_report, get_reminder_history
from app.workspace_api import build_workspace_router

VALID_DUE_FILTER_TYPES = {"all", "overdue", "due_today", "upcoming"}


class DraftRemindersRequest(BaseModel):
    """Request body for generating pending reminder drafts."""

    upcoming_days: int = Field(default=3, ge=0, le=90)


class ApprovalRequest(BaseModel):
    """Request body for explicit human approval or rejection of a reminder."""

    decision: Literal["approved", "rejected"]
    reviewer_confirmed: bool = False
    allow_retry_failed: bool = False
    allow_retry_unconfirmed: bool = False


class SendRemindersRequest(BaseModel):
    """Request body for dispatching approved reminders (dry-run by default)."""

    dry_run: bool = True
    reminder_id: int | None = None
    template_name: str | None = None
    language_code: str = "en_US"


class AgentChatRequest(BaseModel):
    """Request body for running a natural-language turn through the AI agent."""

    instruction: str = Field(..., min_length=1)
    history: list[dict[str, str]] = Field(default_factory=list)
    thread_id: str | None = None


def ensure_database_ready(
    target_engine: Engine = engine,
    session_factory: Callable[[], Session] = SessionLocal,
    seed_from_excel: bool = True,
    workbook_path: Path | None = None,
) -> None:
    """Create schema tables if missing and seed from Excel when customers is empty."""
    Base.metadata.create_all(bind=target_engine)
    ensure_database_schema(target_engine)
    if not seed_from_excel:
        return

    excel_path = workbook_path or DEFAULT_WORKBOOK_PATH
    if not excel_path.exists():
        return

    with session_factory() as session:
        has_customers = session.query(Customer.customer_id).limit(1).first() is not None

    if not has_customers:
        import_excel_data(
            file_path=excel_path,
            session_factory=session_factory,
            verbose=False,
        )


def _config_status_snapshot() -> dict[str, Any]:
    """Return non-sensitive readiness indicators for LLM and WhatsApp credentials."""
    try:
        llm = get_llm_settings(require_configured=False)
        llm_ready = llm.is_configured
        llm_provider = llm.provider
        llm_model = llm.model
    except ValueError:
        llm_ready = False
        llm_provider = None
        llm_model = None

    try:
        provider = get_whatsapp_provider()
    except ValueError:
        provider = "meta"

    whatsapp = get_whatsapp_settings(require_configured=False)
    green_api = get_green_api_settings(require_configured=False)
    is_green = provider == "green_api"
    return {
        "llm_configured": llm_ready,
        "llm_provider": llm_provider,
        "llm_model": llm_model,
        "whatsapp_provider": provider,
        "whatsapp_configured": green_api.is_configured if is_green else whatsapp.is_configured,
        "whatsapp_webhook_configured": (
            bool(green_api.webhook_token.get_secret_value().strip())
            if is_green
            else bool(whatsapp.webhook_verify_token.strip())
        ),
        "whatsapp_default_template": (
            None if is_green else (whatsapp.default_template_name.strip() or None)
        ),
    }


def _parse_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if not raw:
        return ["*"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def create_app(
    session_factory: Callable[[], Session] = SessionLocal,
    target_engine: Engine = engine,
    whatsapp_client: WhatsAppClient | GreenAPIClient | None = None,
    agent: Any = None,
    seed_from_excel: bool = True,
    workbook_path: Path | None = None,
    api_key: str | None = None,
) -> FastAPI:
    """Build the FastAPI application wired to configurable DB, agent, and WhatsApp clients."""
    api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)
    cached_agent: dict[str, Any] = {"instance": agent}

    def _resolved_api_key() -> str:
        if api_key is not None:
            return api_key.strip()
        return os.getenv("APP_API_KEY", "").strip()

    # Only a caller that passes api_key="" (tests, scripts) switches the key off.
    # A server that forgot to set APP_API_KEY stays closed.
    key_disabled = api_key is not None and not api_key.strip()

    def has_server_key(provided_key: str | None = Security(api_key_header)) -> bool:
        expected = _resolved_api_key()
        if not expected:
            return key_disabled
        return bool(provided_key) and hmac.compare_digest(provided_key.encode(), expected.encode())

    def require_api_key(allowed: bool = Depends(has_server_key)) -> None:
        """Older addresses see every company, so they are for the website owner only."""
        if not allowed and not _resolved_api_key():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Set APP_API_KEY on the server to use this address.",
            )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or missing X-API-Key header.",
            )

    def _get_agent() -> Any:
        if cached_agent["instance"] is None:
            cached_agent["instance"] = build_payment_reminder_agent(
                session_factory=session_factory,
                whatsapp_client=whatsapp_client,
            )
        return cached_agent["instance"]

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        ensure_database_ready(
            target_engine=target_engine,
            session_factory=session_factory,
            seed_from_excel=seed_from_excel,
            workbook_path=workbook_path,
        )
        stop = start_auto_reminders(session_factory, whatsapp_client) if is_switched_on_here() else None
        yield
        if stop is not None:
            stop.set()

    fastapi_app = FastAPI(
        title="AI WhatsApp Payment Reminder Agent",
        description=(
            "FastAPI service for invoice reminder tracking, human-approved WhatsApp dispatch, "
            "and LangChain AI agent operations."
        ),
        version="1.0.0",
        lifespan=lifespan,
    )

    cors_origins = _parse_cors_origins()
    if cors_origins:
        fastapi_app.add_middleware(
            CORSMiddleware,
            allow_origins=cors_origins,
            allow_credentials="*" not in cors_origins,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    @fastapi_app.get("/", tags=["System"])
    def root() -> dict[str, Any]:
        """Return service metadata and non-sensitive configuration status."""
        return {
            "service": "AI WhatsApp Payment Reminder Agent",
            "status": "ok",
            "docs": "/docs",
            "health": "/health",
            "api_key_protected": not key_disabled,
            **_config_status_snapshot(),
        }

    @fastapi_app.get("/health", tags=["System"])
    def health() -> dict[str, Any]:
        """Verify database connectivity and configuration readiness for Render health checks."""
        try:
            with session_factory() as session:
                session.execute(text("SELECT 1"))
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Database health check failed: {exc}",
            ) from exc

        return {
            "status": "healthy",
            "database": "ok",
            **_config_status_snapshot(),
        }

    @fastapi_app.get(
        "/customers",
        tags=["Customers"],
        dependencies=[Depends(require_api_key)],
    )
    def list_or_search_customers(q: str = "") -> dict[str, Any]:
        """List all customers or filter by customer_id, full_name, phone, or email."""
        matches = search_customers(q, session_factory=session_factory)
        return {"query": q, "count": len(matches), "customers": matches}

    @fastapi_app.get(
        "/customers/{customer_id}/payments",
        tags=["Customers"],
        dependencies=[Depends(require_api_key)],
    )
    def customer_payments(customer_id: str) -> dict[str, Any]:
        """Retrieve customer profile details and associated payment records."""
        customer = get_customer_by_id(customer_id, session_factory=session_factory)
        if customer is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Customer {customer_id!r} was not found.",
            )
        payments = get_customer_payments(customer_id, session_factory=session_factory)
        return {"customer": customer, "count": len(payments), "payments": payments}

    @fastapi_app.get(
        "/payments",
        tags=["Payments"],
        dependencies=[Depends(require_api_key)],
    )
    def list_payments(payment_status: str = Query(default="all", alias="status")) -> dict[str, Any]:
        """List payments filtered by status ('all', 'pending', 'overdue', or 'paid')."""
        try:
            items = get_payments_by_status(payment_status, session_factory=session_factory)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

        outstanding = get_total_outstanding(session_factory=session_factory)
        return {
            "status": payment_status,
            "count": len(items),
            "total_outstanding_amount": outstanding,
            "payments": items,
        }

    @fastapi_app.get(
        "/payments/due",
        tags=["Payments"],
        dependencies=[Depends(require_api_key)],
    )
    def list_due_payments(
        reminder_type: str = "all",
        upcoming_days: int = Query(default=3, ge=0, le=90),
    ) -> dict[str, Any]:
        """Classify unpaid payments into overdue, due_today, or upcoming categories."""
        normalized = reminder_type.strip().lower() if reminder_type else "all"
        if normalized not in VALID_DUE_FILTER_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Invalid reminder_type {reminder_type!r}. "
                    "Expected 'all', 'overdue', 'due_today', or 'upcoming'."
                ),
            )

        items = get_payments_needing_reminders(
            upcoming_days=upcoming_days,
            session_factory=session_factory,
        )
        if normalized != "all":
            items = [item for item in items if item["reminder_type"] == normalized]
        return {
            "reminder_type": normalized,
            "count": len(items),
            "eligible_payments": items,
        }

    @fastapi_app.post(
        "/reminders/drafts",
        tags=["Reminders"],
        dependencies=[Depends(require_api_key)],
    )
    def create_draft_reminders(payload: DraftRemindersRequest) -> dict[str, int]:
        """Create pending reminder records for eligible payments without duplicating."""
        return create_reminder_records(
            upcoming_days=payload.upcoming_days,
            verbose=False,
            session_factory=session_factory,
        )

    @fastapi_app.get(
        "/reminders",
        tags=["Reminders"],
        dependencies=[Depends(require_api_key)],
    )
    def list_reminders(
        reminder_status: str = Query(default="all", alias="status"),
        customer_id: str | None = None,
        limit: int = Query(default=50, ge=1, le=200),
        include_message: bool = True,
    ) -> dict[str, Any]:
        """Retrieve reminder records filtered by status or customer_id."""
        items = get_reminder_history(
            status=reminder_status,
            customer_id=customer_id,
            limit=limit,
            include_message=include_message,
            session_factory=session_factory,
        )
        return {"status": reminder_status, "count": len(items), "reminders": items}

    @fastapi_app.post(
        "/reminders/{reminder_id}/approval",
        tags=["Reminders"],
        dependencies=[Depends(require_api_key)],
    )
    def record_reminder_approval(
        reminder_id: int,
        payload: ApprovalRequest,
    ) -> dict[str, Any]:
        """Record an explicit human approval or rejection for a reminder."""
        if not payload.reviewer_confirmed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Explicit human confirmation (reviewer_confirmed=true) is required "
                    "before approving or rejecting a reminder."
                ),
            )
        try:
            return set_reminder_approval_status(
                reminder_id=reminder_id,
                decision=payload.decision,
                allow_retry_failed=payload.allow_retry_failed,
                allow_retry_unconfirmed=payload.allow_retry_unconfirmed,
                session_factory=session_factory,
            )
        except ValueError as exc:
            detail = str(exc)
            code = (
                status.HTTP_404_NOT_FOUND
                if "was not found" in detail
                else status.HTTP_400_BAD_REQUEST
            )
            raise HTTPException(status_code=code, detail=detail) from exc

    @fastapi_app.post(
        "/reminders/send",
        tags=["Reminders"],
        dependencies=[Depends(require_api_key)],
    )
    def dispatch_reminders(payload: SendRemindersRequest) -> dict[str, Any]:
        """Dispatch approved reminders (or one reminder_id) via WhatsApp Cloud API."""
        try:
            summary: ReminderDispatchSummary = send_approved_reminders(
                dry_run=payload.dry_run,
                template_name=payload.template_name,
                language_code=payload.language_code,
                reminder_id=payload.reminder_id,
                verbose=False,
                client=whatsapp_client,
                session_factory=session_factory,
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

        return {
            "dry_run": payload.dry_run,
            **summary.model_dump(),
        }

    @fastapi_app.get(
        "/whatsapp/status",
        tags=["WhatsApp"],
        dependencies=[Depends(require_api_key)],
    )
    def whatsapp_status(include_live: bool = True) -> dict[str, Any]:
        """Inspect WhatsApp env readiness, active provider health, blockers, webhooks, and templates."""
        return get_whatsapp_diagnostics(
            client=whatsapp_client,
            include_live_check=include_live,
            include_templates=True,
        )

    @fastapi_app.post(
        "/reminders/sync-delivery",
        tags=["Reminders"],
        dependencies=[Depends(require_api_key)],
    )
    def sync_delivery_statuses(minutes: int = Query(default=1440, ge=1, le=43200)) -> dict[str, Any]:
        """Sync recent Green-API outgoing delivery receipts ('sent'/'delivered'/'read') into reminder records."""
        if get_whatsapp_provider() != "green_api" and not isinstance(whatsapp_client, GreenAPIClient):
            return {"provider": "meta", "checked": 0, "updated": 0}
        try:
            green_client = whatsapp_client if isinstance(whatsapp_client, GreenAPIClient) else None
            counts = sync_green_api_delivery_statuses(
                minutes=minutes,
                client=green_client,
                session_factory=session_factory,
            )
            return {"provider": "green_api", **counts}
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

    @fastapi_app.get(
        "/reports/summary",
        tags=["Reports"],
        dependencies=[Depends(require_api_key)],
    )
    def summary_report() -> dict[str, Any]:
        """Generate aggregate counts and outstanding amounts across payments and reminders."""
        return generate_reminder_report(session_factory=session_factory)

    def _prepare_agent_turn(payload: AgentChatRequest) -> tuple[str, Any, list[dict[str, str]] | None]:
        cleaned = payload.instruction.strip()
        if not cleaned:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Instruction must not be empty.",
            )
        try:
            compiled_agent = _get_agent()
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        compacted = compact_history(payload.history) if payload.history else None
        return cleaned, compiled_agent, compacted

    def _map_agent_error_status(exc: Exception) -> int:
        if _is_rate_limit(exc):
            return status.HTTP_429_TOO_MANY_REQUESTS
        if _is_parse_failure(exc):
            return status.HTTP_502_BAD_GATEWAY
        return status.HTTP_500_INTERNAL_SERVER_ERROR

    @fastapi_app.post(
        "/agent/chat",
        tags=["Agent"],
        dependencies=[Depends(require_api_key)],
    )
    def agent_chat(payload: AgentChatRequest) -> dict[str, Any]:
        """Run a natural-language instruction through the LangChain payment reminder agent."""
        cleaned, compiled_agent, compacted = _prepare_agent_turn(payload)
        try:
            reply = run_agent_instruction(
                cleaned,
                agent=compiled_agent,
                history=compacted,
                thread_id=payload.thread_id,
            )
            return {"reply": reply}
        except Exception as exc:
            raise HTTPException(
                status_code=_map_agent_error_status(exc),
                detail=_format_cli_error(exc),
            ) from exc

    @fastapi_app.post(
        "/agent/chat/stream",
        tags=["Agent"],
        dependencies=[Depends(require_api_key)],
    )
    def agent_chat_stream(payload: AgentChatRequest) -> StreamingResponse:
        """Stream step-by-step tool lifecycle events and response tokens as Server-Sent Events."""
        cleaned, compiled_agent, compacted = _prepare_agent_turn(payload)

        def event_stream():
            try:
                for event in iter_agent_stream_events(
                    cleaned,
                    agent=compiled_agent,
                    history=compacted,
                    thread_id=payload.thread_id,
                ):
                    payload_item = {
                        key: value
                        for key, value in event.items()
                        if key != "messages"
                    }
                    yield f"data: {json.dumps(payload_item, ensure_ascii=False)}\n\n"
            except Exception as exc:
                yield (
                    "data: "
                    + json.dumps(
                        {
                            "type": "error",
                            "status": _map_agent_error_status(exc),
                            "detail": _format_cli_error(exc),
                        },
                        ensure_ascii=False,
                    )
                    + "\n\n"
                )

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

    def read_survey_replies(messages: list[InboundMessage], background: BackgroundTasks) -> None:
        for survey_id in process_inbound(messages, session_factory):
            background.add_task(send_followup, survey_id, session_factory, whatsapp_client)

    @fastapi_app.get(
        "/webhooks/whatsapp",
        tags=["Webhooks"],
    )
    def verify_whatsapp_webhook(
        hub_mode: str = Query(default="", alias="hub.mode"),
        hub_verify_token: str = Query(default="", alias="hub.verify_token"),
        hub_challenge: str = Query(default="", alias="hub.challenge"),
    ) -> PlainTextResponse:
        """Respond to Meta WhatsApp Cloud API webhook verification challenge."""
        expected_token = get_whatsapp_settings(
            require_configured=False
        ).webhook_verify_token.strip()
        if (
            not expected_token
            or hub_mode != "subscribe"
            or not hmac.compare_digest(hub_verify_token.strip(), expected_token)
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid WhatsApp webhook verification token.",
            )
        return PlainTextResponse(content=hub_challenge, status_code=status.HTTP_200_OK)

    @fastapi_app.post(
        "/webhooks/whatsapp",
        tags=["Webhooks"],
    )
    async def receive_whatsapp_webhook(
        request: Request, background: BackgroundTasks
    ) -> dict[str, Any]:
        """Ingest async Meta WhatsApp delivery status updates (sent, delivered, read, failed)."""
        raw_body = await request.body()
        app_secret = get_whatsapp_settings(
            require_configured=False
        ).app_secret.get_secret_value()
        signature = request.headers.get("X-Hub-Signature-256")
        if not verify_webhook_signature(raw_body, signature, app_secret):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid X-Hub-Signature-256 signature.",
            )

        try:
            payload = json.loads(raw_body.decode("utf-8")) if raw_body else {}
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid JSON webhook payload.",
            ) from exc

        result = process_whatsapp_webhook_payload(
            payload,
            session_factory=session_factory,
        )
        for message_id, state, reason in whatsapp_receipts(payload):
            apply_delivery_status(message_id, state, reason, session_factory)
        # Without a secret anyone could post here, so borrower replies are not trusted.
        if app_secret.strip():
            read_survey_replies(meta_inbound(payload), background)
        return {"status": "ok", **result}

    @fastapi_app.post(
        "/webhooks/green-api",
        tags=["Webhooks"],
    )
    async def receive_green_api_webhook(
        request: Request, background: BackgroundTasks
    ) -> dict[str, Any]:
        """Ingest async Green-API outgoing delivery status updates (sent, delivered, read, failed)."""
        expected_token = get_green_api_settings(
            require_configured=False
        ).webhook_token.get_secret_value().strip()
        if expected_token:
            auth_header = (request.headers.get("Authorization") or "").strip()
            provided = (
                auth_header[7:].strip()
                if auth_header.lower().startswith("bearer ")
                else auth_header
            )
            if not provided or not hmac.compare_digest(provided, expected_token):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Invalid Green-API webhook authorization token.",
                )

        raw_body = await request.body()
        try:
            payload = json.loads(raw_body.decode("utf-8")) if raw_body else {}
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid JSON Green-API webhook payload.",
            ) from exc

        result = process_green_api_webhook_payload(
            payload,
            session_factory=session_factory,
        )
        if isinstance(payload, dict) and payload.get("typeWebhook") == "outgoingMessageStatus":
            apply_delivery_status(
                str(payload.get("idMessage") or ""),
                str(payload.get("status") or "").lower(),
                None,
                session_factory,
            )
        if expected_token:
            read_survey_replies(green_api_inbound(payload), background)
        return {"status": "ok", **result}

    # A company with its own number has its own webhook address, checked with its own secret.
    def company_account(company_id: str, provider: str) -> Any:
        with session_factory() as db:
            row = get_connection(db, company_id, "whatsapp")
            if row is None or row.provider != provider:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown webhook.")
            try:
                return build_whatsapp_client(row)
            except ConnectionProblem as exc:
                raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    def company_replies(company_id: str, client: Any, messages: list, background: BackgroundTasks) -> None:
        for survey_id in process_inbound(messages, session_factory, company_id=company_id):
            background.add_task(send_followup, survey_id, session_factory, client)

    async def webhook_json(request: Request) -> Any:
        raw = await request.body()
        try:
            return json.loads(raw.decode("utf-8")) if raw else {}
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON webhook payload.") from exc

    @fastapi_app.get("/webhooks/company/{company_id}/whatsapp", tags=["Webhooks"])
    def verify_company_webhook(
        company_id: str,
        hub_mode: str = Query(default="", alias="hub.mode"),
        hub_verify_token: str = Query(default="", alias="hub.verify_token"),
        hub_challenge: str = Query(default="", alias="hub.challenge"),
    ) -> PlainTextResponse:
        expected = company_account(company_id, "meta").settings.webhook_verify_token
        if hub_mode != "subscribe" or not hmac.compare_digest(hub_verify_token.encode(), expected.encode()):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid webhook verification token.")
        return PlainTextResponse(content=hub_challenge)

    @fastapi_app.post("/webhooks/company/{company_id}/whatsapp", tags=["Webhooks"])
    async def receive_company_meta(company_id: str, request: Request, background: BackgroundTasks) -> dict[str, Any]:
        client = company_account(company_id, "meta")
        secret = client.settings.app_secret.get_secret_value()
        if not verify_webhook_signature(await request.body(), request.headers.get("X-Hub-Signature-256"), secret):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid X-Hub-Signature-256 signature.")
        payload = await webhook_json(request)
        result = process_whatsapp_webhook_payload(payload, session_factory=session_factory, company_id=company_id)
        for message_id, state, reason in whatsapp_receipts(payload):
            apply_delivery_status(message_id, state, reason, session_factory, company_id=company_id)
        company_replies(company_id, client, meta_inbound(payload), background)
        return {"status": "ok", **result}

    @fastapi_app.post("/webhooks/company/{company_id}/green-api", tags=["Webhooks"])
    async def receive_company_green_api(company_id: str, request: Request, background: BackgroundTasks) -> dict[str, Any]:
        client = company_account(company_id, "green_api")
        expected = client.settings.webhook_token.get_secret_value()
        header = (request.headers.get("Authorization") or "").strip()
        provided = header[7:].strip() if header.lower().startswith("bearer ") else header
        if not provided or not hmac.compare_digest(provided.encode(), expected.encode()):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid Green-API webhook authorization token.")
        payload = await webhook_json(request)
        result = process_green_api_webhook_payload(payload, session_factory=session_factory, company_id=company_id)
        if isinstance(payload, dict) and payload.get("typeWebhook") == "outgoingMessageStatus":
            apply_delivery_status(
                str(payload.get("idMessage") or ""),
                str(payload.get("status") or "").lower(),
                None,
                session_factory,
                company_id=company_id,
            )
        company_replies(company_id, client, green_api_inbound(payload), background)
        return {"status": "ok", **result}

    # Workspace dependencies resolve their database session from app.state.
    fastapi_app.state.session_factory = session_factory
    fastapi_app.include_router(
        build_workspace_router(
            has_server_key=has_server_key,
            session_factory=session_factory,
            whatsapp_client=whatsapp_client,
        )
    )

    return fastapi_app


app = create_app()
