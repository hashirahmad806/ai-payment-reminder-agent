from collections.abc import Callable
from typing import Any

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment


def _serialize_customer(customer: Customer) -> dict[str, Any]:
    """Serialize a Customer ORM model to a JSON-friendly dictionary."""
    return {
        "customer_id": customer.customer_id,
        "full_name": customer.full_name,
        "phone": customer.phone,
        "email": customer.email,
    }


def get_customer_by_id(
    customer_id: str,
    session_factory: Callable[[], Session] = SessionLocal,
) -> dict[str, Any] | None:
    """Fetch a single customer by exact customer_id."""
    cleaned_id = customer_id.strip()
    if not cleaned_id:
        return None

    with session_factory() as session:
        customer = session.get(Customer, cleaned_id)
        return _serialize_customer(customer) if customer is not None else None


def search_customers(
    query: str,
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Search customers by customer_id, full_name, phone, or email (case-insensitive)."""
    cleaned = query.strip()
    if not cleaned:
        with session_factory() as session:
            customers = session.query(Customer).order_by(Customer.customer_id).all()
            return [_serialize_customer(c) for c in customers]

    pattern = f"%{cleaned}%"
    with session_factory() as session:
        customers = (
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
        return [_serialize_customer(c) for c in customers]


def get_customer_payments(
    customer_id: str,
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Return all payment records associated with a specific customer_id."""
    cleaned_id = customer_id.strip()
    if not cleaned_id:
        return []

    with session_factory() as session:
        payments = (
            session.query(Payment)
            .filter(Payment.customer_id == cleaned_id)
            .order_by(Payment.due_date, Payment.payment_id)
            .all()
        )
        return [
            {
                "payment_id": payment.payment_id,
                "customer_id": payment.customer_id,
                "invoice_number": payment.invoice_number,
                "amount": payment.amount,
                "currency": payment.currency,
                "due_date": str(payment.due_date),
                "status": payment.status,
                "paid_date": str(payment.paid_date) if payment.paid_date else None,
            }
            for payment in payments
        ]
