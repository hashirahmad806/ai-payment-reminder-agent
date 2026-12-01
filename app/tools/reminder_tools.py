
from datetime import date, timedelta

from app.database.connection import SessionLocal

from app.database.models import Payment, Customer, Reminder


def get_payments_needing_reminders():

    session = SessionLocal()

    try:
        today = date.today()
        upcoming_date = today + timedelta(days=3)

        payments = (
            session.query(Payment, Customer)
            .join(Customer, Payment.customer_id == Customer.customer_id)
            .filter(
                Payment.status.in_(["pending", "overdue"])
            )
            .all()
        )

        reminders = []

        for payment, customer in payments:

            if payment.due_date < today:
                reminder_type = "overdue"

            elif payment.due_date == today:
                reminder_type = "due_today"

            elif payment.due_date <= upcoming_date:
                reminder_type = "upcoming"

            else:
                continue

            reminders.append({
                "payment_id": payment.payment_id,
                "customer_name": customer.full_name,
                "phone": customer.phone,
                "invoice_number": payment.invoice_number,
                "amount": payment.amount,
                "due_date": str(payment.due_date),
                "reminder_type": reminder_type
            })

        return reminders

    finally:
        session.close()



def create_reminder_records():

    session = SessionLocal()

    try:
        reminders = get_payments_needing_reminders()

        new_count = 0
        skipped_count = 0

        for item in reminders:

            existing = session.query(Reminder).filter_by(
                payment_id=item["payment_id"],
                reminder_type=item["reminder_type"]
            ).first()

            if existing:
                skipped_count += 1
                continue

            payment = session.get(Payment, item["payment_id"])
            if payment is None:
                skipped_count += 1
                continue

            reminder = Reminder(
                customer_id=payment.customer_id,
                payment_id=payment.payment_id,
                reminder_type=item["reminder_type"],
                status="pending"
            )

            session.add(reminder)
            new_count += 1

        session.commit()

        print("Reminder records processed successfully!")
        print("New reminders:", new_count)
        print("Skipped duplicates:", skipped_count)

    except Exception as error:
        session.rollback()
        print("Error:", error)

    finally:
        session.close()




if __name__ == "__main__":
    create_reminder_records()

    results = get_payments_needing_reminders()


    print("Payments needing reminders:")

    for reminder in results:
        print(reminder)

    print("\nTotal reminders:", len(results))

