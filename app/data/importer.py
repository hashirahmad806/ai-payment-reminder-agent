import sys
from collections.abc import Callable
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.data_validator import summarize_validation_errors, validate_all
from app.data.excel_reader import load_excel_data
from app.database.connection import SessionLocal
from app.database.customer_repository import CustomerRepository
from app.database.models import Customer, Payment
from app.database.payment_repository import PaymentRepository


def import_excel_data(
    file_path: Path | str | None = None,
    validate_before_import: bool = True,
    session_factory: Callable[[], Session] = SessionLocal,
) -> tuple[int, int]:
    """Validate and import customers and payments from Excel, skipping existing IDs."""
    customers_df, payments_df = (
        load_excel_data() if file_path is None else load_excel_data(file_path)
    )

    if validate_before_import:
        report = validate_all(customers_df, payments_df)
        errors = summarize_validation_errors(report)
        if errors:
            details = ", ".join(f"{name}={count}" for name, count in errors.items())
            raise ValueError(f"Excel validation failed before import ({details}).")

    session = session_factory()

    try:
        customer_count = 0
        payment_count = 0
        skipped_customers = 0
        skipped_payments = 0
        seen_customer_ids: set[str] = set()
        seen_payment_ids: set[str] = set()

        # Import customers first
        for _, row in customers_df.iterrows():
            customer_id = str(row["customer_id"]).strip()

            # Skip existing or duplicate customers in the same batch
            if customer_id in seen_customer_ids or CustomerRepository.get_by_id(
                session, customer_id
            ):
                skipped_customers += 1
                continue
            seen_customer_ids.add(customer_id)

            customer = Customer(
                customer_id=customer_id,
                full_name=str(row["full_name"]).strip(),
                phone=str(row["phone"]).strip(),
                email=None if pd.isna(row["email"]) else str(row["email"]).strip(),
            )

            session.add(customer)
            customer_count += 1

        # Make customers available before importing payments
        session.flush()

        # Import payments
        for _, row in payments_df.iterrows():
            payment_id = str(row["payment_id"]).strip()

            # Skip existing or duplicate payments in the same batch
            if payment_id in seen_payment_ids or PaymentRepository.get_by_id(
                session, payment_id
            ):
                skipped_payments += 1
                continue
            seen_payment_ids.add(payment_id)

            paid_date = (
                None
                if pd.isna(row["paid_date"])
                else pd.to_datetime(row["paid_date"]).date()
            )

            payment = Payment(
                payment_id=payment_id,
                customer_id=str(row["customer_id"]).strip(),
                invoice_number=str(row["invoice_number"]).strip(),
                amount=float(row["amount"]),
                currency=str(row["currency"]).strip(),
                due_date=pd.to_datetime(row["due_date"]).date(),
                status=str(row["status"]).strip().lower(),
                paid_date=paid_date,
            )

            session.add(payment)
            payment_count += 1

        session.commit()

        total_customers = session.scalar(select(func.count()).select_from(Customer))
        total_payments = session.scalar(select(func.count()).select_from(Payment))

        print("Excel data imported successfully!")
        print(
            f"Customers -> New: {customer_count} | "
            f"Skipped existing: {skipped_customers} | Total in DB: {total_customers}"
        )
        print(
            f"Payments  -> New: {payment_count} | "
            f"Skipped existing: {skipped_payments} | Total in DB: {total_payments}"
        )
        return customer_count, payment_count

    except Exception as error:
        session.rollback()
        print("Import failed:", error)
        raise

    finally:
        session.close()


if __name__ == "__main__":
    import_excel_data()
