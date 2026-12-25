"""Workspace/auth API router factory."""
from __future__ import annotations

from datetime import date
from typing import Any, Callable

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agent_api import build_agent_router
from app.config.settings import WhatsAppSettings, get_google_oauth_client_id
from app.identity.access import (
    NO_WHATSAPP,
    cancel_link,
    check_link,
    create_link,
    describe_link,
    is_platform_owner,
    list_links,
    use_link,
    uses_platform_whatsapp,
)
from app.identity.attempts import SignInAttempts
from app.identity.schemas import (
    AcceptInvitationRequest,
    ActivationCheckRequest,
    ActivationLinkCreateRequest,
    CustomerCreateRequest,
    GoogleAuthRequest,
    ImportRowsRequest,
    InvitationCreateRequest,
    LoginRequest,
    PaymentCreateRequest,
    PaymentStatusPatchRequest,
    RegisterRequest,
    WorkspaceCreateRequest,
    WorkspacePatchRequest,
)
from app.identity.service import (
    accept_invitation,
    company_to_detail,
    company_to_summary,
    create_company_with_owner,
    create_invitation,
    list_workspaces_for_user,
    login_or_register_google,
    login_user,
    normalize_email,
    register_user,
    revoke_session,
    user_to_dict,
    write_audit,
)
from app.importing.files import MAX_FILE_BYTES, ImportProblem, read_spreadsheet
from app.importing.photo import PhotoLimit, PhotoUnavailable, photo_type, read_photo
from app.importing.service import check_rows, save_rows
from app.services.auto_reminders import SETTING as AUTO_SETTING, clean_setting, setting_of
from app.services.billing import list_clients, record_payment, update_client
from app.services.team import cancel_invitation, list_invitations, remove_member
from app.services.connections import ConnectionProblem, ai_settings_for, has_whatsapp, whatsapp_client_for
from app.settings_api import build_settings_router
from app.schemas.reminder import ReminderDispatchSummary
from app.services.reminder_service import send_approved_reminders, sync_green_api_delivery_statuses
from app.services.survey_service import (
    SurveyError,
    SurveyNotFound,
    SurveyNotReady,
    create_survey_drafts,
    decide_survey,
    list_surveys,
    mark_handled,
    send_survey,
    survey_out,
    survey_readiness,
)
from app.services.whatsapp_diagnostics import get_whatsapp_diagnostics
from app.tools.reminder_tools import (
    create_reminder_records,
    get_payments_needing_reminders,
    set_reminder_approval_status,
)
from app.workspaces.dependencies import (
    WorkspaceContext,
    get_bearer_token,
    get_current_user,
    get_db,
    get_workspace_context,
    require_admin,
    require_read,
    require_write,
)
from app.workspaces.service import (
    create_customer,
    create_payment,
    get_integration_status,
    get_workspace_detail,
    get_workspace_summary,
    list_audit_events,
    list_customers,
    list_members,
    list_payments,
    list_reminders,
    patch_integration,
    patch_payment_status,
    patch_workspace,
)


class ClientChange(BaseModel):
    monthly_fee: float | None = Field(default=None, ge=0, le=1_000_000_000)
    paid_until: date | None = None
    paused: bool | None = None


def build_workspace_router(
    *,
    has_server_key: Callable[..., bool],
    session_factory: Callable[[], Session],
    whatsapp_client: Any = None,
) -> APIRouter:
    """Create router for auth + workspace endpoints."""
    router = APIRouter()
    attempts = SignInAttempts()

    def require_platform_owner(user=Depends(get_current_user)):
        if not is_platform_owner(user):
            raise HTTPException(status_code=403, detail="Only the website owner can do this.")
        return user

    photo_limit = PhotoLimit()

    def sender(db: Session, company_id: str) -> Any:
        """The account this company sends from, or a refusal. It is never another company's."""
        try:
            return whatsapp_client_for(db, company_id, whatsapp_client)
        except ConnectionProblem as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    @router.get("/platform/activation-links", tags=["Website owner"])
    def platform_links(_owner=Depends(require_platform_owner), db: Session = Depends(get_db)) -> dict[str, Any]:
        return {"links": list_links(db)}

    @router.post("/platform/activation-links", tags=["Website owner"])
    def platform_create_link(
        payload: ActivationLinkCreateRequest,
        owner=Depends(require_platform_owner),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        return create_link(db, owner=owner, email=str(payload.email), company_name=payload.company_name)

    @router.post("/platform/activation-links/{link_id}/cancel", tags=["Website owner"])
    def platform_cancel_link(
        link_id: str,
        _owner=Depends(require_platform_owner),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        return {"link": cancel_link(db, link_id)}

    @router.get("/platform/clients", tags=["Website owner"])
    def platform_clients(_owner=Depends(require_platform_owner), db: Session = Depends(get_db)) -> dict[str, Any]:
        return {"clients": list_clients(db)}

    @router.patch("/platform/clients/{client_id}", tags=["Website owner"])
    def platform_update_client(
        client_id: str,
        payload: ClientChange,
        owner=Depends(require_platform_owner),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        return {"client": update_client(db, owner, client_id, payload.model_dump(exclude_unset=True))}

    @router.post("/platform/clients/{client_id}/payments", tags=["Website owner"])
    def platform_record_payment(
        client_id: str,
        owner=Depends(require_platform_owner),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        return {"client": record_payment(db, owner, client_id)}

    # A POST keeps the code out of addresses, browser history and server logs.
    @router.post("/auth/activation", tags=["Auth"])
    def auth_activation(payload: ActivationCheckRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
        return describe_link(db, payload.code)

    @router.get("/auth/providers", tags=["Auth"])
    def auth_providers() -> dict[str, Any]:
        client_id = get_google_oauth_client_id()
        return {
            "google": {"enabled": bool(client_id), "client_id": client_id or None},
            "password": {"enabled": True},
        }

    @router.post("/auth/register", tags=["Auth"])
    def auth_register(
        payload: RegisterRequest,
        server_key_given: bool = Depends(has_server_key),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        token, user, workspaces = register_user(
            db,
            email=payload.email,
            password=payload.password,
            full_name=payload.full_name,
            company_name=payload.company_name,
            activation_code=payload.activation_code,
            invite_token=payload.invite_token,
            has_server_key=server_key_given,
            lending_type=payload.lending_type,
            currency=payload.currency,
            whatsapp_provider=payload.whatsapp_provider,
            ai_provider=payload.ai_provider,
        )
        return {"token": token, "user": user_to_dict(user), "workspaces": workspaces}

    @router.post("/auth/login", tags=["Auth"])
    def auth_login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
        email = normalize_email(payload.email)
        attempts.start(email)
        token, user, workspaces = login_user(db, email=email, password=payload.password)
        attempts.succeeded(email)
        return {"token": token, "user": user_to_dict(user), "workspaces": workspaces}

    @router.post("/auth/google", tags=["Auth"])
    def auth_google(payload: GoogleAuthRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
        token, user, workspaces = login_or_register_google(
            db, id_token=payload.id_token, invite_token=payload.invite_token
        )
        return {"token": token, "user": user_to_dict(user), "workspaces": workspaces}

    @router.get("/auth/me", tags=["Auth"])
    def auth_me(user=Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
        return {"user": user_to_dict(user), "workspaces": list_workspaces_for_user(db, user.id)}

    @router.post("/auth/invitations/accept", tags=["Auth"])
    def auth_accept_invitation(
        payload: AcceptInvitationRequest,
        user=Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        workspace = accept_invitation(db, user=user, invite_token=payload.invite_token)
        return {"workspace": workspace}

    @router.post("/auth/logout", tags=["Auth"])
    def auth_logout(
        token: str = Depends(get_bearer_token),
        _user=Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        revoked = revoke_session(db, token)
        db.commit()
        return {"success": bool(revoked)}

    @router.get("/workspaces", tags=["Workspaces"])
    def list_workspaces(user=Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
        return {"workspaces": list_workspaces_for_user(db, user.id)}

    @router.post("/workspaces", tags=["Workspaces"])
    def create_workspace(
        payload: WorkspaceCreateRequest,
        user=Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        link = None
        if not is_platform_owner(user):
            link = check_link(db, payload.activation_code, user.email)
        company = create_company_with_owner(
            db,
            owner=user,
            company_name=payload.name,
            lending_type=payload.lending_type,
            currency=payload.currency,
        )
        if link is not None:
            use_link(db, link, company)
        write_audit(db, company_id=company.id, actor_user_id=user.id, action="workspace.created", target=company.id, metadata={"name": company.name})
        db.commit()
        return {"workspace": company_to_summary(company, "owner")}

    @router.get("/workspaces/{company_id}", tags=["Workspaces"])
    def get_workspace(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        return {"workspace": get_workspace_detail(db, ctx.company.id, ctx.role)}

    @router.patch("/workspaces/{company_id}", tags=["Workspaces"])
    def update_workspace(
        payload: WorkspacePatchRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_admin(ctx)
        changes = payload.model_dump(exclude_unset=True)
        chosen = (changes.get("settings") or {}).get(AUTO_SETTING)
        if chosen is not None:
            try:
                changes["settings"][AUTO_SETTING] = clean_setting(chosen)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            if changes["settings"][AUTO_SETTING]["enabled"] and not has_whatsapp(db, ctx.company.id):
                raise HTTPException(status_code=409, detail="Connect WhatsApp before switching on automatic reminders.")
        company = patch_workspace(db, ctx.company, ctx.user, changes)
        return {"workspace": company_to_detail(company, ctx.role)}

    @router.get("/workspaces/{company_id}/members", tags=["Workspaces"])
    def get_members(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_admin(ctx)
        return {"members": list_members(db, ctx.company.id)}

    @router.get("/workspaces/{company_id}/invitations", tags=["Workspaces"])
    def get_invitations(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_admin(ctx)
        return {"invitations": list_invitations(db, ctx.company.id)}

    @router.delete("/workspaces/{company_id}/invitations/{invitation_id}", tags=["Workspaces"])
    def delete_invitation(
        invitation_id: str,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_admin(ctx)
        cancel_invitation(db, ctx.company.id, ctx.user, ctx.role, invitation_id)
        return {"cancelled": True}

    @router.delete("/workspaces/{company_id}/members/{user_id}", tags=["Workspaces"])
    def delete_member(
        user_id: str,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_admin(ctx)
        remove_member(db, ctx.company.id, ctx.user, ctx.role, user_id)
        return {"removed": True}

    @router.post("/workspaces/{company_id}/invitations", tags=["Workspaces"])
    def invite_member(
        payload: InvitationCreateRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_admin(ctx)
        role = payload.role
        if role in {"owner", "admin"} and ctx.role != "owner":
            raise HTTPException(status_code=403, detail="Only owners can invite admin/owner.")
        return create_invitation(db, company_id=ctx.company.id, actor=ctx.user, email=str(payload.email), role=role)

    @router.get("/workspaces/{company_id}/audit", tags=["Workspaces"])
    def get_audit(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_admin(ctx)
        return {"events": list_audit_events(db, ctx.company.id)}

    @router.get("/workspaces/{company_id}/summary", tags=["Workspace Data"])
    def workspace_summary(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        surveys = list_surveys(db, ctx.company.id)
        return {
            **get_workspace_summary(db, ctx.company.id),
            "survey_attention_count": sum(1 for survey in surveys if survey["attention"]),
        }

    @router.get("/workspaces/{company_id}/customers", tags=["Workspace Data"])
    def workspace_customers(
        q: str = "",
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_read(ctx)
        customers = list_customers(db, ctx.company.id, q=q)
        return {"query": q, "count": len(customers), "customers": customers}

    @router.post("/workspaces/{company_id}/customers", tags=["Workspace Data"])
    def workspace_create_customer(
        payload: CustomerCreateRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        customer = create_customer(db, ctx.company.id, ctx.user, payload.model_dump())
        return {"customer": customer}

    @router.post("/workspaces/{company_id}/import/read", tags=["Workspace Data"])
    async def workspace_import_read(
        request: Request,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        """Read an Excel file, CSV file or photo sent as the request body. Saves nothing."""
        require_write(ctx)
        data = bytearray()
        async for chunk in request.stream():
            data += chunk
            if len(data) > MAX_FILE_BYTES:
                raise HTTPException(status_code=413, detail="This file is larger than 5 MB. Use a smaller one.")
        content = bytes(data)
        is_photo = photo_type(content) is not None
        if is_photo and not photo_limit.take(ctx.company.id):
            raise HTTPException(status_code=429, detail="You have read many photos in the last hour. Try again later, or use an Excel file.")

        own_ai = None
        if is_photo:
            try:
                own_ai = ai_settings_for(db, ctx.company.id)
            except ConnectionProblem as exc:
                raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

        def read() -> dict[str, Any]:
            if not is_photo:
                found = read_spreadsheet(content)
            elif own_ai is None:
                found = read_photo(content)
            else:
                found = read_photo(content, own_ai)
            return {
                "source": "photo" if is_photo else "file",
                "notes": found["notes"],
                "rows": check_rows(db, ctx.company, found["rows"]),
            }

        try:
            return await run_in_threadpool(read)
        except ImportProblem as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except PhotoUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

    @router.post("/workspaces/{company_id}/import/check", tags=["Workspace Data"])
    def workspace_import_check(
        payload: ImportRowsRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        return {"rows": check_rows(db, ctx.company, [row.model_dump() for row in payload.rows])}

    @router.post("/workspaces/{company_id}/import/save", tags=["Workspace Data"])
    def workspace_import_save(
        payload: ImportRowsRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        """Add every row, or none if one still has a problem. Sends no messages."""
        require_write(ctx)
        if not payload.reviewer_confirmed:
            raise HTTPException(status_code=400, detail="Review the list before you add it.")
        return save_rows(db, ctx.company, ctx.user, [row.model_dump() for row in payload.rows], payload.source)

    @router.get("/workspaces/{company_id}/payments", tags=["Workspace Data"])
    def workspace_payments(
        status_filter: str = Query(default="all", alias="status"),
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_read(ctx)
        payments = list_payments(db, ctx.company.id, status_filter=status_filter)
        total_outstanding = sum(float(p["amount"]) for p in payments if p["status"] in {"pending", "overdue"})
        return {"status": status_filter, "count": len(payments), "total_outstanding_amount": total_outstanding, "payments": payments}

    @router.post("/workspaces/{company_id}/payments", tags=["Workspace Data"])
    def workspace_create_payment(
        payload: PaymentCreateRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        payment = create_payment(db, ctx.company.id, ctx.user, payload.model_dump())
        return {"payment": payment}

    @router.patch("/workspaces/{company_id}/payments/{payment_id}", tags=["Workspace Data"])
    def workspace_patch_payment(
        payment_id: str,
        payload: PaymentStatusPatchRequest,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        payment = patch_payment_status(db, ctx.company.id, ctx.user, payment_id, payload.model_dump())
        return {"payment": payment}

    @router.get("/workspaces/{company_id}/due", tags=["Workspace Data"])
    def workspace_due(
        reminder_type: str = "all",
        upcoming_days: int = Query(default=3, ge=0, le=90),
        ctx: WorkspaceContext = Depends(get_workspace_context),
    ) -> dict[str, Any]:
        require_read(ctx)
        normalized = (reminder_type or "all").strip().lower()
        if normalized not in {"all", "overdue", "due_today", "upcoming"}:
            raise HTTPException(status_code=400, detail="Invalid reminder_type.")
        items = get_payments_needing_reminders(
            upcoming_days=upcoming_days,
            session_factory=session_factory,
            company_id=ctx.company.id,
        )
        if normalized != "all":
            items = [item for item in items if item["reminder_type"] == normalized]
        return {"reminder_type": normalized, "count": len(items), "eligible_payments": items}

    @router.post("/workspaces/{company_id}/reminders/drafts", tags=["Workspace Data"])
    def workspace_create_drafts(
        payload: dict[str, Any],
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        upcoming_days = int(payload.get("upcoming_days", 3))
        result = create_reminder_records(
            upcoming_days=upcoming_days,
            verbose=False,
            session_factory=session_factory,
            company_id=ctx.company.id,
        )
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action="reminders.drafts_created", target=ctx.company.id, metadata=result)
        db.commit()
        return result

    @router.get("/workspaces/{company_id}/reminders", tags=["Workspace Data"])
    def workspace_reminders(
        status_filter: str = Query(default="all", alias="status"),
        limit: int = Query(default=50, ge=1, le=200),
        include_message: bool = True,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_read(ctx)
        items = list_reminders(db, ctx.company.id, status_filter=status_filter, limit=limit, include_message=include_message)
        return {"status": status_filter, "count": len(items), "reminders": items, "automatic": setting_of(ctx.company)}

    @router.post("/workspaces/{company_id}/reminders/{reminder_id}/approval", tags=["Workspace Data"])
    def workspace_approval(
        reminder_id: int,
        payload: dict[str, Any],
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        reviewer_confirmed = bool(payload.get("reviewer_confirmed", False))
        if not reviewer_confirmed:
            raise HTTPException(status_code=400, detail="Explicit human confirmation (reviewer_confirmed=true) is required before approving or rejecting a reminder.")
        try:
            result = set_reminder_approval_status(
                reminder_id=reminder_id,
                decision=str(payload.get("decision", "")),
                allow_retry_failed=bool(payload.get("allow_retry_failed", False)),
                allow_retry_unconfirmed=bool(payload.get("allow_retry_unconfirmed", False)),
                session_factory=session_factory,
                company_id=ctx.company.id,
            )
        except ValueError as exc:
            detail = str(exc)
            code = 404 if "was not found" in detail else 400
            raise HTTPException(status_code=code, detail=detail) from exc
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action="reminder.approval", target=str(reminder_id), metadata={"decision": payload.get("decision")})
        db.commit()
        return result

    @router.post("/workspaces/{company_id}/reminders/send", tags=["Workspace Data"])
    def workspace_send(
        payload: dict[str, Any],
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        reminder_id = payload.get("reminder_id")
        # Only an explicit false sends for real; null or malformed values stay a dry run.
        dry_run = payload.get("dry_run") is not False
        client = whatsapp_client if dry_run else sender(db, ctx.company.id)
        # verify reminder belongs to company when specified
        if reminder_id is not None:
            from app.database.models import Reminder
            with session_factory() as s:
                rem = s.get(Reminder, int(reminder_id))
                if rem is None or rem.company_id != ctx.company.id:
                    raise HTTPException(status_code=404, detail="Reminder not found.")
        try:
            summary: ReminderDispatchSummary = send_approved_reminders(
                dry_run=dry_run,
                template_name=payload.get("template_name"),
                language_code=payload.get("language_code", "en_US"),
                reminder_id=reminder_id,
                verbose=False,
                client=client,
                session_factory=session_factory,
                company_id=ctx.company.id,
            )
        except ValueError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        write_audit(
            db,
            company_id=ctx.company.id,
            actor_user_id=ctx.user.id,
            action="reminders.dispatched",
            target=str(reminder_id) if reminder_id is not None else "batch",
            metadata={"dry_run": dry_run, "sent": summary.sent, "failed": summary.failed},
        )
        db.commit()
        return {"dry_run": dry_run, **summary.model_dump()}

    @router.post("/workspaces/{company_id}/reminders/sync-delivery", tags=["Workspace Data"])
    def workspace_sync_delivery(
        minutes: int = Query(default=1440, ge=1, le=43200),
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        client = sender(db, ctx.company.id)
        if client is not None and getattr(client, "provider_name", "green_api") != "green_api":
            raise HTTPException(status_code=400, detail="Meta sends delivery updates by itself; there is nothing to sync.")
        try:
            counts = sync_green_api_delivery_statuses(minutes=minutes, client=client, session_factory=session_factory, company_id=ctx.company.id)
        except ValueError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        return {"provider": "green_api", **counts}

    def survey_http_error(exc: SurveyError) -> HTTPException:
        code = 404 if isinstance(exc, SurveyNotFound) else 503 if isinstance(exc, SurveyNotReady) else 400
        return HTTPException(status_code=code, detail=str(exc))

    @router.get("/workspaces/{company_id}/surveys", tags=["Surveys"])
    def workspace_surveys(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        try:
            readiness = survey_readiness(whatsapp_client_for(db, ctx.company.id, whatsapp_client))
        except ConnectionProblem as exc:
            readiness = {**survey_readiness(), "ready": False, "problems": [str(exc)]}
        return {"surveys": list_surveys(db, ctx.company.id), "readiness": readiness}

    @router.post("/workspaces/{company_id}/surveys/drafts", tags=["Surveys"])
    def workspace_survey_drafts(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_write(ctx)
        counts = create_survey_drafts(db, ctx.company.id)
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action="surveys.drafts_created", target=ctx.company.id, metadata=counts)
        db.commit()
        return counts

    @router.post("/workspaces/{company_id}/surveys/{survey_id}/approval", tags=["Surveys"])
    def workspace_survey_approval(
        survey_id: int,
        payload: dict[str, Any],
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        if payload.get("reviewer_confirmed") is not True:
            raise HTTPException(status_code=400, detail="Confirm that you reviewed this survey (reviewer_confirmed=true).")
        try:
            survey = decide_survey(
                db,
                ctx.company.id,
                survey_id,
                str(payload.get("decision", "")),
                allow_retry_failed=payload.get("allow_retry_failed") is True,
            )
        except SurveyError as exc:
            raise survey_http_error(exc) from exc
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action="survey.approval", target=str(survey_id), metadata={"decision": survey.status})
        db.commit()
        return {"survey": survey_out(survey)}

    @router.post("/workspaces/{company_id}/surveys/{survey_id}/send", tags=["Surveys"])
    def workspace_survey_send(
        survey_id: int,
        payload: dict[str, Any],
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        # Only an explicit false sends for real.
        dry_run = payload.get("dry_run") is not False
        client = whatsapp_client if dry_run else sender(db, ctx.company.id)
        try:
            result = send_survey(db, ctx.company.id, survey_id, dry_run=dry_run, client=client)
        except SurveyError as exc:
            raise survey_http_error(exc) from exc
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action="survey.dispatched", target=str(survey_id), metadata={"dry_run": dry_run, "sent": result["sent"], "failed": result["failed"]})
        db.commit()
        return result

    @router.post("/workspaces/{company_id}/surveys/{survey_id}/handled", tags=["Surveys"])
    def workspace_survey_handled(
        survey_id: int,
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_write(ctx)
        try:
            survey = mark_handled(db, ctx.company.id, survey_id)
        except SurveyError as exc:
            raise survey_http_error(exc) from exc
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action="survey.handled", target=str(survey_id))
        db.commit()
        return {"survey": survey_out(survey)}

    @router.get("/workspaces/{company_id}/integrations", tags=["Workspace Data"])
    def workspace_integrations(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        items = get_integration_status(db, ctx.company.id)
        for item in items:
            item["can_configure"] = ctx.role in {"owner", "admin"}
            if item["key"] == "whatsapp" and not has_whatsapp(db, ctx.company.id):
                item.update(state="not_configured", detail=NO_WHATSAPP)
        return {"integrations": items}

    @router.patch("/workspaces/{company_id}/integrations/{key}", tags=["Workspace Data"])
    def workspace_patch_integration(
        key: str,
        payload: dict[str, Any],
        ctx: WorkspaceContext = Depends(get_workspace_context),
        db: Session = Depends(get_db),
    ) -> dict[str, Any]:
        require_admin(ctx)
        item = patch_integration(db, ctx.company.id, ctx.user, key, payload)
        item["can_configure"] = True
        if key == "whatsapp" and not has_whatsapp(db, ctx.company.id):
            item.update(state="not_configured", detail=NO_WHATSAPP)
        return {"integration": item}

    @router.get("/workspaces/{company_id}/whatsapp/status", tags=["Workspace Data"])
    def workspace_whatsapp_status(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        try:
            client = whatsapp_client_for(db, ctx.company.id, whatsapp_client)
        except ConnectionProblem:
            # Blank settings: a client must never see the owner's number or account.
            blank = get_whatsapp_diagnostics(settings=WhatsAppSettings(), include_live_check=False, include_templates=False)
            issue = {"entity_type": "CONFIG", "error_code": None, "message": NO_WHATSAPP, "solution": None}
            return {**blank, "blockers": [issue], "warnings": []}
        return get_whatsapp_diagnostics(client=client, include_live_check=True, include_templates=True)

    router.include_router(build_agent_router(session_factory))
    router.include_router(build_settings_router())

    return router
