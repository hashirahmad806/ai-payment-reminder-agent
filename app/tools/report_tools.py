from collections.abc import Callable
from typing import Any

from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.payment_repository import PaymentRepository
from app.database.reminder_repository import ReminderRepository
from app.services.message_service import generate_reminder_message


def get_reminder_status_summary(
    session_factory: Callable[[], Session] = SessionLocal,
) -> dict[str, int]:
    """Return counts of reminder records grouped by lifecycle status."""
    with session_factory() as session:
        return ReminderRepository.count_by_status(session)


def get_reminder_history(
    status: str | None = None,
    customer_id: str | None = None,
    limit: int = 50,
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Retrieve reminder history joined with customer and payment details."""
    normalized_status = status.strip().lower() if status else "all"
    cleaned_customer_id = customer_id.strip() if customer_id else None

    with session_factory() as session:
        rows = ReminderRepository.list_history(
            session,
            status=normalized_status,
            customer_id=cleaned_customer_id,
            limit=limit,
        )

        history: list[dict[str, Any]] = []
        for reminder, payment, customer in rows:
            message = generate_reminder_message(
                {
                    "customer_name": customer.full_name,
                    "amount": payment.amount,
                    "invoice_number": payment.invoice_number,
                    "due_date": str(payment.due_date),
                    "reminder_type": reminder.reminder_type,
                }
            )
            history.append(
                {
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
                    "error_message": reminder.error_message,
                    "message": message,
                }
            )

        return history


def generate_reminder_report(
    session_factory: Callable[[], Session] = SessionLocal,
) -> dict[str, Any]:
    """Generate an overall report across payments and reminder lifecycle statuses."""
    with session_factory() as session:
        payment_counts = PaymentRepository.count_by_status(session)
        outstanding = PaymentRepository.total_outstanding(session)
        reminder_counts = ReminderRepository.count_by_status(session)

    return {
        "total_payments": sum(payment_counts.values()),
        "payments_by_status": payment_counts,
        "total_outstanding_amount": outstanding,
        "total_reminders": sum(reminder_counts.values()),
        "reminders_by_status": reminder_counts,
        "pending_approval_count": reminder_counts.get("pending", 0),
        "approved_ready_to_send_count": reminder_counts.get("approved", 0),
    }
