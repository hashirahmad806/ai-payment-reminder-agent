import argparse
from collections.abc import Callable
from datetime import datetime

from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Customer, Payment, Reminder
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
    reminder_id: int | None = None,
    verbose: bool = True,
    client: WhatsAppClient | None = None,
    session_factory: Callable[[], Session] = SessionLocal,
) -> ReminderDispatchSummary:
    """Send approved reminders (or one reminder_id) via Meta WhatsApp Cloud API."""
    whatsapp_client = None if dry_run else (client or WhatsAppClient())

    sent_count = 0
    failed_count = 0
    errors: list[str] = []
    results: list[dict[str, object]] = []

    with session_factory() as session:
        query = (
            session.query(Reminder, Payment, Customer)
            .join(Payment, Reminder.payment_id == Payment.payment_id)
            .join(Customer, Reminder.customer_id == Customer.customer_id)
            .filter(Reminder.status == "approved")
        )
        if reminder_id is not None:
            query = query.filter(Reminder.reminder_id == reminder_id)

        approved_reminders = query.order_by(Reminder.reminder_id).all()

        if not approved_reminders:
            if verbose:
                print("No approved reminders available.")
            return ReminderDispatchSummary(total=0, sent=0, failed=0)

        mode_label = "DRY RUN" if dry_run else "LIVE"
        if verbose:
            print(f"Starting WhatsApp reminder dispatch ({mode_label})...")
            print("Total approved reminders:", len(approved_reminders))

        for reminder, payment, customer in approved_reminders:
            current_reminder_id = reminder.reminder_id
            try:
                normalized_phone = normalize_whatsapp_phone(customer.phone)
                reminder_data = _build_reminder_data(reminder, payment, customer)
                message = generate_reminder_message(reminder_data)

                if dry_run:
                    if verbose:
                        print(
                            f"[DRY RUN] Reminder #{current_reminder_id} -> "
                            f"{customer.full_name} ({normalized_phone}): {message}"
                        )
                    sent_count += 1
                    results.append(
                        {
                            "reminder_id": current_reminder_id,
                            "customer_name": customer.full_name,
                            "recipient": normalized_phone,
                            "status": "dry_run",
                        }
                    )
                    continue

                assert whatsapp_client is not None
                effective_template = (
                    (template_name or "").strip()
                    or whatsapp_client.settings.default_template_name.strip()
                )
                effective_language = (
                    (language_code or "").strip()
                    if (template_name or "").strip()
                    else (
                        whatsapp_client.settings.default_template_language
                        or language_code
                        or "en_US"
                    ).strip()
                ) or "en_US"

                if effective_template:
                    body_params = (
                        None
                        if effective_template.lower() == "hello_world"
                        else [
                            customer.full_name,
                            f"PKR {payment.amount:,.2f}",
                            payment.invoice_number,
                            str(payment.due_date),
                        ]
                    )
                    result = whatsapp_client.send_template_message(
                        recipient_phone=normalized_phone,
                        template_name=effective_template,
                        language_code=effective_language,
                        body_parameters=body_params,
                    )
                    dispatch_mode = "template"
                else:
                    result = whatsapp_client.send_text_message(
                        recipient_phone=normalized_phone,
                        body=message,
                    )
                    dispatch_mode = "text"

                reminder.status = "sent"
                reminder.sent_at = datetime.now()
                reminder.whatsapp_message_id = result.message_id
                reminder.delivery_status = "accepted"
                reminder.failure_reason = None
                session.commit()
                sent_count += 1
                result_item: dict[str, object] = {
                    "reminder_id": current_reminder_id,
                    "customer_name": customer.full_name,
                    "recipient": result.recipient,
                    "status": "sent",
                    "delivery_status": "accepted",
                    "dispatch_mode": dispatch_mode,
                    "message_id": result.message_id,
                }
                if dispatch_mode == "text":
                    result_item["delivery_note"] = (
                        "Accepted by Meta Cloud API (not yet confirmed delivered). "
                        "Free-form text messages require an active 24h customer reply window "
                        "(otherwise Meta drops delivery async with error 131047; use an approved Meta template instead) "
                        "and allowed Test Number recipient setup."
                    )
                results.append(result_item)

                if verbose:
                    print(
                        f"Accepted reminder #{current_reminder_id} to {customer.full_name} "
                        f"({result.recipient}, mode={dispatch_mode}) | Message ID: {result.message_id}"
                    )

            except Exception as error:
                session.rollback()
                failed_reminder = session.get(Reminder, current_reminder_id)
                if failed_reminder is not None and not dry_run:
                    failed_reminder.status = "failed"
                    failed_reminder.delivery_status = "failed"
                    failed_reminder.failure_reason = str(error)[:500]
                    session.commit()
                failed_count += 1
                error_msg = f"Reminder #{current_reminder_id}: {error}"
                errors.append(error_msg)
                results.append(
                    {
                        "reminder_id": current_reminder_id,
                        "customer_name": customer.full_name,
                        "status": "failed",
                        "error": str(error),
                    }
                )
                if verbose:
                    print(f"Failed reminder #{current_reminder_id}: {error}")

        return ReminderDispatchSummary(
            total=len(approved_reminders),
            sent=sent_count,
            failed=failed_count,
            errors=errors,
            results=results,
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
    parser.add_argument(
        "--reminder-id",
        type=int,
        default=None,
        help="Optional single approved reminder ID to dispatch.",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    summary = send_approved_reminders(
        dry_run=not args.send,
        template_name=args.template,
        language_code=args.language,
        reminder_id=args.reminder_id,
    )
    print(
        f"\nDispatch Summary -> Total: {summary.total} | "
        f"Processed: {summary.sent} | Failed: {summary.failed}"
    )
