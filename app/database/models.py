from datetime import datetime, date
from sqlalchemy import (
    String,
    Integer,
    Float,
    Date,
    DateTime,
    ForeignKey,
    CheckConstraint,
    UniqueConstraint
)

from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

class Base(DeclarativeBase) :
 pass

class Customer(Base):
    __tablename__ = "customers"
    customer_id: Mapped[str] = mapped_column(
        String(20), primary_key=True
    )

  
    full_name: Mapped[str] = mapped_column(
        String(100), nullable=False
    )

    phone: Mapped[str] = mapped_column(
        String(20), nullable=False
    )

    email: Mapped[str | None] = mapped_column(
        String(150), nullable=True
    )

    payments: Mapped[list["Payment"]] = relationship(
        back_populates="customer"
    )

    reminders: Mapped[list["Reminder"]] = relationship(
        back_populates="customer"
    )




# PAYMENT TABLE
class Payment(Base):

    __tablename__ = "payments"

    payment_id: Mapped[str] = mapped_column(
        String(20), primary_key=True
    )

    customer_id: Mapped[str] = mapped_column(
        ForeignKey("customers.customer_id"),
        nullable=False
    )

    invoice_number: Mapped[str] = mapped_column(
        String(50), nullable=False, unique=True
    )

    amount: Mapped[float] = mapped_column(
        Float, nullable=False
    )

    currency: Mapped[str] = mapped_column(
        String(10), nullable=False
    )

    due_date: Mapped[date] = mapped_column(
        Date, nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(20), nullable=False
    )

    paid_date: Mapped[date | None] = mapped_column(
        Date, nullable=True
    )

    customer: Mapped["Customer"] = relationship(
        back_populates="payments"
    )

    reminders: Mapped[list["Reminder"]] = relationship(
        back_populates="payment"
    )

    __table_args__ = (
        CheckConstraint(
            "amount > 0",
            name="check_positive_amount"
        ),
        CheckConstraint(
            "status IN ('pending', 'paid', 'overdue')",
            name="check_payment_status"
        ),
    )


# REMINDER TABLE
class Reminder(Base):

    __tablename__ = "reminders"

    reminder_id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    customer_id: Mapped[str] = mapped_column(
        ForeignKey("customers.customer_id"),
        nullable=False
    )

    payment_id: Mapped[str] = mapped_column(
        ForeignKey("payments.payment_id"),
        nullable=False
    )

    reminder_type: Mapped[str] = mapped_column(
        String(30), nullable=False
    )

    sent_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )

    whatsapp_message_id: Mapped[str | None] = mapped_column(
        String(120), nullable=True, index=True
    )

    delivery_status: Mapped[str | None] = mapped_column(
        String(30), nullable=True
    )

    failure_reason: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )

    customer: Mapped["Customer"] = relationship(
        back_populates="reminders"
    )

    payment: Mapped["Payment"] = relationship(
        back_populates="reminders"
    )

    __table_args__ = (
        UniqueConstraint(
            "payment_id",
            "reminder_type",
            name="unique_payment_reminder_type"
        ),
    )


