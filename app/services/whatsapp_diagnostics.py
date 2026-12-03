from typing import Any

from app.config.settings import (
    WhatsAppSettings,
    get_green_api_settings,
    get_whatsapp_provider,
    get_whatsapp_settings,
)
from app.integrations.whatsapp.client import WhatsAppAPIError, WhatsAppClient
from app.integrations.whatsapp.green_api import GreenAPIClient


def format_meta_blocker_summary(diagnostics: dict[str, Any]) -> str:
    """Format active provider account blockers into a concise actionable error string."""
    provider = str(diagnostics.get("provider") or "meta")
    label = "Green-API" if provider == "green_api" else "Meta Cloud API"
    blockers = diagnostics.get("blockers")
    if isinstance(blockers, list) and blockers:
        parts: list[str] = []
        for entry in blockers:
            if not isinstance(entry, dict):
                continue
            code = entry.get("error_code")
            msg = str(entry.get("message") or f"{label} blocked outbound delivery").strip()
            solution = str(entry.get("solution") or "").strip()
            prefix = f"Meta {code}: " if (code is not None and provider == "meta") else ""
            text = f"{prefix}{msg}"
            if solution and solution not in text:
                text = f"{text} Solution: {solution}"
            parts.append(text)
        if parts:
            return f"{label} blocked outbound delivery — " + " | ".join(parts)
    return f"{label} reports can_send_message=BLOCKED on this WhatsApp account."


def _get_green_api_diagnostics(
    *,
    client: GreenAPIClient | None = None,
    include_live_check: bool = True,
) -> dict[str, Any]:
    green_settings = (
        client.settings
        if client is not None
        else get_green_api_settings(require_configured=False)
    )
    webhook_token_set = bool(green_settings.webhook_token.get_secret_value().strip())

    report: dict[str, Any] = {
        "provider": "green_api",
        "configured": green_settings.is_configured,
        "api_version": "green-api",
        "phone_number_id": green_settings.id_instance.strip() or None,
        "display_phone_number": None,
        "verified_name": None,
        "is_test_number": False,
        "account_mode": None,
        "quality_rating": None,
        "waba_id": None,
        "app_id": green_settings.id_instance.strip() or None,
        "can_send_message": "UNCONFIGURED" if not green_settings.is_configured else "UNKNOWN",
        "webhook_verify_token_set": webhook_token_set,
        "webhook_app_secret_set": False,
        "meta_webhook_subscribed": None,
        "webhook_configured": webhook_token_set,
        "default_template_name": None,
        "default_template_language": "en_US",
        "blockers": [],
        "warnings": [
            {
                "entity_type": "PLAN_QUOTA",
                "error_code": None,
                "message": (
                    "Green-API free Developer plan supports up to 3 unique recipient chats/month "
                    "(sending to a 4th chat returns HTTP 466 Quota Exceeded)."
                ),
                "solution": "Test against up to 3 recipient numbers or upgrade on Green-API Console.",
            }
        ],
        "templates": [],
        "ready_for_live_delivery": False,
        "live_check_error": None,
    }

    if not green_settings.is_configured:
        report["blockers"].append(
            {
                "entity_type": "CONFIG",
                "error_code": None,
                "message": "GREEN_API_ID_INSTANCE or GREEN_API_TOKEN_INSTANCE is missing.",
                "solution": "Configure Green-API instance credentials in .env / Render Environment.",
            }
        )
        return report

    if not include_live_check:
        report["ready_for_live_delivery"] = True
        return report

    active_client = client or GreenAPIClient(settings=green_settings)
    try:
        live = active_client.fetch_account_diagnostics(include_templates=False)
    except WhatsAppAPIError as exc:
        report["live_check_error"] = str(exc)
        if exc.status_code in {401, 403}:
            report["can_send_message"] = "BLOCKED"
            report["blockers"].append(
                {
                    "entity_type": "AUTH",
                    "error_code": exc.status_code,
                    "message": str(exc),
                    "solution": "Verify GREEN_API_URL, GREEN_API_ID_INSTANCE, and GREEN_API_TOKEN_INSTANCE.",
                }
            )
        return report

    report.update(
        {
            "display_phone_number": live.get("display_phone_number") or None,
            "verified_name": live.get("verified_name") or None,
            "account_mode": live.get("account_mode"),
            "quality_rating": live.get("quality_rating"),
            "can_send_message": live.get("can_send_message") or "UNKNOWN",
            "meta_webhook_subscribed": live.get("meta_webhook_subscribed"),
            "webhook_configured": bool(live.get("meta_webhook_subscribed")),
        }
    )
    report["blockers"] = [*report["blockers"], *(live.get("blockers") or [])]
    report["warnings"] = [*report["warnings"], *(live.get("warnings") or [])]
    report["ready_for_live_delivery"] = (
        report["configured"]
        and report["can_send_message"] == "AVAILABLE"
        and len(report["blockers"]) == 0
    )
    return report


def get_whatsapp_diagnostics(
    *,
    client: WhatsAppClient | GreenAPIClient | None = None,
    settings: WhatsAppSettings | None = None,
    include_live_check: bool = True,
    include_templates: bool = True,
) -> dict[str, Any]:
    """Combine active WhatsApp provider settings with live health diagnostics."""
    if isinstance(client, GreenAPIClient) or (
        client is None and settings is None and get_whatsapp_provider() == "green_api"
    ):
        return _get_green_api_diagnostics(
            client=client if isinstance(client, GreenAPIClient) else None,
            include_live_check=include_live_check,
        )

    resolved_settings = (
        client.settings
        if isinstance(client, WhatsAppClient)
        else (settings or get_whatsapp_settings(require_configured=False))
    )
    webhook_verify_set = bool(resolved_settings.webhook_verify_token.strip())
    app_secret_set = bool(resolved_settings.app_secret.get_secret_value().strip())
    default_template = resolved_settings.default_template_name.strip()
    default_language = resolved_settings.default_template_language.strip() or "en_US"

    report: dict[str, Any] = {
        "provider": "meta",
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

    active_client = (
        client
        if isinstance(client, WhatsAppClient)
        else WhatsAppClient(settings=resolved_settings)
    )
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
