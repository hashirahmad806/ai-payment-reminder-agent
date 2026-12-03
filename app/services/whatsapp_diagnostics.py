from typing import Any

from app.config.settings import WhatsAppSettings, get_whatsapp_settings
from app.integrations.whatsapp.client import WhatsAppAPIError, WhatsAppClient


def format_meta_blocker_summary(diagnostics: dict[str, Any]) -> str:
    """Format Meta Cloud API account blockers into a concise actionable error string."""
    blockers = diagnostics.get("blockers")
    if isinstance(blockers, list) and blockers:
        parts: list[str] = []
        for entry in blockers:
            if not isinstance(entry, dict):
                continue
            code = entry.get("error_code")
            msg = str(entry.get("message") or "Meta blocked outbound delivery").strip()
            solution = str(entry.get("solution") or "").strip()
            prefix = f"Meta {code}: " if code is not None else "Meta: "
            text = f"{prefix}{msg}"
            if solution and solution not in text:
                text = f"{text} Solution: {solution}"
            parts.append(text)
        if parts:
            return "Meta Cloud API blocked outbound delivery — " + " | ".join(parts)
    return "Meta Cloud API reports can_send_message=BLOCKED on this WhatsApp Business Account."


def get_whatsapp_diagnostics(
    *,
    client: WhatsAppClient | None = None,
    settings: WhatsAppSettings | None = None,
    include_live_check: bool = True,
    include_templates: bool = True,
) -> dict[str, Any]:
    """Combine local WhatsApp env settings with live Meta Cloud API health diagnostics."""
    resolved_settings = (
        client.settings
        if client is not None
        else (settings or get_whatsapp_settings(require_configured=False))
    )
    webhook_verify_set = bool(resolved_settings.webhook_verify_token.strip())
    app_secret_set = bool(resolved_settings.app_secret.get_secret_value().strip())
    default_template = resolved_settings.default_template_name.strip()
    default_language = resolved_settings.default_template_language.strip() or "en_US"

    report: dict[str, Any] = {
        "configured": resolved_settings.is_configured,
        "api_version": resolved_settings.api_version,
        "phone_number_id": resolved_settings.phone_number_id.strip() or None,
        "display_phone_number": None,
        "verified_name": None,
        "is_test_number": False,
        "account_mode": None,
        "quality_rating": None,
        "waba_id": None,
        "app_id": None,
        "can_send_message": "UNCONFIGURED" if not resolved_settings.is_configured else "UNKNOWN",
        "webhook_verify_token_set": webhook_verify_set,
        "webhook_app_secret_set": app_secret_set,
        "meta_webhook_subscribed": None,
        "webhook_configured": False,
        "default_template_name": default_template or None,
        "default_template_language": default_language,
        "blockers": [],
        "warnings": [],
        "templates": [],
        "ready_for_live_delivery": False,
        "live_check_error": None,
    }

    if not default_template:
        report["warnings"].append(
            {
                "entity_type": "CONFIG",
                "error_code": None,
                "message": (
                    "WHATSAPP_DEFAULT_TEMPLATE_NAME is not set. Without an explicit Meta template, "
                    "dispatches fall back to free-form text, which Meta drops (error 131047) unless "
                    "the customer replied within 24 hours."
                ),
                "solution": "Select an approved Meta template before sending or set WHATSAPP_DEFAULT_TEMPLATE_NAME.",
            }
        )

    if not webhook_verify_set:
        report["warnings"].append(
            {
                "entity_type": "CONFIG",
                "error_code": None,
                "message": (
                    "WHATSAPP_WEBHOOK_VERIFY_TOKEN is not set on this backend, so Meta delivery webhooks "
                    "(delivered / read / failed errors 131047, 131030, 141006) cannot be verified."
                ),
                "solution": "Set WHATSAPP_WEBHOOK_VERIFY_TOKEN and subscribe Meta App Webhooks to /webhooks/whatsapp.",
            }
        )

    if not resolved_settings.is_configured:
        report["blockers"].append(
            {
                "entity_type": "CONFIG",
                "error_code": None,
                "message": "WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing.",
                "solution": "Configure WhatsApp Cloud API credentials in environment variables.",
            }
        )
        return report

    if not include_live_check:
        report["webhook_configured"] = webhook_verify_set
        return report

    active_client = client or WhatsAppClient(settings=resolved_settings)
    try:
        live = active_client.fetch_account_diagnostics(include_templates=include_templates)
    except WhatsAppAPIError as exc:
        report["live_check_error"] = str(exc)
        report["webhook_configured"] = webhook_verify_set
        if exc.status_code in {401, 403}:
            report["can_send_message"] = "BLOCKED"
            error_code: int | str | None = exc.status_code
            if isinstance(exc.details, dict) and isinstance(exc.details.get("error"), dict):
                raw_code = exc.details["error"].get("code")
                if isinstance(raw_code, int):
                    error_code = raw_code
            report["blockers"].append(
                {
                    "entity_type": "AUTH",
                    "error_code": error_code,
                    "message": str(exc),
                    "solution": (
                        "Check your Facebook account security / System User session, generate a new System User token "
                        "(or 24h API Setup token), and update WHATSAPP_ACCESS_TOKEN in .env and Render Environment."
                    ),
                }
            )
        return report

    report.update(
        {
            "display_phone_number": live.get("display_phone_number") or None,
            "verified_name": live.get("verified_name") or None,
            "is_test_number": bool(live.get("is_test_number")),
            "account_mode": live.get("account_mode"),
            "quality_rating": live.get("quality_rating"),
            "waba_id": live.get("waba_id"),
            "app_id": live.get("app_id"),
            "can_send_message": live.get("can_send_message") or "UNKNOWN",
            "meta_webhook_subscribed": live.get("meta_webhook_subscribed"),
            "templates": live.get("templates") or [],
        }
    )

    report["blockers"] = [
        *report["blockers"],
        *(live.get("blockers") or []),
    ]
    report["warnings"] = [
        *report["warnings"],
        *(live.get("warnings") or []),
    ]

    if report["is_test_number"]:
        report["warnings"].append(
            {
                "entity_type": "PHONE_NUMBER",
                "error_code": 131030,
                "message": (
                    f"Connected sender {report['display_phone_number'] or ''} is a Meta Test Number. "
                    "Meta silently drops messages to recipients not OTP-verified in Meta API Setup."
                ),
                "solution": "Add and verify recipient numbers under Meta App Dashboard -> WhatsApp -> API Setup -> Manage phone number list.",
            }
        )

    meta_sub = report["meta_webhook_subscribed"]
    report["webhook_configured"] = bool(webhook_verify_set and (meta_sub is not False))
    report["ready_for_live_delivery"] = (
        report["configured"]
        and report["can_send_message"] != "BLOCKED"
        and len(report["blockers"]) == 0
    )
    return report
