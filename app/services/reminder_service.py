import argparse
from collections.abc import Callable
from datetime import datetime

from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment, Reminder
from app.database.reminder_repository import ReminderRepository
from app.integrations.whatsapp.client import WhatsAppClient
from app.integrations.whatsapp.templates import normalize_whatsapp_phone
from app.schemas.reminder import ReminderDispatchSummary
from app.services.message_service import generate_reminder_message


def _build_reminder_data(
    reminder: Reminder,
    payment: Payment,
    customer: Customer,
) -> dict[str, object]:
    """Build reminder payload dictionary for message generation."""
    return {
        "customer_name": customer.full_name,
        "amount": payment.amount,
        "invoice_number": payment.invoice_number,
        "due_date": str(payment.due_date),
        "reminder_type": reminder.reminder_type,
    }


def send_approved_reminders(
    dry_run: bool = False,
    template_name: str | None = None,
    language_code: str = "en_US",
    client: WhatsAppClient | None = None,
    session_factory: Callable[[], Session] = SessionLocal,
) -> ReminderDispatchSummary:
    """Send all approved reminders via Meta WhatsApp Cloud API."""
    whatsapp_client = None if dry_run else (client or WhatsAppClient())

    sent_count = 0
    failed_count = 0

    with session_factory() as session:
        approved_reminders = ReminderRepository.list_by_status_with_details(
            session, "approved"
        )

        if not approved_reminders:
            print("No approved reminders available.")
            return ReminderDispatchSummary(total=0, sent=0, failed=0)

        mode_label = "DRY RUN" if dry_run else "LIVE"
        print(f"Starting WhatsApp reminder dispatch ({mode_label})...")
        print("Total approved reminders:", len(approved_reminders))

        for reminder, payment, customer in approved_reminders:
            reminder_id = reminder.reminder_id
            try:
                normalized_phone = normalize_whatsapp_phone(customer.phone)
                reminder_data = _build_reminder_data(reminder, payment, customer)
                message = generate_reminder_message(reminder_data)

                if dry_run:
                    print(
                        f"[DRY RUN] Reminder #{reminder_id} -> "
                        f"{customer.full_name} ({normalized_phone}): {message}"
                    )
                    sent_count += 1
                    continue

                assert whatsapp_client is not None
                if template_name:
                    result = whatsapp_client.send_template_message(
                        recipient_phone=normalized_phone,
                        template_name=template_name,
                        language_code=language_code,
                        body_parameters=[
                            customer.full_name,
                            f"PKR {payment.amount:,.2f}",
                            payment.invoice_number,
                            str(payment.due_date),
                        ],
                    )
                else:
                    result = whatsapp_client.send_text_message(
                        recipient_phone=normalized_phone,
                        body=message,
                    )

                reminder.status = "sent"
                reminder.sent_at = datetime.now()
                reminder.whatsapp_message_id = result.message_id
                reminder.error_message = None
                session.commit()
                sent_count += 1

                print(
                    f"Sent reminder #{reminder_id} to {customer.full_name} "
                    f"({result.recipient}) | Message ID: {result.message_id}"
                )

            except Exception as error:
                session.rollback()
                failed_reminder = ReminderRepository.get_by_id(session, reminder_id)
                if failed_reminder is not None and not dry_run:
                    failed_reminder.status = "failed"
                    failed_reminder.error_message = str(error)[:500]
                    session.commit()
                failed_count += 1
                print(f"Failed reminder #{reminder_id}: {error}")

        return ReminderDispatchSummary(
            total=len(approved_reminders),
            sent=sent_count,
            failed=failed_count,
        )


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Dispatch approved payment reminders via WhatsApp Cloud API."
    )
    parser.add_argument(
        "--send",
        action="store_true",
        help="Actually send live WhatsApp messages (defaults to safe dry-run).",
    )
    parser.add_argument(
        "--template",
        type=str,
        default=None,
        help="Optional approved Meta template name to use instead of text messages.",
    )
    parser.add_argument(
        "--language",
        type=str,
        default="en_US",
        help="Template language code (default: en_US).",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    summary = send_approved_reminders(
        dry_run=not args.send,
        template_name=args.template,
        language_code=args.language,
    )
    print(
        f"\nDispatch Summary -> Total: {summary.total} | "
        f"Processed: {summary.sent} | Failed: {summary.failed}"
    )
