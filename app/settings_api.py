"""Routes for a company's own AI key and WhatsApp account. Keys go in and never come back out."""
from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config.settings import get_llm_settings
from app.identity.access import is_platform_owner, uses_platform_whatsapp
from app.workspaces.dependencies import WorkspaceContext, get_db, get_workspace_context, require_admin, require_read
from app.services import connections
from app.services.auto_reminders import setting_of
from app.services.billing import subscription_of
from app.services.connections import AI_PROVIDERS, ConnectionProblem
from app.workspaces.service import write_audit


class AIConnectionRequest(BaseModel):
    provider: str = Field(max_length=32)
    api_key: str = Field(max_length=400)
    model: str = Field(default="", max_length=120)


class WhatsAppConnectionRequest(BaseModel):
    provider: str = Field(max_length=32)
    fields: dict[str, str]


def _public_base(request: Request) -> str:
    configured = os.getenv("PUBLIC_API_URL", "").strip() or os.getenv("RENDER_EXTERNAL_URL", "").strip()
    return (configured or str(request.base_url)).rstrip("/")


def _storage_is_temporary() -> bool:
    # Render's disk is wiped on every deploy, taking a SQLite file with it.
    url = os.getenv("DATABASE_URL", "").strip()
    return bool(os.getenv("RENDER")) and (not url or url.startswith("sqlite"))


def build_settings_router() -> APIRouter:
    router = APIRouter(prefix="/workspaces/{company_id}/connections", tags=["Company settings"])

    def describe(db: Session, ctx: WorkspaceContext, request: Request) -> dict[str, Any]:
        may_change = ctx.role in {"owner", "admin"}
        ai = connections.get_connection(db, ctx.company.id, "ai")
        whatsapp = connections.get_connection(db, ctx.company.id, "whatsapp")
        platform_ai = get_llm_settings(require_configured=False)
        webhook = None
        if whatsapp is not None and may_change:
            try:
                secret = connections.read_secret(whatsapp)
                suffix = "whatsapp" if whatsapp.provider == "meta" else "green-api"
                webhook = {
                    "url": f"{_public_base(request)}/webhooks/company/{ctx.company.id}/{suffix}",
                    "token": secret["webhook_token"],
                }
            except ConnectionProblem:
                webhook = None
        return {
            "can_change": may_change,
            "auto_reminders": setting_of(ctx.company),
            # The owner's own companies are not billed.
            "subscription": None if uses_platform_whatsapp(db, ctx.company.id) else subscription_of(ctx.company),
            "can_store_keys": connections.can_store_keys(),
            "storage_warning": may_change and is_platform_owner(ctx.user) and _storage_is_temporary(),
            "ai_providers": [{"key": key, "label": item["label"], "model": item["model"]} for key, item in AI_PROVIDERS.items()],
            "ai": {
                "own": None if ai is None else {
                    "provider": ai.provider,
                    "label": AI_PROVIDERS[ai.provider]["label"],
                    "model": ai.model,
                    "hint": ai.hint if may_change else None,
                },
                "built_in": platform_ai.is_configured,
            },
            "whatsapp": {
                "own": None if whatsapp is None else {
                    "provider": whatsapp.provider,
                    "label": connections.WHATSAPP_LABELS[whatsapp.provider],
                    "hint": whatsapp.hint if may_change else None,
                },
                "built_in": uses_platform_whatsapp(db, ctx.company.id),
                "webhook": webhook,
            },
        }

    def audit(db: Session, ctx: WorkspaceContext, action: str, provider: str) -> None:
        write_audit(db, company_id=ctx.company.id, actor_user_id=ctx.user.id, action=action, target=provider, metadata={})

    @router.get("")
    def read(request: Request, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        return describe(db, ctx, request)

    @router.put("/ai")
    def save_ai(payload: AIConnectionRequest, request: Request, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_admin(ctx)
        try:
            connections.save_ai(db, ctx.company.id, ctx.user.id, provider=payload.provider, api_key=payload.api_key, model=payload.model)
        except ConnectionProblem as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
        audit(db, ctx, "connections.ai_saved", payload.provider)
        db.commit()
        return describe(db, ctx, request)

    @router.put("/whatsapp")
    def save_whatsapp(payload: WhatsAppConnectionRequest, request: Request, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_admin(ctx)
        try:
            connections.save_whatsapp(db, ctx.company.id, ctx.user.id, provider=payload.provider, fields=payload.fields)
        except ConnectionProblem as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
        audit(db, ctx, "connections.whatsapp_saved", payload.provider)
        db.commit()
        return describe(db, ctx, request)

    @router.delete("/{kind}")
    def remove(kind: str, request: Request, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_admin(ctx)
        if kind not in {"ai", "whatsapp"} or not connections.remove_connection(db, ctx.company.id, kind):
            raise HTTPException(status_code=404, detail="There is nothing to remove.")
        audit(db, ctx, f"connections.{kind}_removed", kind)
        db.commit()
        return describe(db, ctx, request)

    return router
