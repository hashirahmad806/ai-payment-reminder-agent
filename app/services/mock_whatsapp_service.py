
from datetime import datetime

from app.database.connection import SessionLocal
from app.database.models import Reminder, Payment, Customer
from app.services.message_service import generate_reminder_message


def mock_send_message(phone, message):
    """
    Simulate sending a WhatsApp message.
    No real API request is made.
    """

    if not phone:
        raise ValueError("Customer phone number is missing.")

    if not message:
        raise ValueError("Message content is empty.")

    # Simulated successful API response
    return {
        "success": True,
        "message_id": f"MOCK-{datetime.now().timestamp()}"
    }


def mock_send_approved_reminders():

    session = SessionLocal()

    sent_count = 0
    failed_count = 0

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

        print("Starting mock WhatsApp sending...")
        print("Total approved reminders:", len(approved_reminders))

        for reminder, payment, customer in approved_reminders:

            try:
                reminder_data = {
                    "customer_name": customer.full_name,
                    "amount": payment.amount,
                    "invoice_number": payment.invoice_number,
                    "due_date": str(payment.due_date),
                    "reminder_type": reminder.reminder_type
                }

                message = generate_reminder_message(reminder_data)

                print("\nSending to:", customer.full_name)
                print("Phone:", customer.phone)

                response = mock_send_message(
                    customer.phone,
                    message
                )

                if response["success"]:
                    reminder.status = "mock_sent"
                    reminder.sent_at = datetime.now()

                    session.commit()

                    sent_count += 1

                    print("Status: MOCK SENT")
                    print("Mock Message ID:", response["message_id"])

            except Exception as error:

                session.rollback()

                # Mark this reminder as failed
                reminder = session.get(
                    Reminder, reminder.reminder_id
                )

                if reminder:
                    reminder.status = "failed"
                    session.commit()

                failed_count += 1

                print("Sending failed:", error)

        print("\nMock Sending Summary")
        print("Successfully simulated:", sent_count)
        print("Failed:", failed_count)

    except Exception as error:
        session.rollback()
        print("Service error:", error)

    finally:
        session.close()


if __name__ == "__main__":
    mock_send_approved_reminders()
