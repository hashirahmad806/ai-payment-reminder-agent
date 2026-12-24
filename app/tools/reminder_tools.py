from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment, Reminder


def get_payments_needing_reminders(
    today_date: date | None = None,
    upcoming_days: int = 3,
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> list[dict[str, Any]]:
    """Classify unpaid (pending/overdue) payments into overdue, due_today, or upcoming."""
    if upcoming_days < 0:
        raise ValueError("upcoming_days must be zero or positive.")

    today = today_date or date.today()
    upcoming_date = today + timedelta(days=upcoming_days)

    with session_factory() as session:
        query = (
            session.query(Payment, Customer)
            .join(Customer, Payment.customer_id == Customer.customer_id)
            .filter(Payment.status.in_(["pending", "overdue"]))
        )
        if company_id is not None:
            query = query.filter(Payment.company_id == company_id, Customer.company_id == company_id)
        payments = query.order_by(Payment.due_date, Payment.payment_id).all()

        reminders: list[dict[str, Any]] = []
        for payment, customer in payments:
            if payment.due_date < today:
                reminder_type = "overdue"
            elif payment.due_date == today:
                reminder_type = "due_today"
            elif payment.due_date <= upcoming_date:
                reminder_type = "upcoming"
            else:
                continue

            reminders.append(
                {
                    "payment_id": payment.payment_id,
                    "customer_id": customer.customer_id,
                    "customer_name": customer.full_name,
                    "phone": customer.phone,
                    "invoice_number": payment.invoice_number,
                    "amount": payment.amount,
                    "currency": payment.currency,
                    "due_date": str(payment.due_date),
                    "reminder_type": reminder_type,
                }
            )

        return reminders


def create_reminder_records(
    today_date: date | None = None,
    upcoming_days: int = 3,
    verbose: bool = True,
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> dict[str, int]:
    """Create pending reminder rows for eligible unpaid payments without duplicating."""
    reminders = get_payments_needing_reminders(
        today_date=today_date,
        upcoming_days=upcoming_days,
        session_factory=session_factory,
        company_id=company_id,
    )

    with session_factory() as session:
        try:
            new_count = 0
            skipped_count = 0

            for item in reminders:
                existing_q = session.query(Reminder).filter_by(
                    payment_id=item["payment_id"],
                    reminder_type=item["reminder_type"],
                )
                if company_id is not None:
                    existing_q = existing_q.filter(Reminder.company_id == company_id)
                existing = existing_q.first()
                if existing is not None:
                    skipped_count += 1
                    continue

                payment = session.get(Payment, item["payment_id"])
                if payment is None:
                    skipped_count += 1
                    continue
                if company_id is not None and payment.company_id != company_id:
                    skipped_count += 1
                    continue

                reminder = Reminder(
                    customer_id=payment.customer_id,
                    payment_id=payment.payment_id,
                    company_id=company_id if company_id is not None else payment.company_id,
                    reminder_type=item["reminder_type"],
                    status="pending",
                )
                session.add(reminder)
                new_count += 1

            session.commit()
            if verbose:
                print("Reminder records processed successfully!")
                print("New reminders:", new_count)
                print("Skipped duplicates:", skipped_count)
            return {"new_reminders": new_count, "skipped_duplicates": skipped_count}
        except Exception as error:
            session.rollback()
            if verbose:
                print("Error:", error)
            raise


def set_reminder_approval_status(
    reminder_id: int,
    decision: str,
    allow_retry_failed: bool = False,
    allow_retry_unconfirmed: bool = False,
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> dict[str, Any]:
    """Record an explicit human approval or rejection for a pending reminder."""
    normalized = decision.strip().lower()
    if normalized not in {"approved", "rejected"}:
        raise ValueError("Decision must be 'approved' or 'rejected'.")

    with session_factory() as session:
        reminder = session.get(Reminder, reminder_id)
        if reminder is None or (company_id is not None and reminder.company_id != company_id):
            raise ValueError(f"Reminder ID {reminder_id} was not found.")

        allowed_source_statuses = {"pending"}
        if allow_retry_failed:
            allowed_source_statuses.add("failed")
        if allow_retry_unconfirmed and (
            reminder.status == "sent"
            and reminder.delivery_status not in {"delivered", "read"}
        ):
            allowed_source_statuses.add("sent")

        if reminder.status not in allowed_source_statuses:
            raise ValueError(
                f"Reminder ID {reminder_id} cannot be changed because its current status is '{reminder.status}'."
            )

        reminder.status = normalized
        reminder.approved_at = datetime.now() if normalized == "approved" else None
        if normalized == "approved":
            reminder.sent_at = None
            reminder.whatsapp_message_id = None
            reminder.delivery_status = None
            reminder.failure_reason = None
        session.commit()
        return {
            "reminder_id": reminder.reminder_id,
            "payment_id": reminder.payment_id,
            "customer_id": reminder.customer_id,
            "reminder_type": reminder.reminder_type,
            "status": reminder.status,
            "delivery_status": reminder.delivery_status,
            "failure_reason": reminder.failure_reason,
        }


if __name__ == "__main__":
    create_reminder_records()

    results = get_payments_needing_reminders()
    print("Payments needing reminders:")
    for reminder in results:
        print(reminder)
    print("\nTotal reminders:", len(results))
