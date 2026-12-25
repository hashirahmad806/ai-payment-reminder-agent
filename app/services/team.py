"""Who is in a company: waiting invitations, and taking access away again."""
from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.models import CompanyMembership, Invitation, User
from app.identity.service import _hash_token, _now_naive, normalize_email, write_audit


def _public_id(invitation: Invitation) -> str:
    """Names an invitation without giving away the token that accepts it."""
    return _hash_token(invitation.token)[:24]


def list_invitations(db: Session, company_id: str) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Invitation)
        .where(Invitation.company_id == company_id, Invitation.accepted_at.is_(None))
        .order_by(Invitation.created_at.desc())
    )
    now = _now_naive()
    return [
        {
            "id": _public_id(row),
            "email": row.email,
            "role": row.role,
            "created_at": row.created_at.isoformat(),
            "expires_at": row.expires_at.isoformat(),
            "expired": row.expires_at < now,
        }
        for row in rows
    ]


def cancel_invitation(db: Session, company_id: str, actor: User, actor_role: str, invitation_id: str) -> None:
    rows = db.scalars(select(Invitation).where(Invitation.company_id == company_id, Invitation.accepted_at.is_(None)))
    invitation = next((row for row in rows if _public_id(row) == invitation_id), None)
    if invitation is None:
        raise HTTPException(status_code=404, detail="Invitation not found.")
    if actor_role != "owner" and invitation.role in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only an owner can cancel this invitation.")
    write_audit(db, company_id=company_id, actor_user_id=actor.id, action="invitation.cancelled", target=invitation.email)
    db.delete(invitation)
    db.commit()


def remove_member(db: Session, company_id: str, actor: User, actor_role: str, user_id: str) -> None:
    memberships = list(
        db.scalars(select(CompanyMembership).where(CompanyMembership.company_id == company_id).order_by(CompanyMembership.id))
    )
    target = next((row for row in memberships if row.user_id == user_id), None)
    if target is None:
        raise HTTPException(status_code=404, detail="That person is not in this company.")
    if target.user_id == actor.id:
        raise HTTPException(status_code=409, detail="You cannot remove yourself.")
    # The creator decides which WhatsApp account and billing the company has.
    if target.id == memberships[0].id:
        raise HTTPException(status_code=409, detail="The person who created this company cannot be removed.")
    if actor_role != "owner" and target.role in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only an owner can remove this person.")
    email = normalize_email(db.get(User, user_id).email)
    for invitation in db.scalars(
        select(Invitation).where(Invitation.company_id == company_id, Invitation.email == email, Invitation.accepted_at.is_(None))
    ):
        db.delete(invitation)
    db.delete(target)
    write_audit(db, company_id=company_id, actor_user_id=actor.id, action="member.removed", target=email)
    db.commit()
