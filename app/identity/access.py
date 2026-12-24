"""Who runs the website, and the activation links that let client companies in."""
from __future__ import annotations

import secrets
from datetime import timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config.settings import get_platform_owner_emails
from app.database.models import ActivationLink, Company, CompanyMembership, User
from app.identity.service import _hash_token, _now_naive, get_user_by_email, new_id, normalize_email

LINK_TTL_DAYS = 14
LINK_INVALID = "This activation link has expired or was already used. Ask the PayPulse owner for a new one."
LINK_REQUIRED = "You need an activation link to create a workspace. Ask the PayPulse owner for one."
NO_WHATSAPP = "This company has no WhatsApp number of its own yet. You can do test runs until one is connected."


def is_platform_owner_email(email: str) -> bool:
    return normalize_email(email) in get_platform_owner_emails()


def is_platform_owner(user: User) -> bool:
    return is_platform_owner_email(user.email)


def uses_platform_whatsapp(db: Session, company_id: str) -> bool:
    """The server's WhatsApp account belongs to the website owner, so only companies they created use it.

    The creator is always the first member; inviting the owner later does not count.
    """
    creator = db.scalar(
        select(User)
        .join(CompanyMembership, CompanyMembership.user_id == User.id)
        .where(CompanyMembership.company_id == company_id)
        .order_by(CompanyMembership.id)
        .limit(1)
    )
    return creator is not None and is_platform_owner(creator)


def _state(link: ActivationLink) -> str:
    if link.used_at is not None:
        return "used"
    if link.cancelled_at is not None:
        return "cancelled"
    return "expired" if link.expires_at <= _now_naive() else "waiting"


def _link_out(link: ActivationLink) -> dict[str, Any]:
    return {
        "id": link.id,
        "email": link.email,
        "company_name": link.company_name,
        "state": _state(link),
        "created_at": link.created_at.isoformat(),
        "expires_at": link.expires_at.isoformat(),
        "used_at": link.used_at.isoformat() if link.used_at else None,
    }


def create_link(db: Session, *, owner: User, email: str, company_name: str | None) -> dict[str, Any]:
    """Create a one-time link. Only its hash is stored, so the code can be shown just this once."""
    now = _now_naive()
    address = normalize_email(email)
    db.execute(
        update(ActivationLink)
        .where(
            ActivationLink.email == address,
            ActivationLink.used_at.is_(None),
            ActivationLink.cancelled_at.is_(None),
        )
        .values(cancelled_at=now)
    )
    code = secrets.token_urlsafe(24)
    link = ActivationLink(
        id=new_id("act"),
        code_hash=_hash_token(code),
        email=address,
        company_name=(company_name or "").strip() or None,
        created_by=owner.id,
        created_at=now,
        expires_at=now + timedelta(days=LINK_TTL_DAYS),
    )
    db.add(link)
    db.commit()
    return {"code": code, "link": _link_out(link)}


def list_links(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(ActivationLink).order_by(ActivationLink.created_at.desc(), ActivationLink.id).limit(200)
    )
    return [_link_out(link) for link in rows]


def cancel_link(db: Session, link_id: str) -> dict[str, Any]:
    link = db.get(ActivationLink, link_id)
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Activation link not found.")
    if link.used_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This link was already used.")
    link.cancelled_at = link.cancelled_at or _now_naive()
    db.commit()
    return _link_out(link)


def _find_waiting(db: Session, code: str) -> ActivationLink:
    link = db.scalar(select(ActivationLink).where(ActivationLink.code_hash == _hash_token(code.strip())))
    if link is None or _state(link) != "waiting":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=LINK_INVALID)
    return link


def describe_link(db: Session, code: str) -> dict[str, Any]:
    """Who a link is for. Only someone holding the code can ask."""
    link = _find_waiting(db, code)
    return {
        "email": link.email,
        "company_name": link.company_name,
        "has_account": get_user_by_email(db, link.email) is not None,
    }


def check_link(db: Session, code: str | None, email: str) -> ActivationLink:
    if not (code or "").strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=LINK_REQUIRED)
    link = _find_waiting(db, code or "")
    if link.email != normalize_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This activation link was made for a different email address.",
        )
    return link


def use_link(db: Session, link: ActivationLink, company: Company) -> None:
    """Spend the link in the caller's transaction. Two people pressing the button cannot both win."""
    spent = db.execute(
        update(ActivationLink)
        .where(
            ActivationLink.id == link.id,
            ActivationLink.used_at.is_(None),
            ActivationLink.cancelled_at.is_(None),
        )
        .values(used_at=_now_naive(), company_id=company.id)
    )
    if spent.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=LINK_INVALID)
