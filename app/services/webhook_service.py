import hashlib
import hmac
from collections.abc import Callable
from typing import Any

from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import Reminder


def verify_webhook_signature(
    raw_body: bytes,
    signature_header: str | None,
    app_secret: str,
) -> bool:
    """Verify Meta X-Hub-Signature-256 HMAC header against the raw request body."""
    cleaned_secret = app_secret.strip()
    if not cleaned_secret:
        return True
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = (
        "sha256="
        + hmac.new(
            cleaned_secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()
    )
    return hmac.compare_digest(expected, signature_header.strip())


def _format_webhook_errors(errors: Any) -> str | None:
    """Extract a readable summary from Meta Cloud API webhook error entries."""
    if not isinstance(errors, list) or not errors:
        return None
    parts: list[str] = []
    for err in errors:
        if not isinstance(err, dict):
            parts.append(str(err))
            continue
        code = err.get("code")
        title = err.get("title") or err.get("message") or "WhatsApp delivery failed"
        detail = ""
        if isinstance(err.get("error_data"), dict):
            detail = str(err["error_data"].get("details") or "").strip()
        text = f"Meta {code}: {title}" if code is not None else str(title)
        if detail and detail not in text:
            text = f"{text} ({detail})"
        parts.append(text)
    return "; ".join(parts)[:500]


def whatsapp_receipts(payload: Any) -> list[tuple[str, str, str | None]]:
    """List (message id, state, error) for every receipt in a Meta webhook payload."""
    receipts: list[tuple[str, str, str | None]] = []
    entries = payload.get("entry") if isinstance(payload, dict) else None
    for entry in entries if isinstance(entries, list) else []:
        changes = entry.get("changes") if isinstance(entry, dict) else None
        for change in changes if isinstance(changes, list) else []:
            value = change.get("value") if isinstance(change, dict) else None
            statuses = value.get("statuses") if isinstance(value, dict) else None
            for item in statuses if isinstance(statuses, list) else []:
                if isinstance(item, dict):
                    receipts.append(
                        (
                            str(item.get("id") or "").strip(),
                            str(item.get("status") or "").strip().lower(),
                            _format_webhook_errors(item.get("errors")),
                        )
                    )
    return receipts


def process_whatsapp_webhook_payload(
    payload: dict[str, Any],
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> dict[str, int]:
    """Update reminder delivery status and failures from Meta Cloud API webhook callbacks."""
    processed = 0
    updated = 0
    failed_updates = 0

    entries = payload.get("entry") if isinstance(payload, dict) else None
    if not isinstance(entries, list):
        return {"processed": 0, "updated": 0, "failed_updates": 0}

    with session_factory() as session:
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            changes = entry.get("changes")
            if not isinstance(changes, list):
                continue
            for change in changes:
                if not isinstance(change, dict):
                    continue
                value = change.get("value")
                if not isinstance(value, dict):
                    continue
                statuses = value.get("statuses")
                if not isinstance(statuses, list):
                    continue
                for status_event in statuses:
                    if not isinstance(status_event, dict):
                        continue
                    message_id = str(status_event.get("id") or "").strip()
                    delivery_state = str(status_event.get("status") or "").strip().lower()
                    if not message_id or not delivery_state:
                        continue
                    processed += 1

                    reminder = (
                        session.query(Reminder)
                        .filter(Reminder.whatsapp_message_id == message_id)
                        .first()
                    )
                    if reminder is None or (company_id is not None and reminder.company_id != company_id):
                        continue

                    reminder.delivery_status = delivery_state
                    if delivery_state == "failed":
                        reason = _format_webhook_errors(status_event.get("errors"))
                        reminder.status = "failed"
                        reminder.failure_reason = (
                            reason
                            or "WhatsApp reported async delivery failure (check 24h reply window or allowed test recipients)."
                        )
                        failed_updates += 1
                    elif delivery_state in {"delivered", "read"}:
                        reminder.failure_reason = None
                    updated += 1

        if updated > 0:
            session.commit()

    return {
        "processed": processed,
        "updated": updated,
        "failed_updates": failed_updates,
    }


def process_green_api_webhook_payload(
    payload: dict[str, Any],
    session_factory: Callable[[], Session] = SessionLocal,
    company_id: str | None = None,
) -> dict[str, int]:
    """Update reminder delivery status and failures from Green-API outgoing webhooks."""
    if not isinstance(payload, dict):
        return {"processed": 0, "updated": 0, "failed_updates": 0, "quota_exceeded": 0}

    event_type = str(payload.get("typeWebhook") or "").strip()
    if event_type == "quotaExceeded":
        return {"processed": 1, "updated": 0, "failed_updates": 0, "quota_exceeded": 1}

    if event_type != "outgoingMessageStatus":
        return {"processed": 0, "updated": 0, "failed_updates": 0, "quota_exceeded": 0}

    message_id = str(payload.get("idMessage") or "").strip()
    delivery_state = str(payload.get("status") or "").strip().lower()
    if not message_id or not delivery_state:
        return {"processed": 0, "updated": 0, "failed_updates": 0, "quota_exceeded": 0}

    failed_updates = 0
    updated = 0
    with session_factory() as session:
        reminder = (
            session.query(Reminder)
            .filter(Reminder.whatsapp_message_id == message_id)
            .first()
        )
        if reminder is not None and (company_id is None or reminder.company_id == company_id):
            reminder.delivery_status = delivery_state
            if delivery_state in {"failed", "noaccount", "notingroup"}:
                reminder.status = "failed"
                reminder.failure_reason = (
                    f"Green-API reported delivery failure ({delivery_state})."
                )
                failed_updates = 1
            elif delivery_state in {"delivered", "read"}:
                reminder.failure_reason = None
            session.commit()
            updated = 1

    return {
        "processed": 1,
        "updated": updated,
        "failed_updates": failed_updates,
        "quota_exceeded": 0,
    }
