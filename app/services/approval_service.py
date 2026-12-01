
from app.database.connection import SessionLocal
from app.database.models import Reminder
from app.services.message_service import generate_all_reminder_messages


def review_reminder_messages():

    messages = generate_all_reminder_messages()
    session = SessionLocal()

    try:
        approved_count = 0
        rejected_count = 0
        skipped_count = 0

        for item in messages:

            reminder = session.query(Reminder).filter_by(
                payment_id=item["payment_id"],
                reminder_type=item["reminder_type"]
            ).first()

            if reminder is None or reminder.status != "pending":
                skipped_count += 1
                continue

            print("\n" + "=" * 50)
            print("Customer:", item["customer_name"])
            print("Payment ID:", item["payment_id"])
            print("Reminder type:", item["reminder_type"])
            print("Message:", item["message"])
            print("=" * 50)

            choice = input(
                "Approve (A), Reject (R), or Skip (S)? "
            ).strip().lower()

            if choice == "a":
                reminder.status = "approved"
                approved_count += 1

            elif choice == "r":
                reminder.status = "rejected"
                rejected_count += 1

            else:
                skipped_count += 1
                continue

            session.commit()

        print("\nApproval Summary")
        print("Approved:", approved_count)
        print("Rejected:", rejected_count)
        print("Skipped:", skipped_count)

    except Exception as error:
        session.rollback()
        print("Approval error:", error)

    finally:
        session.close()


if __name__ == "__main__":
    review_reminder_messages()
