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
    password: str = Field(min_length=8, max_length=200)
    full_name: str = Field(min_length=1, max_length=160)
    # Not needed by a teammate joining an existing company.
    company_name: str | None = Field(default=None, max_length=160)
    activation_code: str | None = None
    invite_token: str | None = None
    lending_type: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=10)
    whatsapp_provider: str | None = None
    ai_provider: str | None = None


class LoginRequest(BaseModel):
    """Password login request."""

    email: EmailStr
    password: str = Field(max_length=200)


class ActivationCheckRequest(BaseModel):
    """Read who an activation link is for."""

    code: str = Field(min_length=1, max_length=200)


class ActivationLinkCreateRequest(BaseModel):
    """Let a client create one workspace."""

    email: EmailStr
    company_name: str | None = Field(default=None, max_length=160)


class GoogleAuthRequest(BaseModel):
    """Google ID token login request."""

    id_token: str = Field(min_length=1)
    invite_token: str | None = None


class AcceptInvitationRequest(BaseModel):
    """Accept invitation by token."""

    invite_token: str = Field(min_length=1)


class WorkspaceCreateRequest(BaseModel):
    """Create a workspace."""

    name: str = Field(min_length=1, max_length=160)
    activation_code: str | None = None
    lending_type: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=10)


class WorkspacePatchRequest(BaseModel):
    """Patch workspace fields."""

    name: str | None = Field(default=None, max_length=160)
    lending_type: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=10)
    onboarding_complete: bool | None = None
    settings: dict[str, Any] | None = None


class InvitationCreateRequest(BaseModel):
    """Create invitation."""

    email: EmailStr
    role: Role


class CustomerCreateRequest(BaseModel):
    """Create tenant customer."""

    customer_id: str | None = Field(default=None, max_length=20)
    full_name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=1, max_length=20)
    email: EmailStr | None = None


class PaymentCreateRequest(BaseModel):
    """Create tenant payment."""

    customer_id: str = Field(min_length=1)
    invoice_number: str | None = Field(default=None, max_length=50)
    amount: float = Field(gt=0)
    currency: str | None = Field(default=None, max_length=10)
    due_date: str
    status: Literal["pending", "paid", "overdue"] = "pending"


class ImportRow(BaseModel):
    """One borrower line as a person wrote it. The importer checks every value."""

    full_name: str = Field(default="", max_length=200)
    phone: str = Field(default="", max_length=200)
    email: str = Field(default="", max_length=200)
    amount: str = Field(default="", max_length=200)
    due_date: str = Field(default="", max_length=200)
    invoice_number: str = Field(default="", max_length=200)
    status: str = Field(default="", max_length=200)


class ImportRowsRequest(BaseModel):
    """Rows to check, or to save once a person has reviewed them."""

    rows: list[ImportRow] = Field(min_length=1, max_length=500)
    source: Literal["file", "photo", "form"] = "form"
    reviewer_confirmed: bool = False


class PaymentStatusPatchRequest(BaseModel):
    """Patch tenant payment status."""

    status: Literal["paid", "pending", "overdue"]
    paid_date: str | None = None


class IntegrationPatchRequest(BaseModel):
    """Patch non-secret integration config."""

    enabled: bool | None = None
    sender_label: str | None = None
    spreadsheet_name: str | None = None
