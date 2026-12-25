"""SQLAlchemy ORM models for the payment reminder agent."""
from __future__ import annotations

from datetime import datetime, date

from sqlalchemy import (
    String,
    Integer,
    Float,
    Date,
    DateTime,
    ForeignKey,
    CheckConstraint,
    UniqueConstraint,
    JSON,
    Text,
    Boolean,
    Index,
    text,
)

from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""

    pass


class Company(Base):
    """Tenant workspace/company."""

    __tablename__ = "companies"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(160), nullable=False, unique=True, index=True)
    lending_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    currency: Mapped[str | None] = mapped_column(String(10), nullable=True, default="PKR")
    onboarding_complete: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    settings: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Kept out of settings, which the company's own admins can write.
    monthly_fee: Mapped[float | None] = mapped_column(Float, nullable=True)
    paid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    paused_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    memberships: Mapped[list["CompanyMembership"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    integrations: Mapped[list["CompanyIntegration"]] = relationship(back_populates="company", cascade="all, delete-orphan")


class User(Base):
    """User identity (password or Google)."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    memberships: Mapped[list["CompanyMembership"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    sessions: Mapped[list["AuthSession"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class CompanyMembership(Base):
    """User membership in a company with role."""

    __tablename__ = "company_memberships"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    joined_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    company: Mapped[Company] = relationship(back_populates="memberships")
    user: Mapped[User] = relationship(back_populates="memberships")

    __table_args__ = (
        UniqueConstraint("company_id", "user_id", name="uq_company_membership"),
        CheckConstraint("role IN ('owner','admin','operator','viewer')", name="ck_membership_role"),
    )


class AuthSession(Base):
    """Bearer token session (hash stored)."""

    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    user: Mapped[User] = relationship(back_populates="sessions")


class Invitation(Base):
    """Workspace invitation token."""

    __tablename__ = "invitations"

    token: Mapped[str] = mapped_column(String(128), primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    company: Mapped[Company] = relationship()

    __table_args__ = (
        CheckConstraint("role IN ('owner','admin','operator','viewer')", name="ck_invitation_role"),
    )


class CompanyIntegration(Base):
    """Per-company non-secret integration config/state."""

    __tablename__ = "company_integrations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), nullable=False, index=True)
    key: Mapped[str] = mapped_column(String(50), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sender_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    spreadsheet_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    config_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    company: Mapped[Company] = relationship(back_populates="integrations")

    __table_args__ = (
        UniqueConstraint("company_id", "key", name="uq_company_integration"),
    )


class AuditEvent(Base):
    """Audit trail for sensitive workspace actions."""

    __tablename__ = "audit_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), nullable=False, index=True)
    actor_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    target: Mapped[str | None] = mapped_column(String(160), nullable=True)
    metadata_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, index=True)


class ActivationLink(Base):
    """One-time permission for a client to create a workspace. Only the code's hash is kept."""

    __tablename__ = "activation_links"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    company_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id"), nullable=True)


class Customer(Base):
    """Customer/borrower record."""

    __tablename__ = "customers"

    customer_id: Mapped[str] = mapped_column(String(20), primary_key=True)
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id"), nullable=True, index=True)

    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    email: Mapped[str | None] = mapped_column(String(150), nullable=True)

    payments: Mapped[list["Payment"]] = relationship(back_populates="customer")
    reminders: Mapped[list["Reminder"]] = relationship(back_populates="customer")

    __table_args__ = (
        Index("ix_customers_company_customer", "company_id", "customer_id"),
    )


# PAYMENT TABLE
class Payment(Base):
    """Payment/installment record."""

    __tablename__ = "payments"

    payment_id: Mapped[str] = mapped_column(String(20), primary_key=True)
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id"), nullable=True, index=True)

    customer_id: Mapped[str] = mapped_column(
        ForeignKey("customers.customer_id"),
        nullable=False,
        index=True,
    )

    invoice_number: Mapped[str] = mapped_column(String(50), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    paid_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    customer: Mapped["Customer"] = relationship(back_populates="payments")
    reminders: Mapped[list["Reminder"]] = relationship(back_populates="payment")

    __table_args__ = (
        CheckConstraint("amount > 0", name="check_positive_amount"),
        CheckConstraint("status IN ('pending', 'paid', 'overdue')", name="check_payment_status"),
        Index("ix_payments_company_status", "company_id", "status"),
        Index("ix_payments_company_customer", "company_id", "customer_id"),
        Index("uq_payments_company_invoice", "company_id", "invoice_number", unique=True),
        # Older rows have no company, and a plain unique index treats every NULL as different.
        Index(
            "uq_payments_unassigned_invoice",
            "invoice_number",
            unique=True,
            sqlite_where=text("company_id IS NULL"),
            postgresql_where=text("company_id IS NULL"),
        ),
    )


# REMINDER TABLE
class Reminder(Base):
    """Reminder record tied to a payment."""

    __tablename__ = "reminders"

    reminder_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id"), nullable=True, index=True)

    customer_id: Mapped[str] = mapped_column(
        ForeignKey("customers.customer_id"),
        nullable=False,
        index=True,
    )

    payment_id: Mapped[str] = mapped_column(
        ForeignKey("payments.payment_id"),
        nullable=False,
        index=True,
    )

    reminder_type: Mapped[str] = mapped_column(String(30), nullable=False)
    # Keeps the wording a person approved from changing before or after it is sent.
    approved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")

    whatsapp_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    delivery_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)

    customer: Mapped["Customer"] = relationship(back_populates="reminders")
    payment: Mapped["Payment"] = relationship(back_populates="reminders")

    __table_args__ = (
        UniqueConstraint("payment_id", "reminder_type", name="unique_payment_reminder_type"),
        Index("ix_reminders_company_status", "company_id", "status"),
    )


# LATE-PAYMENT SURVEYS
class BorrowerSurvey(Base):
    """One survey per late payment. Replies inform people; they never change a payment."""

    __tablename__ = "borrower_surveys"

    survey_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), nullable=False, index=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("customers.customer_id"), nullable=False)
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.payment_id"), nullable=False, unique=True)

    # The exact text the reviewer approved and the borrower receives.
    message: Mapped[str] = mapped_column(String(1000), nullable=False)
    template_params: Mapped[list] = mapped_column(JSON, nullable=False)
    # pending, approved, rejected, sending, sent, date_requested, answered, needs_review, opted_out, failed
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    recipient_phone: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    whatsapp_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    followup_message_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    delivery_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)

    answer: Mapped[str | None] = mapped_column(String(20), nullable=True)
    promised_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    handled_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    customer: Mapped["Customer"] = relationship()
    payment: Mapped["Payment"] = relationship()
    replies: Mapped[list["SurveyReply"]] = relationship(order_by="SurveyReply.reply_id")


class SurveyReply(Base):
    """A borrower's reply. The unique provider id makes webhook retries harmless."""

    __tablename__ = "survey_replies"

    reply_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    survey_id: Mapped[int] = mapped_column(ForeignKey("borrower_surveys.survey_id"), nullable=False, index=True)
    provider_message_id: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    text: Mapped[str] = mapped_column(String(500), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class SurveyOptOut(Base):
    """Phones that replied STOP. The sender number is shared, so this covers every company."""

    __tablename__ = "survey_opt_outs"

    phone: Mapped[str] = mapped_column(String(20), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


# SAVED AGENT CONVERSATIONS
class AgentConversation(Base):
    """A chat with the agent. Private to one person inside one company."""

    __tablename__ = "agent_conversations"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (Index("ix_agent_conversations_owner", "company_id", "user_id", "updated_at"),)


class AgentMessage(Base):
    """One question or answer. An answer is 'working' until the agent finishes it."""

    __tablename__ = "agent_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(ForeignKey("agent_conversations.id"), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(12), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="done")
    meta: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class CompanyConnection(Base):
    """A company's own AI key or WhatsApp account. The secret is encrypted before it gets here."""

    __tablename__ = "company_connections"

    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), primary_key=True)
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)  # "ai" or "whatsapp"
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    model: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    secret: Mapped[str] = mapped_column(Text, nullable=False)
    hint: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    updated_by: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
