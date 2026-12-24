import argparse
from collections.abc import Callable, Mapping, Sequence
from datetime import datetime
from typing import Any

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal, ensure_database_schema
from app.database.models import Company, Customer, Payment, Reminder
from app.services.connections import companies_off_platform_whatsapp
from app.integrations.whatsapp import GreenAPIClient, WhatsAppClient, get_active_whatsapp_client
from app.integrations.whatsapp.templates import normalize_whatsapp_phone
from app.schemas.reminder import ReminderDispatchSummary
from app.services.message_service import format_day, format_money, message_for
from app.services.whatsapp_diagnostics import format_meta_blocker_summary


# delivery_status while the automatic sender holds a reminder, so a batch send skips it.
AUTO_SENDING = "auto_sending"


def _resolve_template_dispatch(
    *,
    effective_template: str,
    requested_language: str,
    use_default_language: bool,
    customer: Customer,
    payment: Payment,
    templates_catalog: list[dict[str, Any]],
) -> tuple[str, Sequence[str] | Mapping[str, str] | None]:
    """Resolve approved template language and positional vs named body parameters."""
    template_key = effective_template.strip().lower()
    matched: dict[str, Any] | None = None
    for entry in templates_catalog:
        if str(entry.get("name") or "").strip().lower() == template_key:
            matched = entry
            if not requested_language or str(entry.get("language") or "") == requested_language:
                break

    resolved_language = requested_language or "en_US"
    if matched is not None and matched.get("language"):
        if use_default_language or resolved_language == "en_US":
            resolved_language = str(matched["language"])
    elif template_key == "reminder" and resolved_language == "en_US":
        resolved_language = "en"

    named_values: dict[str, str] = {
        "customer_name": customer.full_name,
        "amount": format_money(payment.amount, payment.currency),
        "invoice_number": payment.invoice_number,
        "due_date": format_day(payment.due_date),
    }
    positional_values: list[str] = [
        customer.full_name,
        format_money(payment.amount, payment.currency),
        payment.invoice_number,
        format_day(payment.due_date),
    ]

    if template_key == "hello_world":
        return resolved_language, None

    if matched is not None:
        style = str(matched.get("param_style") or "none")
        if style == "none":
            return resolved_language, None
        if style == "named":
            param_names = [str(p) for p in (matched.get("param_names") or []) if p]
            if param_names:
                return resolved_language, {
                    name: named_values.get(name, str(named_values.get("customer_name", "")))
                    for name in param_names
                }
            return resolved_language, named_values
        count = int(matched.get("positional_count") or len(positional_values))
        return resolved_language, positional_values[: max(1, count)]

    if template_key == "reminder":
        return resolved_language, named_values

    return resolved_language, positional_values


def _build_acceptance_note(
    *,
    provider: str,
    dispatch_mode: str,
    webhook_configured: bool,
    is_test_number: bool,
) -> str:
    """Build an explicit honesty notice distinguishing API queueing from phone delivery."""
    if provider == "green_api":
        webhook_clause = (
            "Green-API webhook will confirm 'delivered' or 'read' asynchronously."
            if webhook_configured
            else "Configure /webhooks/green-api in Green-API Settings to receive 'delivered'/'read' status updates."
        )
        return (
            "Dispatched via Green-API to WhatsApp (message ID returned). "
            f"{webhook_clause} Developer plan supports up to 3 recipient chats/month."
        )

    webhook_clause = (
        "Meta webhook will confirm 'delivered' or update 'failed' asynchronously."
        if webhook_configured
        else "Meta Webhooks are not verified/subscribed on this backend, so async delivery drops will NOT update this status automatically."
    )
    test_clause = (
        " Connected sender is a Meta Test Number (only OTP-verified recipients receive messages; others drop async with error 131030)."
        if is_test_number
        else ""
    )
    if dispatch_mode == "text":
        return (
            "Accepted by Meta Cloud API (not yet confirmed delivered). "
            "Free-form text messages require an active 24h customer reply window "
            "(otherwise Meta drops delivery async with error 131047; use an approved Meta template instead) "
            f"and allowed Test Number recipient setup. {webhook_clause}{test_clause}"
        )
    return (
        "Accepted/queued by Meta Cloud API (delivery NOT yet confirmed on customer WhatsApp). "
        f"{webhook_clause}{test_clause}"
    )


def send_approved_reminders(
    dry_run: bool = False,
    template_name: str | None = None,
    language_code: str = "en_US",
    reminder_id: int | None = None,
    verbose: bool = True,
    client: WhatsAppClient | GreenAPIClient | None = None,
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> ReminderDispatchSummary:
    """Send approved reminders (or one reminder_id) via active WhatsApp provider."""
    whatsapp_client = None if dry_run else (client or get_active_whatsapp_client())
    provider = getattr(whatsapp_client, "provider_name", "meta") if whatsapp_client else "meta"

    sent_count = 0
    failed_count = 0
    errors: list[str] = []
    results: list[dict[str, object]] = []

    with session_factory() as session:
        ensure_database_schema(session.get_bind())
        query = (
            session.query(Reminder, Payment, Customer)
            .join(Payment, Reminder.payment_id == Payment.payment_id)
            .join(Customer, Reminder.customer_id == Customer.customer_id)
            .filter(Reminder.status == "approved", Payment.status != "paid")
        )
        if company_id is not None:
            query = query.filter(
                Reminder.company_id == company_id,
                Payment.company_id == company_id,
                Customer.company_id == company_id,
            )
        else:
            elsewhere = companies_off_platform_whatsapp(session)
            query = query.filter(or_(Reminder.company_id.is_(None), Reminder.company_id.not_in(elsewhere)))
        if reminder_id is not None:
            query = query.filter(Reminder.reminder_id == reminder_id)
        else:
            query = query.filter(or_(Reminder.delivery_status.is_(None), Reminder.delivery_status != AUTO_SENDING))

        approved_reminders = query.order_by(Reminder.reminder_id).all()

        if not approved_reminders:
            if verbose:
                print("No approved reminders available.")
            return ReminderDispatchSummary(total=0, sent=0, failed=0)

        live_diagnostics: dict[str, Any] | None = None
        if not dry_run and whatsapp_client is not None and whatsapp_client.check_health_before_send:
            try:
                live_diagnostics = whatsapp_client.fetch_account_diagnostics(
                    include_templates=True
                )
            except Exception:
                live_diagnostics = None

        if (
            not dry_run
            and live_diagnostics is not None
            and str(live_diagnostics.get("can_send_message") or "").upper() == "BLOCKED"
        ):
            blocker_message = format_meta_blocker_summary(live_diagnostics)
            for reminder, _payment, customer in approved_reminders:
                reminder.status = "failed"
                reminder.delivery_status = "blocked"
                reminder.failure_reason = blocker_message[:500]
                failed_count += 1
                error_msg = f"Reminder #{reminder.reminder_id}: {blocker_message}"
                errors.append(error_msg)
                results.append(
                    {
                        "reminder_id": reminder.reminder_id,
                        "customer_name": customer.full_name,
                        "status": "failed",
                        "delivery_status": "blocked",
                        "accepted_by_meta": False,
                        "delivery_confirmed": False,
                        "error": blocker_message,
                    }
                )
                if verbose:
                    print(f"Blocked reminder #{reminder.reminder_id}: {blocker_message}")
            session.commit()
            return ReminderDispatchSummary(
                total=len(approved_reminders),
                sent=0,
                failed=failed_count,
                errors=errors,
                results=results,
            )

        mode_label = "DRY RUN" if dry_run else "LIVE"
        if verbose:
            print(f"Starting WhatsApp reminder dispatch ({mode_label})...")
            print("Total approved reminders:", len(approved_reminders))

        templates_catalog = (
            list(live_diagnostics.get("templates") or [])
            if isinstance(live_diagnostics, dict)
            else []
        )
        is_test_number = (
            bool(live_diagnostics.get("is_test_number"))
            if isinstance(live_diagnostics, dict)
            else False
        )
        meta_sub = (
            live_diagnostics.get("meta_webhook_subscribed")
            if isinstance(live_diagnostics, dict)
            else None
        )
        if provider == "green_api":
            webhook_configured = bool(meta_sub)
        else:
            webhook_configured = bool(
                isinstance(whatsapp_client, WhatsAppClient)
                and whatsapp_client.settings.webhook_verify_token.strip()
                and meta_sub is not False
            )

        for reminder, payment, customer in approved_reminders:
            current_reminder_id = reminder.reminder_id
            try:
                normalized_phone = normalize_whatsapp_phone(customer.phone)
                company = session.get(Company, payment.company_id) if payment.company_id else None
                message = message_for(reminder, payment, customer, company.name if company else None)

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
                if isinstance(whatsapp_client, GreenAPIClient):
                    effective_template = ""
                    result = whatsapp_client.send_text_message(
                        recipient_phone=normalized_phone,
                        body=message,
                    )
                    dispatch_mode = "text"
                else:
                    explicit_template = (template_name or "").strip()
                    effective_template = (
                        explicit_template
                        or whatsapp_client.settings.default_template_name.strip()
                    )
                    requested_language = (
                        (language_code or "").strip()
                        if explicit_template
                        else (
                            whatsapp_client.settings.default_template_language
                            or language_code
                            or "en_US"
                        ).strip()
                    ) or "en_US"

                    if effective_template:
                        resolved_language, body_params = _resolve_template_dispatch(
                            effective_template=effective_template,
                            requested_language=requested_language,
                            use_default_language=not explicit_template,
                            customer=customer,
                            payment=payment,
                            templates_catalog=templates_catalog,
                        )
                        result = whatsapp_client.send_template_message(
                            recipient_phone=normalized_phone,
                            template_name=effective_template,
                            language_code=resolved_language,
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
                reminder.delivery_status = "sent" if provider == "green_api" else "accepted"
                reminder.failure_reason = None
                session.commit()
                sent_count += 1
                result_item: dict[str, object] = {
                    "reminder_id": current_reminder_id,
                    "customer_name": customer.full_name,
                    "recipient": result.recipient,
                    "status": "sent",
                    "delivery_status": "sent" if provider == "green_api" else "accepted",
                    "provider": provider,
                    "accepted_by_meta": provider != "green_api",
                    "delivery_confirmed": False,
                    "webhook_configured": webhook_configured,
                    "dispatch_mode": dispatch_mode,
                    "message_id": result.message_id,
                    "delivery_note": _build_acceptance_note(
                        provider=provider,
                        dispatch_mode=dispatch_mode,
                        webhook_configured=webhook_configured,
                        is_test_number=is_test_number,
                    ),
                }
                if effective_template:
                    result_item["template_name"] = effective_template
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
                        "delivery_status": "failed",
                        "accepted_by_meta": False,
                        "delivery_confirmed": False,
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


def sync_green_api_delivery_statuses(
    *,
    minutes: int = 1440,
    client: GreenAPIClient | None = None,
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> dict[str, int]:
    """Sync outgoing message receipts ('sent'/'delivered'/'read') from Green-API journal."""
    green_client = client or GreenAPIClient()
    status_by_id = green_client.get_recent_outgoing_statuses(minutes=minutes)
    if not status_by_id:
        return {"checked": 0, "updated": 0}

    checked = 0
    updated = 0
    with session_factory() as session:
        ensure_database_schema(session.get_bind())
        q = session.query(Reminder).filter(
            Reminder.status == "sent",
            Reminder.whatsapp_message_id.is_not(None),
        )
        if company_id is not None:
            q = q.filter(Reminder.company_id == company_id)
        rows = q.all()
        for reminder in rows:
            checked += 1
            msg_id = str(reminder.whatsapp_message_id or "").strip()
            new_state = status_by_id.get(msg_id)
            if not new_state:
                continue
            if reminder.delivery_status != new_state:
                reminder.delivery_status = new_state
                if new_state in {"failed", "noaccount", "notingroup"}:
                    reminder.status = "failed"
                    reminder.failure_reason = f"Green-API delivery failed ({new_state})."
                elif new_state in {"delivered", "read", "sent"}:
                    reminder.failure_reason = None
                updated += 1
        if updated > 0:
            session.commit()
    return {"checked": checked, "updated": updated}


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
