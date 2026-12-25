"""What a client company pays the website owner, and what stops when it does not.

Payments happen outside PayPulse; the owner records them. The state is worked out from the
date each time, so nothing depends on a nightly job. Data is never deleted.
"""
from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.models import Company, CompanyMembership, Customer, User
from app.identity.access import uses_platform_whatsapp
from app.identity.service import write_audit

GRACE_DAYS = 7
BLOCKED = "This workspace is paused because the subscription is not paid. You can still read everything."


def subscription_of(company: Company, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    until = company.paid_until
    if company.paused_at is not None:
        state = "paused"
    elif until is None:
        state = "no_end_date"
    elif today <= until:
        state = "active"
    elif today <= until + timedelta(days=GRACE_DAYS):
        state = "past_due"
    else:
        state = "unpaid"
    return {
        "state": state,
        "blocked": state in {"paused", "unpaid"},
        "monthly_fee": company.monthly_fee,
        "paid_until": until.isoformat() if until else None,
        "stops_on": (until + timedelta(days=GRACE_DAYS + 1)).isoformat() if until else None,
    }


def require_paid(company: Company) -> None:
    if subscription_of(company)["blocked"]:
        raise HTTPException(status_code=402, detail=BLOCKED)


def one_month_after(day: date) -> date:
    year, month = (day.year + 1, 1) if day.month == 12 else (day.year, day.month + 1)
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def _client_out(db: Session, company: Company) -> dict[str, Any]:
    people = list(
        db.execute(
            select(CompanyMembership, User)
            .join(User, User.id == CompanyMembership.user_id)
            .where(CompanyMembership.company_id == company.id)
            .order_by(CompanyMembership.id)
        )
    )
    return {
        "id": company.id,
        "name": company.name,
        "owner_email": people[0][1].email if people else None,
        "people": len(people),
        "borrowers": db.query(Customer).filter(Customer.company_id == company.id).count(),
        "joined_at": company.created_at.isoformat(),
        **subscription_of(company),
    }


def _client(db: Session, company_id: str) -> Company:
    company = db.get(Company, company_id)
    # The owner's own companies are never billed, so they can never be locked out.
    if company is None or uses_platform_whatsapp(db, company_id):
        raise HTTPException(status_code=404, detail="Client company not found.")
    return company


def list_clients(db: Session) -> list[dict[str, Any]]:
    companies = db.scalars(select(Company).order_by(Company.created_at.desc()))
    return [_client_out(db, company) for company in companies if not uses_platform_whatsapp(db, company.id)]


def update_client(db: Session, owner: User, company_id: str, changes: dict[str, Any]) -> dict[str, Any]:
    company = _client(db, company_id)
    if "monthly_fee" in changes:
        company.monthly_fee = changes["monthly_fee"]
    if "paid_until" in changes:
        company.paid_until = changes["paid_until"]
    if changes.get("paused") is not None:
        company.paused_at = (company.paused_at or datetime.utcnow()) if changes["paused"] else None
    recorded = {key: str(value) for key, value in changes.items()}
    write_audit(db, company_id=company.id, actor_user_id=owner.id, action="subscription.changed", metadata=recorded)
    db.commit()
    return _client_out(db, company)


def record_payment(db: Session, owner: User, company_id: str) -> dict[str, Any]:
    """One more month from the old paid date, so paying a few days late gives no free days.

    A client who had already been stopped starts again from today.
    """
    company = _client(db, company_id)
    today = date.today()
    until = company.paid_until
    start = until if until and today <= until + timedelta(days=GRACE_DAYS) else today
    company.paid_until = one_month_after(start)
    write_audit(
        db,
        company_id=company.id,
        actor_user_id=owner.id,
        action="subscription.payment_recorded",
        metadata={"amount": company.monthly_fee, "paid_until": company.paid_until.isoformat()},
    )
    db.commit()
    return _client_out(db, company)
