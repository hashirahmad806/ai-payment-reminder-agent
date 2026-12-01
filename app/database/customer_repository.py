from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.models import Customer


class CustomerRepository:
    """Data-access helpers for Customer ORM records."""

    @staticmethod
    def get_by_id(session: Session, customer_id: str) -> Customer | None:
        return session.get(Customer, customer_id)

    @staticmethod
    def list_all(session: Session) -> list[Customer]:
        return session.query(Customer).order_by(Customer.customer_id).all()

    @staticmethod
    def search(session: Session, query: str) -> list[Customer]:
        cleaned = query.strip()
        if not cleaned:
            return CustomerRepository.list_all(session)

        pattern = f"%{cleaned}%"
        return (
            session.query(Customer)
            .filter(
                or_(
                    Customer.customer_id.ilike(pattern),
                    Customer.full_name.ilike(pattern),
                    Customer.phone.ilike(pattern),
                    Customer.email.ilike(pattern),
                )
            )
            .order_by(Customer.customer_id)
            .all()
        )
