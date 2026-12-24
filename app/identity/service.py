"""Identity/auth service (password + Google + sessions)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.models import (
    AuthSession,
    AuditEvent,
    Company,
    CompanyIntegration,
    CompanyMembership,
    Invitation,
    User,
)

TOKEN_TTL_DAYS = 14
PBKDF2_ITERATIONS = 200_000


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _now_naive() -> datetime:
    # Keep naive UTC for SQLite DateTime columns to avoid naive/aware comparison bugs.
    return datetime.utcnow()


def normalize_email(email: str) -> str:
    """Normalize email for storage/lookup."""
    return (email or "").strip().lower()


def hash_password(password: str) -> str:
    """Hash password with PBKDF2-HMAC-SHA256."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return "pbkdf2_sha256${}${}${}".format(
        PBKDF2_ITERATIONS,
        base64.b64encode(salt).decode("ascii"),
        base64.b64encode(digest).decode("ascii"),
    )


def verify_password(password: str, encoded: str | None) -> bool:
    """Verify password against stored hash."""
    if not encoded:
        return False
    try:
        scheme, iterations_s, salt_b64, digest_b64 = encoded.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iterations_s)
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(digest_b64.encode("ascii"))
    except Exception:
        return False
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(actual, expected)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(db: Session, user_id: str, ttl_days: int = TOKEN_TTL_DAYS) -> str:
    """Create bearer session and return raw token."""
    token = secrets.token_urlsafe(32)
    db.add(
        AuthSession(
            token_hash=_hash_token(token),
            user_id=user_id,
            expires_at=_now_naive() + timedelta(days=ttl_days),
            created_at=_now_naive(),
        )
    )
    db.flush()
    return token


def get_session_user(db: Session, token: str) -> User | None:
    """Resolve bearer token to active user."""
    if not token:
        return None
    token_hash = _hash_token(token)
    session = db.get(AuthSession, token_hash)
    if session is None or session.revoked_at is not None:
        return None
    if session.expires_at < _now_naive():
        return None
    return db.get(User, session.user_id)


def revoke_session(db: Session, token: str) -> bool:
    """Revoke a session token."""
    session = db.get(AuthSession, _hash_token(token))
    if session is None or session.revoked_at is not None:
        return False
    session.revoked_at = _now_naive()
    db.add(session)
    db.flush()
    return True


def slugify(name: str) -> str:
    """Create URL-ish slug."""
    base = "".join(ch.lower() if ch.isalnum() else "-" for ch in (name or "").strip())
    parts = [p for p in base.split("-") if p]
    slug = "-".join(parts)[:48] or "workspace"
    return slug


def unique_slug(db: Session, name: str) -> str:
    """Generate unique company slug."""
    base = slugify(name)
    candidate = base
    n = 2
    while db.scalar(select(Company.id).where(Company.slug == candidate)) is not None:
        suffix = f"-{n}"
        candidate = f"{base[: max(1, 48-len(suffix))]}{suffix}"
        n += 1
    return candidate


def new_id(prefix: str) -> str:
    """Generate a compact id."""
    return f"{prefix}_{secrets.token_hex(8)}"


def user_to_dict(user: User) -> dict[str, Any]:
    from app.identity.access import is_platform_owner

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "is_platform_owner": is_platform_owner(user),
    }


def company_to_summary(company: Company, role: str) -> dict[str, Any]:
    settings = company.settings or {}
    return {
        "id": company.id,
        "name": company.name,
        "slug": company.slug,
        "lending_type": company.lending_type,
        "currency": company.currency,
        "role": role,
        "onboarding_complete": bool(company.onboarding_complete),
        "ai_provider": settings.get("ai_provider"),
        "whatsapp_provider": settings.get("whatsapp_provider"),
    }


def company_to_detail(company: Company, role: str) -> dict[str, Any]:
    data = company_to_summary(company, role)
    data.update(
        {
            "settings": company.settings or {},
            "created_at": company.created_at.isoformat() if company.created_at else None,
        }
    )
    return data


def list_workspaces_for_user(db: Session, user_id: str) -> list[dict[str, Any]]:
    """List workspaces for user."""
    rows = (
        db.execute(
            select(Company, CompanyMembership.role)
            .join(CompanyMembership, CompanyMembership.company_id == Company.id)
            .where(CompanyMembership.user_id == user_id)
            .order_by(Company.created_at.asc())
        )
        .all()
    )
    return [company_to_summary(company, role) for company, role in rows]


def ensure_default_integrations(db: Session, company_id: str) -> None:
    """Create default integration rows for a company."""
    defaults = [
        ("google_oauth", False),
        ("google_sheets", False),
        ("google_gemini", False),
        ("gmail", False),
        ("whatsapp", False),
    ]
    existing = {
        key for (key,) in db.execute(select(CompanyIntegration.key).where(CompanyIntegration.company_id == company_id)).all()
    }
    for key, enabled in defaults:
        if key not in existing:
            db.add(CompanyIntegration(company_id=company_id, key=key, enabled=enabled, updated_at=_now_naive()))
    db.flush()


def create_company_with_owner(
    db: Session,
    *,
    owner: User,
    company_name: str,
    lending_type: str | None = None,
    currency: str | None = None,
    whatsapp_provider: str | None = None,
    ai_provider: str | None = None,
) -> Company:
    """Create company, owner membership, and default integrations."""
    company = Company(
        id=new_id("cmp"),
        name=company_name.strip(),
        slug=unique_slug(db, company_name),
        lending_type=(lending_type or "").strip() or None,
        currency=((currency or "PKR").strip() or "PKR").upper(),
        onboarding_complete=False,
        settings={
            "whatsapp_provider": (whatsapp_provider or "").strip() or None,
            "ai_provider": (ai_provider or "").strip() or None,
        },
        created_at=_now_naive(),
    )
    db.add(company)
    db.flush()
    db.add(
        CompanyMembership(
            company_id=company.id,
            user_id=owner.id,
            role="owner",
            joined_at=_now_naive(),
        )
    )
    ensure_default_integrations(db, company.id)
    db.flush()
    return company


def create_user(
    db: Session,
    *,
    email: str,
    full_name: str,
    password: str | None = None,
    google_sub: str | None = None,
) -> User:
    """Create a user (unique email)."""
    normalized = normalize_email(email)
    user = User(
        id=new_id("usr"),
        email=normalized,
        full_name=(full_name or normalized.split("@")[0]).strip(),
        password_hash=hash_password(password) if password else None,
        google_sub=google_sub,
        created_at=_now_naive(),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.") from exc
    return user


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


def get_user_by_google_sub(db: Session, google_sub: str) -> User | None:
    return db.scalar(select(User).where(User.google_sub == google_sub))


# Checked when the email is unknown, so the answer takes as long as for a real account.
_NO_ACCOUNT_HASH = hash_password(secrets.token_urlsafe(16))


def authenticate_password(db: Session, *, email: str, password: str) -> User:
    """Authenticate email/password."""
    user = get_user_by_email(db, email)
    stored = (user.password_hash if user else None) or _NO_ACCOUNT_HASH
    if not verify_password(password, stored) or user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    return user


def register_user(
    db: Session,
    *,
    email: str,
    password: str,
    full_name: str,
    company_name: str | None = None,
    activation_code: str | None = None,
    invite_token: str | None = None,
    has_server_key: bool = False,
    lending_type: str | None = None,
    currency: str | None = None,
    whatsapp_provider: str | None = None,
    ai_provider: str | None = None,
) -> tuple[str, User, list[dict[str, Any]]]:
    """Register the website owner, a client holding an activation link, or an invited teammate."""
    from app.identity.access import check_link, is_platform_owner_email, use_link

    link = None
    joining = False
    if is_platform_owner_email(email):
        # Emails are not verified at sign-up, so an invitation or link is not proof enough here.
        if not has_server_key:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="The server key is needed to sign up with this email.")
    elif invite_token and not activation_code:
        _find_invitation(db, invite_token, email)
        joining = True
    elif has_server_key and not activation_code:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This email is not the website owner's. Use the one set as PLATFORM_OWNER_EMAIL on the server.",
        )
    else:
        link = check_link(db, activation_code, email)
    if get_user_by_email(db, email) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email already has an account. Sign in instead.")
    if not joining and not (company_name or "").strip():
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Company name is required.")

    user = create_user(db, email=email, full_name=full_name, password=password)
    if joining:
        _accept_invitation_for_user(db, user=user, invite_token=invite_token or "")
        token = create_session(db, user.id)
        db.commit()
        return token, user, list_workspaces_for_user(db, user.id)

    company = create_company_with_owner(
        db,
        owner=user,
        company_name=company_name or "",
        lending_type=lending_type,
        currency=currency,
        whatsapp_provider=whatsapp_provider,
        ai_provider=ai_provider,
    )
    if link is not None:
        use_link(db, link, company)
    token = create_session(db, user.id)
    write_audit(db, company_id=company.id, actor_user_id=user.id, action="workspace.created", target=company.id, metadata={"name": company.name})
    db.commit()
    db.refresh(user)
    return token, user, list_workspaces_for_user(db, user.id)


def login_user(db: Session, *, email: str, password: str) -> tuple[str, User, list[dict[str, Any]]]:
    user = authenticate_password(db, email=email, password=password)
    token = create_session(db, user.id)
    db.commit()
    return token, user, list_workspaces_for_user(db, user.id)


def get_google_client_id() -> str:
    from app.config.settings import get_google_oauth_client_id

    return get_google_oauth_client_id()


def verify_google_id_token(id_token: str) -> dict[str, Any]:
    """Verify Google id_token via tokeninfo endpoint."""
    client_id = get_google_client_id()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured (missing GOOGLE_CLIENT_ID).",
        )
    try:
        resp = httpx.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
            timeout=10.0,
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Google token verification failed: {exc}") from exc
    if resp.status_code != 200:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Google ID token.")
    data = resp.json()
    aud = data.get("aud")
    if aud != client_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google token audience mismatch.")
    email = normalize_email(str(data.get("email") or ""))
    email_verified = str(data.get("email_verified") or "").lower() in {"true", "1"}
    if not email or not email_verified:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google account email is not verified.")
    return data


def _find_invitation(db: Session, invite_token: str, email: str) -> Invitation:
    invitation = db.get(Invitation, invite_token)
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")
    if invitation.accepted_at is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation already accepted.")
    if invitation.expires_at < _now_naive():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation expired.")
    if normalize_email(invitation.email) != normalize_email(email):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This invitation was made for a different email address.")
    return invitation


def _accept_invitation_for_user(db: Session, *, user: User, invite_token: str) -> Company:
    invitation = _find_invitation(db, invite_token, user.email)
    existing = db.scalar(
        select(CompanyMembership).where(
            CompanyMembership.company_id == invitation.company_id,
            CompanyMembership.user_id == user.id,
        )
    )
    if existing is None:
        db.add(CompanyMembership(company_id=invitation.company_id, user_id=user.id, role=invitation.role, joined_at=_now_naive()))
    invitation.accepted_at = _now_naive()
    db.add(invitation)
    company = db.get(Company, invitation.company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found.")
    write_audit(db, company_id=company.id, actor_user_id=user.id, action="invitation.accepted", target=user.email, metadata={"role": invitation.role})
    return company


def login_or_register_google(db: Session, *, id_token: str, invite_token: str | None = None) -> tuple[str, User, list[dict[str, Any]]]:
    """Google auth: sign in, or create an account for an invited teammate or the website owner."""
    from app.identity.access import LINK_REQUIRED, is_platform_owner_email

    claims = verify_google_id_token(id_token)
    email = normalize_email(str(claims.get("email")))
    sub = str(claims.get("sub") or "").strip() or None
    full_name = str(claims.get("name") or email.split("@")[0]).strip()
    user = get_user_by_google_sub(db, sub) if sub else None
    if user is None:
        user = get_user_by_email(db, email)
        if user is not None and sub and not user.google_sub:
            user.google_sub = sub
            db.add(user)
            db.flush()
    created = False
    if user is None:
        if not invite_token and not is_platform_owner_email(email):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=LINK_REQUIRED)
        user = create_user(db, email=email, full_name=full_name, google_sub=sub)
        created = True

    if invite_token:
        _accept_invitation_for_user(db, user=user, invite_token=invite_token)
    elif created:
        # Only the website owner reaches this without an invitation.
        company = create_company_with_owner(db, owner=user, company_name=f"{full_name}'s Workspace")
        write_audit(db, company_id=company.id, actor_user_id=user.id, action="workspace.created", target=company.id, metadata={"source": "google"})
    else:
        # Existing user: ensure they have at least access; no-op.
        pass

    token = create_session(db, user.id)
    db.commit()
    db.refresh(user)
    return token, user, list_workspaces_for_user(db, user.id)


def accept_invitation(db: Session, *, user: User, invite_token: str) -> dict[str, Any]:
    """Accept invitation for current user."""
    company = _accept_invitation_for_user(db, user=user, invite_token=invite_token)
    # determine role
    membership = db.scalar(select(CompanyMembership).where(CompanyMembership.company_id == company.id, CompanyMembership.user_id == user.id))
    db.commit()
    role = membership.role if membership else "viewer"
    return company_to_summary(company, role)


def write_audit(
    db: Session,
    *,
    company_id: str,
    actor_user_id: str | None,
    action: str,
    target: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Write audit event (caller controls commit)."""
    db.add(
        AuditEvent(
            company_id=company_id,
            actor_user_id=actor_user_id,
            action=action,
            target=target,
            metadata_json=metadata or {},
            created_at=_now_naive(),
        )
    )
    db.flush()


def create_invitation(
    db: Session,
    *,
    company_id: str,
    actor: User,
    email: str,
    role: str,
) -> dict[str, Any]:
    """Create invitation token."""
    allowed_roles = {"owner", "admin", "operator", "viewer"}
    if role not in allowed_roles:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid role.")
    token = secrets.token_urlsafe(24)
    expires_at = _now_naive() + timedelta(days=7)
    inv = Invitation(
        token=token,
        company_id=company_id,
        email=normalize_email(email),
        role=role,
        expires_at=expires_at,
        created_at=_now_naive(),
    )
    db.add(inv)
    write_audit(db, company_id=company_id, actor_user_id=actor.id, action="invitation.created", target=normalize_email(email), metadata={"role": role})
    db.commit()
    return {"invite_token": token, "email": inv.email, "role": role, "expires_at": inv.expires_at.isoformat()}
