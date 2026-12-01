import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment

ALLOWED_PAYMENT_STATUSES = {"pending", "overdue", "paid"}


def _serialize_payment_row(payment: Payment, customer: Customer) -> dict[str, Any]:
    """Serialize a joined Payment and Customer row into a dictionary."""
    return {
        "payment_id": payment.payment_id,
        "customer_id": customer.customer_id,
        "customer_name": customer.full_name,
        "phone": customer.phone,
        "invoice_number": payment.invoice_number,
        "amount": payment.amount,
        "currency": payment.currency,
        "due_date": str(payment.due_date),
        "status": payment.status,
        "paid_date": str(payment.paid_date) if payment.paid_date else None,
    }


def get_payments_by_status(
    status: str | None = None,
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Fetch payments joined with customer details, optionally filtered by status."""
    normalized = status.strip().lower() if status else "all"
    if normalized != "all" and normalized not in ALLOWED_PAYMENT_STATUSES:
        raise ValueError(
            f"Unsupported payment status {status!r}. "
            f"Expected one of: all, {', '.join(sorted(ALLOWED_PAYMENT_STATUSES))}."
        )

    with session_factory() as session:
        query = (
            session.query(Payment, Customer)
            .join(Customer, Payment.customer_id == Customer.customer_id)
        )
        if normalized != "all":
            query = query.filter(Payment.status == normalized)

        rows = query.order_by(Payment.due_date, Payment.payment_id).all()
        return [_serialize_payment_row(payment, customer) for payment, customer in rows]


def get_pending_payments(
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Fetch all pending payments joined with customer contact details."""
    return get_payments_by_status("pending", session_factory=session_factory)


def get_overdue_payments(
    session_factory: Callable[[], Session] = SessionLocal,
) -> list[dict[str, Any]]:
    """Fetch all overdue payments joined with customer contact details."""
    return get_payments_by_status("overdue", session_factory=session_factory)


def get_total_outstanding(
    session_factory: Callable[[], Session] = SessionLocal,
) -> float:
    """Return total unpaid (pending + overdue) payment amount."""
    with session_factory() as session:
        total = (
            session.query(func.sum(Payment.amount))
            .filter(Payment.status.in_(["pending", "overdue"]))
            .scalar()
        )
        return float(total or 0.0)


if __name__ == "__main__":
    print("Pending Payments ::")
    for payment in get_pending_payments():
        print(payment)

    print("\nOverdue Payments:")
    for payment in get_overdue_payments():
        print(payment)

    print("\nTotal Outstanding:")
    print(f"PKR {get_total_outstanding():,.2f}")
