
from app.database.connection import SessionLocal
from app.database.models import Reminder, Payment, Customer
from app.services.message_service import generate_reminder_message


def mock_send_approved_reminders():
    session = SessionLocal()

    try:
        approved_reminders = (
            session.query(Reminder, Payment, Customer)
            .join(Payment, Reminder.payment_id == Payment.payment_id)
            .join(Customer, Reminder.customer_id == Customer.customer_id)
            .filter(Reminder.status == "approved")
            .all()
        )

        if not approved_reminders:
            print("No approved reminders available.")
            return

        sent_count = 0

        for reminder, payment, customer in approved_reminders:

            reminder_data = {
                "customer_name": customer.full_name,
                "amount": payment.amount,
                "invoice_number": payment.invoice_number,
                "due_date": str(payment.due_date),
                "reminder_type": reminder.reminder_type
            }

            message = generate_reminder_message(reminder_data)

            print("\n" + "=" * 50)
            print("SIMULATED WHATSAPP MESSAGE")
            print("To:", customer.phone)
            print("Customer:", customer.full_name)
            print("Payment ID:", payment.payment_id)
            print("Message:", message)
            print("Status: SIMULATED - NOT ACTUALLY SENT")
            print("=" * 50)

            sent_count += 1

        print("\nMock Sending Summary")
        print("Simulated messages:", sent_count)

    except Exception as error:
        print("Mock sending error:", error)

    finally:
        session.close()


if __name__ == "__main__":
    mock_send_approved_reminders()
