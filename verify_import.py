from sqlalchemy import func

from app.data.excel_reader import load_excel_data
from app.database.connection import SessionLocal
from app.database.models import Customer, Payment


def main() -> None:
    """Compare record counts between the Excel workbook and the SQLite database."""
    customers_df, payments_df = load_excel_data()

    with SessionLocal() as session:
        print("EXCEL RECORDS")
        print("Customers:", len(customers_df))
        print("Payments:", len(payments_df))

        print("\nDATABASE RECORDS")
        print("Customers:", session.query(func.count(Customer.customer_id)).scalar())
        print("Payments:", session.query(func.count(Payment.payment_id)).scalar())


if __name__ == "__main__":
    main()

