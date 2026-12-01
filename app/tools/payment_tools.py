import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment


def get_pending_payments() -> list[dict[str, object]]:
    """Fetch all pending payments joined with customer contact details."""
    with SessionLocal() as session:
        rows = (
            session.query(Payment, Customer)
            .join(Customer, Payment.customer_id == Customer.customer_id)
            .filter(Payment.status == "pending")
            .all()
        )
        return [
            {
                "payment_id": payment.payment_id,
                "customer_name": customer.full_name,
                "phone": customer.phone,
                "invoice_number": payment.invoice_number,
                "amount": payment.amount,
                "currency": payment.currency,
                "due_date": str(payment.due_date),
                "status": payment.status,
            }
            for payment, customer in rows
        ]


if __name__ == "__main__":
    pending_payments = get_pending_payments()

    print("Pending Payments ::")
    for payment in pending_payments:
        print(payment)







def get_overdue_payments():

    session = SessionLocal()

    try:
        payments = (
            session.query(Payment, Customer)
            .join(Customer, Payment.customer_id == Customer.customer_id)
            .filter(Payment.status == "overdue")
            .all()
        )

        results = []

        for payment, customer in payments:
            results.append({
                "payment_id": payment.payment_id,
                "customer_name": customer.full_name,
                "phone": customer.phone,
                "invoice_number": payment.invoice_number,
                "amount": payment.amount,
                "currency": payment.currency,
                "due_date": str(payment.due_date),
                "status": payment.status
            })

        return results

    finally:
        session.close()


if __name__ == "__main__":
    print("\nOverdue Payments:")

    for payment in get_overdue_payments():
        print(payment)








from sqlalchemy import func


def get_total_outstanding():

    session = SessionLocal()

    try:
        total = (
            session.query(func.sum(Payment.amount))
            .filter(Payment.status.in_(["pending", "overdue"]))
            .scalar()
        )

        return total or 0

    finally:
        session.close()


if __name__ == "__main__":
    print("\nTotal Outstanding:")
    print(f"PKR {get_total_outstanding():,.2f}")
