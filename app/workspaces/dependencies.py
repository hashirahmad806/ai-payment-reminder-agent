"""Workspace dependencies (auth + membership + roles)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Company, CompanyMembership, User
from app.identity.service import get_session_user
from app.services.billing import require_paid

ROLE_RANK = {"viewer": 1, "operator": 2, "admin": 3, "owner": 4}


def get_db(request: Request):
    """Yield a session from the factory the running app was built with."""
    factory = getattr(request.app.state, "session_factory", SessionLocal)
    db = factory()
    try:
        yield db
    finally:
        db.close()


def get_bearer_token(authorization: str | None = Header(default=None)) -> str:
    """Extract bearer token."""
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing Authorization bearer token.")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Authorization header.")
    return parts[1].strip()


def get_current_user(
    token: Annotated[str, Depends(get_bearer_token)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Resolve current user from bearer token."""
    user = get_session_user(db, token)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session token.")
    return user


@dataclass
class WorkspaceContext:
    """Resolved workspace access context."""

    company: Company
    membership: CompanyMembership
    user: User

    @property
    def role(self) -> str:
        return self.membership.role


def get_workspace_context(
    company_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> WorkspaceContext:
    """Resolve company membership; 404 on missing/non-member to avoid leaks."""
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found.")
    membership = (
        db.query(CompanyMembership)
        .filter(CompanyMembership.company_id == company_id, CompanyMembership.user_id == user.id)
        .first()
    )
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found.")
    return WorkspaceContext(company=company, membership=membership, user=user)


def require_role(ctx: WorkspaceContext, min_role: str) -> None:
    """Enforce minimum role."""
    if ROLE_RANK.get(ctx.role, 0) < ROLE_RANK.get(min_role, 99):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions.")


def require_read(ctx: WorkspaceContext) -> WorkspaceContext:
    require_role(ctx, "viewer")
    return ctx


def require_write(ctx: WorkspaceContext) -> WorkspaceContext:
    require_role(ctx, "operator")
    require_paid(ctx.company)
    return ctx


def require_admin(ctx: WorkspaceContext) -> WorkspaceContext:
    require_role(ctx, "admin")
    return ctx
