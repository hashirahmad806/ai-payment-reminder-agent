from collections.abc import Callable
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment, Reminder
from app.services.message_service import generate_reminder_message


def get_reminder_status_summary(
    session_factory: Callable[[], Session] = SessionLocal,
) -> dict[str, int]:
    """Return counts of reminder records grouped by lifecycle status."""
    with session_factory() as session:
        rows = (
            session.query(Reminder.status, func.count(Reminder.reminder_id))
            .group_by(Reminder.status)
            .all()
        )
        return {str(status): int(count) for status, count in rows}


def get_reminder_history(
    status: str | None = None,
    customer_id: str | None = None,
    limit: int = 50,
    include_message: bool = True,
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Retrieve reminder history joined with customer and payment details."""
    normalized_status = status.strip().lower() if status else "all"
    cleaned_customer_id = customer_id.strip() if customer_id else None

    with session_factory() as session:
        query = (
            session.query(Reminder, Payment, Customer)
            .join(Payment, Reminder.payment_id == Payment.payment_id)
            .join(Customer, Reminder.customer_id == Customer.customer_id)
        )
        if normalized_status != "all":
            query = query.filter(Reminder.status == normalized_status)
        if cleaned_customer_id:
            query = query.filter(Reminder.customer_id == cleaned_customer_id)

        rows = (
            query.order_by(Reminder.reminder_id.desc())
            .limit(max(1, limit))
            .all()
        )

        history: list[dict[str, Any]] = []
        for reminder, payment, customer in rows:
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
                "payment_status": payment.status,
                "reminder_type": reminder.reminder_type,
                "status": reminder.status,
                "sent_at": reminder.sent_at.isoformat() if reminder.sent_at else None,
                "whatsapp_message_id": reminder.whatsapp_message_id,
                "delivery_status": reminder.delivery_status,
                "failure_reason": reminder.failure_reason,
            }
            if include_message:
                item["message"] = generate_reminder_message(
                    {
                        "customer_name": customer.full_name,
                        "amount": payment.amount,
                        "invoice_number": payment.invoice_number,
                        "due_date": str(payment.due_date),
                        "reminder_type": reminder.reminder_type,
                    }
                )
            history.append(item)

        return history


def generate_reminder_report(
    session_factory: Callable[[], Session] = SessionLocal,
) -> dict[str, Any]:
    """Generate an overall report across payments and reminder lifecycle statuses."""
    with session_factory() as session:
        payment_rows = (
            session.query(Payment.status, func.count(Payment.payment_id))
            .group_by(Payment.status)
            .all()
        )
        outstanding = (
            session.query(func.sum(Payment.amount))
            .filter(Payment.status.in_(["pending", "overdue"]))
            .scalar()
        )
        delivery_rows = (
            session.query(
                Reminder.delivery_status, func.count(Reminder.reminder_id)
            )
            .filter(Reminder.delivery_status.is_not(None))
            .group_by(Reminder.delivery_status)
            .all()
        )

    reminder_counts = get_reminder_status_summary(session_factory=session_factory)
    payment_counts = {str(status): int(count) for status, count in payment_rows}
    delivery_counts = {str(status): int(count) for status, count in delivery_rows}

    return {
        "total_payments": sum(payment_counts.values()),
        "payments_by_status": payment_counts,
        "total_outstanding_amount": float(outstanding or 0.0),
        "total_reminders": sum(reminder_counts.values()),
        "reminders_by_status": reminder_counts,
        "reminders_by_delivery_status": delivery_counts,
        "pending_approval_count": reminder_counts.get("pending", 0),
        "approved_ready_to_send_count": reminder_counts.get("approved", 0),
    }
