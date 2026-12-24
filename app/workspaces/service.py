"""Workspace business service: tenant-scoped CRUD and integrations."""
from __future__ import annotations

import json
from datetime import datetime, timezone, date
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.models import (
    AuditEvent,
    Company,
    CompanyIntegration,
    CompanyMembership,
    Customer,
    Payment,
    Reminder,
    User,
)
from app.identity.service import company_to_detail, company_to_summary, ensure_default_integrations, write_audit, _utcnow
from app.services.message_service import message_for
from app.tools.report_tools import get_reminder_status_summary
from app.config.settings import (
    get_google_oauth_client_id,
    get_green_api_settings,
    get_llm_settings,
    get_whatsapp_provider,
    get_whatsapp_settings,
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_workspace_detail(db: Session, company_id: str, role: str) -> dict[str, Any]:
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found.")
    ensure_default_integrations(db, company_id)
    return company_to_detail(company, role)


def patch_workspace(db: Session, company: Company, actor: User, payload: dict[str, Any]) -> dict[str, Any]:
    """Patch workspace and audit."""
    changed: dict[str, Any] = {}
    for field in ("name", "lending_type", "currency", "onboarding_complete"):
        if field in payload and payload[field] is not None:
            setattr(company, field, payload[field])
            changed[field] = payload[field]
    if "settings" in payload and payload["settings"] is not None:
        base = dict(company.settings or {})
        base.update(payload["settings"] or {})
        company.settings = base
        changed["settings"] = payload["settings"]
    db.add(company)
    if changed:
        write_audit(db, company_id=company.id, actor_user_id=actor.id, action="workspace.updated", target=company.id, metadata=changed)
    db.commit()
    db.refresh(company)
    # role unknown here; caller will pass
    return company


def list_members(db: Session, company_id: str) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(CompanyMembership, User)
            .join(User, User.id == CompanyMembership.user_id)
            .where(CompanyMembership.company_id == company_id)
            .order_by(CompanyMembership.joined_at.asc())
        ).all()
    )
    return [
        {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": m.role,
            "joined_at": m.joined_at.isoformat() if m.joined_at else None,
        }
        for m, user in rows
    ]


def list_audit_events(db: Session, company_id: str, limit: int = 100) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(AuditEvent, User.email)
            .outerjoin(User, User.id == AuditEvent.actor_user_id)
            .where(AuditEvent.company_id == company_id)
            .order_by(AuditEvent.id.desc())
            .limit(limit)
        ).all()
    )
    events: list[dict[str, Any]] = []
    for ev, actor_email in rows:
        events.append(
            {
                "id": ev.id,
                "actor_email": actor_email,
                "action": ev.action,
                "target": ev.target,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
                "metadata": ev.metadata_json or {},
            }
        )
    return events


def _customer_out(customer: Customer) -> dict[str, Any]:
    return {
        "customer_id": customer.customer_id,
        "full_name": customer.full_name,
        "phone": customer.phone,
        "email": customer.email,
        "company_id": customer.company_id,
    }


def _loan_status(payment: Payment) -> str:
    """An unpaid loan is overdue from the day after its return date, whatever was saved with it."""
    if payment.status == "paid":
        return "paid"
    return "overdue" if payment.due_date < date.today() else "pending"


def _payment_out(payment: Payment, customer: Customer | None = None) -> dict[str, Any]:
    return {
        "payment_id": payment.payment_id,
        "customer_id": payment.customer_id,
        "customer_name": customer.full_name if customer else None,
        "phone": customer.phone if customer else None,
        "invoice_number": payment.invoice_number,
        "amount": payment.amount,
        "currency": payment.currency,
        "due_date": str(payment.due_date),
        "status": _loan_status(payment),
        "paid_date": str(payment.paid_date) if payment.paid_date else None,
        "company_id": payment.company_id,
    }


def _still_needed() -> Any:
    """Hides unsent reminders once their loan is paid; they return if the payment is undone."""
    return or_(Payment.status != "paid", Reminder.status.notin_(["pending", "approved"]))


def _reminder_out(reminder: Reminder, payment: Payment, customer: Customer, lender: str | None, include_message: bool) -> dict[str, Any]:
    item: dict[str, Any] = {
        "reminder_id": reminder.reminder_id,
        "customer_id": customer.customer_id,
        "customer_name": customer.full_name,
        "phone": customer.phone,
        "payment_id": payment.payment_id,
        "invoice_number": payment.invoice_number,
        "amount": payment.amount,
        "currency": payment.currency,
        "due_date": str(payment.due_date),
        "payment_status": _loan_status(payment),
        "reminder_type": reminder.reminder_type,
        "status": reminder.status,
        "sent_at": reminder.sent_at.isoformat() if reminder.sent_at else None,
        "whatsapp_message_id": reminder.whatsapp_message_id,
        "delivery_status": reminder.delivery_status,
        "failure_reason": reminder.failure_reason,
        "company_id": reminder.company_id,
    }
    if include_message:
        item["message"] = message_for(reminder, payment, customer, lender)
    return item


def list_customers(db: Session, company_id: str, q: str = "") -> list[dict[str, Any]]:
    query = db.query(Customer).filter(Customer.company_id == company_id)
    cleaned = (q or "").strip()
    if cleaned:
        pattern = f"%{cleaned}%"
        query = query.filter(
            or_(
                Customer.customer_id.ilike(pattern),
                Customer.full_name.ilike(pattern),
                Customer.phone.ilike(pattern),
                Customer.email.ilike(pattern),
            )
        )
    rows = query.order_by(Customer.customer_id).all()
    return [_customer_out(c) for c in rows]


def _next_customer_id(db: Session, company_id: str) -> str:
    # company-scoped generated id (does not conflict with legacy global PKs because prefix differs)
    count = db.query(func.count(Customer.customer_id)).filter(Customer.company_id == company_id).scalar() or 0
    for n in range(count + 1, count + 10000):
        cand = f"C{n:04d}-{company_id[-4:]}"
        exists = db.get(Customer, cand)
        if exists is None:
            return cand
    raise HTTPException(status_code=500, detail="Unable to generate customer id.")


def create_customer(db: Session, company_id: str, actor: User, payload: dict[str, Any]) -> dict[str, Any]:
    customer_id = (payload.get("customer_id") or "").strip() or _next_customer_id(db, company_id)
    existing = db.get(Customer, customer_id)
    if existing is not None:
        if existing.company_id == company_id:
            raise HTTPException(status_code=409, detail="Customer ID already exists in this workspace.")
        # global PK collision with other tenant/legacy row - force generated id
        customer_id = _next_customer_id(db, company_id)
    # Duplicate by phone, or by email when one was given (NULL emails never match).
    email = payload.get("email") or None
    duplicate_match = Customer.phone == payload["phone"].strip()
    if email is not None:
        duplicate_match = or_(duplicate_match, Customer.email == email)
    dup = (
        db.query(Customer)
        .filter(Customer.company_id == company_id)
        .filter(duplicate_match)
        .first()
    )
    if dup is not None:
        raise HTTPException(status_code=409, detail="Customer with same phone/email already exists in this workspace.")
    customer = Customer(
        customer_id=customer_id,
        company_id=company_id,
        full_name=payload["full_name"].strip(),
        phone=payload["phone"].strip(),
        email=email,
    )
    db.add(customer)
    write_audit(db, company_id=company_id, actor_user_id=actor.id, action="customer.created", target=customer.customer_id, metadata={"name": customer.full_name})
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Customer already exists.") from exc
    db.refresh(customer)
    return _customer_out(customer)


def list_payments(db: Session, company_id: str, status_filter: str | None = None) -> list[dict[str, Any]]:
    q = (
        db.query(Payment, Customer)
        .join(Customer, Payment.customer_id == Customer.customer_id)
        .filter(Payment.company_id == company_id, Customer.company_id == company_id)
    )
    normalized = (status_filter or "all").strip().lower()
    if normalized != "all":
        if normalized not in {"pending", "paid", "overdue"}:
            raise HTTPException(status_code=400, detail="Invalid status filter.")
        if normalized == "paid":
            q = q.filter(Payment.status == "paid")
        else:
            late = Payment.due_date < date.today()
            q = q.filter(Payment.status != "paid", late if normalized == "overdue" else ~late)
    rows = q.order_by(Payment.due_date.asc(), Payment.payment_id.asc()).all()
    return [_payment_out(p, c) for p, c in rows]


def _next_payment_id(db: Session, company_id: str) -> str:
    count = db.query(func.count(Payment.payment_id)).filter(Payment.company_id == company_id).scalar() or 0
    for n in range(count + 1, count + 10000):
        cand = f"P{n:04d}-{company_id[-4:]}"
        if db.get(Payment, cand) is None:
            return cand
    raise HTTPException(status_code=500, detail="Unable to generate payment id.")


def _next_invoice_number(db: Session, company_id: str) -> str:
    count = db.query(func.count(Payment.payment_id)).filter(Payment.company_id == company_id).scalar() or 0
    for n in range(count + 1, count + 10000):
        cand = f"INV-{company_id[-4:]}-{n:04d}"
        exists = (
            db.query(Payment.payment_id)
            .filter(Payment.company_id == company_id, Payment.invoice_number == cand)
            .first()
        )
        if not exists:
            return cand
    raise HTTPException(status_code=500, detail="Unable to generate invoice number.")


def _company_currency(db: Session, company_id: str) -> str:
    company = db.get(Company, company_id)
    return (company.currency if company else None) or "PKR"


def create_payment(db: Session, company_id: str, actor: User, payload: dict[str, Any]) -> dict[str, Any]:
    customer = db.get(Customer, payload["customer_id"].strip())
    if customer is None or customer.company_id != company_id:
        raise HTTPException(status_code=404, detail="Customer not found.")
    payment_id = _next_payment_id(db, company_id)
    invoice_number = (payload.get("invoice_number") or "").strip() or _next_invoice_number(db, company_id)
    # Two companies may both have an INV-001; one company may not.
    taken = db.query(Payment.payment_id).filter(
        Payment.company_id == company_id, Payment.invoice_number == invoice_number
    )
    if taken.first():
        raise HTTPException(status_code=409, detail="Invoice number already exists.")
    try:
        due = date.fromisoformat(payload["due_date"])
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid due_date. Use YYYY-MM-DD.") from exc
    payment = Payment(
        payment_id=payment_id,
        company_id=company_id,
        customer_id=customer.customer_id,
        invoice_number=invoice_number,
        amount=float(payload["amount"]),
        currency=((payload.get("currency") or "").strip() or _company_currency(db, company_id)).upper(),
        due_date=due,
        status=payload.get("status") or "pending",
    )
    db.add(payment)
    write_audit(db, company_id=company_id, actor_user_id=actor.id, action="payment.created", target=payment.payment_id, metadata={"invoice_number": invoice_number})
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Payment could not be created.") from exc
    db.refresh(payment)
    return _payment_out(payment, customer)


def patch_payment_status(db: Session, company_id: str, actor: User, payment_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    payment = db.get(Payment, payment_id)
    if payment is None or payment.company_id != company_id:
        raise HTTPException(status_code=404, detail="Payment not found.")
    new_status = payload["status"]
    payment.status = new_status
    if new_status == "paid":
        paid_date = payload.get("paid_date")
        payment.paid_date = date.fromisoformat(paid_date) if paid_date else date.today()
    else:
        payment.paid_date = None
    db.add(payment)
    write_audit(db, company_id=company_id, actor_user_id=actor.id, action="payment.status_changed", target=payment_id, metadata={"status": new_status})
    db.commit()
    customer = db.get(Customer, payment.customer_id)
    db.refresh(payment)
    return _payment_out(payment, customer)


def list_reminders(db: Session, company_id: str, status_filter: str = "all", limit: int = 50, include_message: bool = True) -> list[dict[str, Any]]:
    q = (
        db.query(Reminder, Payment, Customer)
        .join(Payment, Reminder.payment_id == Payment.payment_id)
        .join(Customer, Reminder.customer_id == Customer.customer_id)
        .filter(Reminder.company_id == company_id, Payment.company_id == company_id, Customer.company_id == company_id)
        .filter(_still_needed())
    )
    normalized = (status_filter or "all").strip().lower()
    if normalized != "all":
        q = q.filter(Reminder.status == normalized)
    rows = q.order_by(Reminder.reminder_id.desc()).limit(max(1, min(limit, 200))).all()
    company = db.get(Company, company_id)
    lender = company.name if company else None
    return [_reminder_out(r, p, c, lender, include_message) for r, p, c in rows]


def get_workspace_summary(db: Session, company_id: str) -> dict[str, Any]:
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    total_principal = (
        db.query(func.coalesce(func.sum(Payment.amount), 0.0))
        .filter(Payment.company_id == company_id)
        .scalar()
    ) or 0.0
    total_expected_return = total_principal  # no separate return field in current schema
    total_recovered = (
        db.query(func.coalesce(func.sum(Payment.amount), 0.0))
        .filter(Payment.company_id == company_id, Payment.status == "paid")
        .scalar()
    ) or 0.0
    overdue_exposure = (
        db.query(func.coalesce(func.sum(Payment.amount), 0.0))
        .filter(Payment.company_id == company_id, Payment.status != "paid", Payment.due_date < date.today())
        .scalar()
    ) or 0.0
    borrowers_count = db.query(func.count(Customer.customer_id)).filter(Customer.company_id == company_id).scalar() or 0
    loans_count = db.query(func.count(Payment.payment_id)).filter(Payment.company_id == company_id).scalar() or 0
    unsent = (
        db.query(func.count(Reminder.reminder_id))
        .join(Payment, Reminder.payment_id == Payment.payment_id)
        .filter(Reminder.company_id == company_id, _still_needed())
    )
    pending_approval_count = unsent.filter(Reminder.status == "pending").scalar() or 0
    approved_ready_count = unsent.filter(Reminder.status == "approved").scalar() or 0
    return {
        "total_principal": float(total_principal),
        "total_expected_return": float(total_expected_return),
        "total_recovered": float(total_recovered),
        "overdue_exposure": float(overdue_exposure),
        "borrowers_count": int(borrowers_count),
        "loans_count": int(loans_count),
        "pending_approval_count": int(pending_approval_count),
        "approved_ready_count": int(approved_ready_count),
        "onboarding_complete": bool(company.onboarding_complete),
    }


def get_integration_status(db: Session, company_id: str) -> list[dict[str, Any]]:
    ensure_default_integrations(db, company_id)
    rows = db.query(CompanyIntegration).filter(CompanyIntegration.company_id == company_id).all()
    by_key = {r.key: r for r in rows}
    google_client_id = get_google_oauth_client_id()
    try:
        wa_provider = get_whatsapp_provider()
    except Exception:
        wa_provider = "meta"
    wa = get_whatsapp_settings(require_configured=False)
    green = get_green_api_settings(require_configured=False)
    try:
        llm = get_llm_settings(require_configured=False)
        gemini_ready = llm.is_configured and (llm.provider == "google" or "gemini" in (llm.model or "").lower())
    except Exception:
        gemini_ready = False

    def state_for(key: str) -> tuple[str, str]:
        row = by_key.get(key)
        enabled = bool(row.enabled) if row else False
        if key == "google_oauth":
            if google_client_id:
                return "connected", "GOOGLE_CLIENT_ID is configured."
            return "not_configured", "Set GOOGLE_CLIENT_ID to enable Google sign-in."
        if key == "google_sheets":
            # No real sheets env in this codebase; report honestly.
            return ("needs_attention" if enabled else "not_configured"), "Google Sheets sync is not configured by server env in this build."
        if key == "google_gemini":
            if gemini_ready:
                return "connected", "Gemini/Google LLM provider is configured."
            return "not_configured", "Configure a Google Gemini LLM provider to enable."
        if key == "gmail":
            return ("needs_attention" if enabled else "not_configured"), "Gmail fallback is not configured by server env in this build."
        if key == "whatsapp":
            is_green = wa_provider == "green_api"
            configured = green.is_configured if is_green else wa.is_configured
            if configured:
                return "connected", f"WhatsApp provider '{wa_provider}' is configured."
            return "not_configured", f"WhatsApp provider '{wa_provider}' is missing required env config."
        return "not_configured", "Not configured."

    items: list[dict[str, Any]] = []
    labels = {
        "google_oauth": "Google OAuth",
        "google_sheets": "Google Sheets",
        "google_gemini": "Google Gemini",
        "gmail": "Gmail",
        "whatsapp": "WhatsApp",
    }
    for key in ["google_oauth", "google_sheets", "google_gemini", "gmail", "whatsapp"]:
        state, detail = state_for(key)
        items.append({"key": key, "label": labels[key], "state": state, "detail": detail, "can_configure": True})
    db.commit()  # persist any default rows created
    return items


def patch_integration(db: Session, company_id: str, actor: User, key: str, payload: dict[str, Any]) -> dict[str, Any]:
    allowed = {"google_oauth", "google_sheets", "google_gemini", "gmail", "whatsapp"}
    if key not in allowed:
        raise HTTPException(status_code=404, detail="Integration not found.")
    ensure_default_integrations(db, company_id)
    row = (
        db.query(CompanyIntegration)
        .filter(CompanyIntegration.company_id == company_id, CompanyIntegration.key == key)
        .first()
    )
    assert row is not None
    changed = {}
    for field in ("enabled", "sender_label", "spreadsheet_name"):
        if field in payload and payload[field] is not None:
            setattr(row, field, payload[field])
            changed[field] = payload[field]
    row.updated_at = _now().replace(tzinfo=None)
    db.add(row)
    if changed:
        write_audit(db, company_id=company_id, actor_user_id=actor.id, action="integration.updated", target=key, metadata=changed)
    db.commit()
    # return fresh status item
    for item in get_integration_status(db, company_id):
        if item["key"] == key:
            item["can_configure"] = True
            return item
    raise HTTPException(status_code=404, detail="Integration not found.")
