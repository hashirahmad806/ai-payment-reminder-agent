"""Pydantic schemas for identity/auth/workspace APIs."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


Role = Literal["owner", "admin", "operator", "viewer"]


class UserOut(BaseModel):
    """Public user shape."""

    id: str
    email: str
    full_name: str


class WorkspaceSummary(BaseModel):
    """Compact workspace shape returned by auth and workspace list endpoints."""

    id: str
    name: str
    slug: str
    lending_type: str | None = None
    currency: str | None = None
    role: Role
    onboarding_complete: bool = False
    ai_provider: str | None = None
    whatsapp_provider: str | None = None


class WorkspaceDetail(WorkspaceSummary):
    """Detailed workspace shape."""

    settings: dict[str, Any] = Field(default_factory=dict)
    created_at: str | None = None


class AuthResponse(BaseModel):
    """Auth response with token and workspace context."""

    token: str
    user: UserOut
    workspaces: list[WorkspaceSummary]


class RegisterRequest(BaseModel):
    """Register a new owner + company."""

    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1)
    company_name: str = Field(min_length=1)
    lending_type: str | None = None
    currency: str | None = None
    whatsapp_provider: str | None = None
    ai_provider: str | None = None


class LoginRequest(BaseModel):
    """Password login request."""

    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    """Google ID token login request."""

    id_token: str = Field(min_length=1)
    invite_token: str | None = None


class AcceptInvitationRequest(BaseModel):
    """Accept invitation by token."""

    invite_token: str = Field(min_length=1)


class WorkspaceCreateRequest(BaseModel):
    """Create a workspace."""

    name: str = Field(min_length=1)
    lending_type: str | None = None
    currency: str | None = None


class WorkspacePatchRequest(BaseModel):
    """Patch workspace fields."""

    name: str | None = None
    lending_type: str | None = None
    currency: str | None = None
    onboarding_complete: bool | None = None
    settings: dict[str, Any] | None = None


class InvitationCreateRequest(BaseModel):
    """Create invitation."""

    email: EmailStr
    role: Role


class CustomerCreateRequest(BaseModel):
    """Create tenant customer."""

    customer_id: str | None = None
    full_name: str = Field(min_length=1)
    phone: str = Field(min_length=1)
    email: EmailStr | None = None


class PaymentCreateRequest(BaseModel):
    """Create tenant payment."""

    customer_id: str = Field(min_length=1)
    invoice_number: str | None = None
    amount: float = Field(gt=0)
    currency: str | None = "PKR"
    due_date: str
    status: Literal["pending", "paid", "overdue"] = "pending"


class PaymentStatusPatchRequest(BaseModel):
    """Patch tenant payment status."""

    status: Literal["paid", "pending", "overdue"]
    paid_date: str | None = None


class IntegrationPatchRequest(BaseModel):
    """Patch non-secret integration config."""

    enabled: bool | None = None
    sender_label: str | None = None
    spreadsheet_name: str | None = None
