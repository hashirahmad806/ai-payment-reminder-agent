from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.models import Customer, Payment


class PaymentRepository:
    """Data-access helpers for Payment ORM records."""

    @staticmethod
    def get_by_id(session: Session, payment_id: str) -> Payment | None:
        return session.get(Payment, payment_id)

    @staticmethod
    def list_by_customer(session: Session, customer_id: str) -> list[Payment]:
        return (
            session.query(Payment)
            .filter(Payment.customer_id == customer_id)
            .order_by(Payment.due_date, Payment.payment_id)
            .all()
        )

    @staticmethod
    def list_with_customers(
        session: Session,
        status: str | None = None,
    ) -> list[tuple[Payment, Customer]]:
        query = session.query(Payment, Customer).join(
            Customer, Payment.customer_id == Customer.customer_id
        )
        if status and status != "all":
            query = query.filter(Payment.status == status)
        return query.order_by(Payment.due_date, Payment.payment_id).all()

    @staticmethod
    def list_unpaid_with_customers(session: Session) -> list[tuple[Payment, Customer]]:
        return (
            session.query(Payment, Customer)
            .join(Customer, Payment.customer_id == Customer.customer_id)
            .filter(Payment.status.in_(["pending", "overdue"]))
            .order_by(Payment.due_date, Payment.payment_id)
            .all()
        )

    @staticmethod
    def total_outstanding(session: Session) -> float:
        total = (
            session.query(func.sum(Payment.amount))
            .filter(Payment.status.in_(["pending", "overdue"]))
            .scalar()
        )
        return float(total or 0.0)

    @staticmethod
    def count_by_status(session: Session) -> dict[str, int]:
        rows = (
            session.query(Payment.status, func.count(Payment.payment_id))
            .group_by(Payment.status)
            .all()
        )
        return {str(status): int(count) for status, count in rows}
