
from datetime import datetime

from app.database.connection import SessionLocal
from app.database.reminder_repository import ReminderRepository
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
        approved_reminders = ReminderRepository.list_by_status_with_details(
            session, "approved"
        )

        if not approved_reminders:
            print("No approved reminders available.")
            return

        print("Starting mock WhatsApp sending...")
        print("Total approved reminders:", len(approved_reminders))

        for reminder, payment, customer in approved_reminders:
            reminder_id = reminder.reminder_id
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
                    reminder.whatsapp_message_id = response["message_id"]
                    reminder.error_message = None

                    session.commit()

                    sent_count += 1

                    print("Status: MOCK SENT")
                    print("Mock Message ID:", response["message_id"])

            except Exception as error:

                session.rollback()

                # Mark this reminder as failed
                failed_reminder = ReminderRepository.get_by_id(session, reminder_id)

                if failed_reminder:
                    failed_reminder.status = "failed"
                    failed_reminder.error_message = str(error)[:500]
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
