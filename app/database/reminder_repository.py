from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.models import Customer, Payment, Reminder


class ReminderRepository:
    """Data-access helpers for Reminder ORM records."""

    @staticmethod
    def get_by_id(session: Session, reminder_id: int) -> Reminder | None:
        return session.get(Reminder, reminder_id)

    @staticmethod
    def get_by_payment_and_type(
        session: Session,
        payment_id: str,
        reminder_type: str,
    ) -> Reminder | None:
        return (
            session.query(Reminder)
            .filter_by(payment_id=payment_id, reminder_type=reminder_type)
            .first()
        )

    @staticmethod
    def list_by_status_with_details(
        session: Session,
        status: str,
    ) -> list[tuple[Reminder, Payment, Customer]]:
        return (
            session.query(Reminder, Payment, Customer)
            .join(Payment, Reminder.payment_id == Payment.payment_id)
            .join(Customer, Reminder.customer_id == Customer.customer_id)
            .filter(Reminder.status == status)
            .order_by(Reminder.reminder_id)
            .all()
        )

    @staticmethod
    def list_history(
        session: Session,
        status: str | None = None,
        customer_id: str | None = None,
        limit: int = 50,
    ) -> list[tuple[Reminder, Payment, Customer]]:
        query = (
            session.query(Reminder, Payment, Customer)
            .join(Payment, Reminder.payment_id == Payment.payment_id)
            .join(Customer, Reminder.customer_id == Customer.customer_id)
        )
        if status and status != "all":
            query = query.filter(Reminder.status == status)
        if customer_id:
            query = query.filter(Reminder.customer_id == customer_id)

        return (
            query.order_by(Reminder.reminder_id.desc())
            .limit(max(1, limit))
            .all()
        )

    @staticmethod
    def count_by_status(session: Session) -> dict[str, int]:
        rows = (
            session.query(Reminder.status, func.count(Reminder.reminder_id))
            .group_by(Reminder.status)
            .all()
        )
        return {str(status): int(count) for status, count in rows}
