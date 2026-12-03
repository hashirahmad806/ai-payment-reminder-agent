from collections.abc import Mapping, Sequence
from typing import Any

import httpx

from app.config.settings import GreenAPISettings, get_green_api_settings
from app.integrations.whatsapp.client import WhatsAppAPIError
from app.integrations.whatsapp.templates import normalize_whatsapp_phone
from app.schemas.reminder import WhatsAppSendResult


class GreenAPIClient:
    """HTTP client for sending and diagnosing WhatsApp messages via Green-API."""

    provider_name = "green_api"

    def __init__(
        self,
        settings: GreenAPISettings | None = None,
        http_client: httpx.Client | None = None,
        timeout: float = 15.0,
        check_health_before_send: bool | None = None,
    ) -> None:
        self.settings = settings or get_green_api_settings(require_configured=True)
        if not self.settings.is_configured:
            raise ValueError(
                "Green-API settings must define GREEN_API_ID_INSTANCE and GREEN_API_TOKEN_INSTANCE."
            )
        self._http_client = http_client
        self._timeout = timeout
        self.check_health_before_send = (
            (http_client is None)
            if check_health_before_send is None
            else bool(check_health_before_send)
        )

    def _sanitize(self, text: str) -> str:
        token = self.settings.api_token_instance.get_secret_value().strip()
        return text.replace(token, "***") if token else text

    def _request_json(
        self,
        method: str,
        method_name: str,
        *,
        json_payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Execute a Green-API REST call while scrubbing secrets from any error text."""
        url = self.settings.endpoint(method_name)
        try:
            if self._http_client is not None:
                response = self._http_client.request(
                    method,
                    url,
                    json=json_payload,
                    timeout=self._timeout,
                )
            else:
                with httpx.Client(timeout=self._timeout) as client:
                    response = client.request(method, url, json=json_payload)
        except httpx.HTTPError as exc:
            raise WhatsAppAPIError(
                f"Green-API network error: {self._sanitize(str(exc))}"
            ) from exc

        try:
            data: dict[str, Any] = response.json()
        except ValueError:
            data = {"raw_text": response.text}

        if response.is_error:
            if response.status_code == 466:
                raise WhatsAppAPIError(
                    "Green-API quota exceeded (466): Free Developer plan allows up to 3 unique "
                    "recipient chats/month. Send to one of your 3 existing test chats or upgrade your Green-API tariff.",
                    status_code=466,
                    details=data,
                )
            raw_msg = ""
            if isinstance(data, dict):
                raw_msg = str(
                    data.get("message")
                    or data.get("description")
                    or data.get("raw_text")
                    or ""
                ).strip()
            msg = raw_msg or response.reason_phrase or "Request failed"
            raise WhatsAppAPIError(
                f"Green-API error ({response.status_code}): {self._sanitize(msg)}",
                status_code=response.status_code,
                details=data,
            )

        return data if isinstance(data, dict) else {}

    def fetch_account_diagnostics(self, include_templates: bool = False) -> dict[str, Any]:
        """Inspect Green-API authorization state, linked WhatsApp number, and webhook settings."""
        _ = include_templates
        state_data = self._request_json("GET", "getStateInstance")
        state = str(state_data.get("stateInstance") or "unknown").strip()
        normalized_state = state.lower()

        wa_phone: str | None = None
        webhook_url: str = ""
        outgoing_webhook_enabled = False

        try:
            wa_data = self._request_json("GET", "getWaSettings")
            raw_phone = str(wa_data.get("phone") or "").strip()
            if raw_phone:
                wa_phone = f"+{raw_phone}" if not raw_phone.startswith("+") else raw_phone
        except WhatsAppAPIError:
            pass

        try:
            cfg = self._request_json("GET", "getSettings")
            if not wa_phone:
                wid = str(cfg.get("wid") or "").split("@", 1)[0].strip()
                if wid:
                    wa_phone = f"+{wid}" if not wid.startswith("+") else wid
            webhook_url = str(cfg.get("webhookUrl") or "").strip()
            outgoing_webhook_enabled = (
                str(cfg.get("outgoingMessageWebhook") or "").lower() == "yes"
                or str(cfg.get("outgoingWebhook") or "").lower() == "yes"
            )
        except WhatsAppAPIError:
            pass

        is_authorized = normalized_state == "authorized"
        can_send = "AVAILABLE" if is_authorized else "BLOCKED"
        blockers: list[dict[str, Any]] = []
        warnings: list[dict[str, Any]] = []

        if not is_authorized:
            blockers.append(
                {
                    "entity_type": "GREEN_API",
                    "error_code": None,
                    "message": f"Green-API instance {self.settings.id_instance} is in '{state}' state.",
                    "solution": "Open Green-API Console -> QR / Account and re-authorize WhatsApp.",
                }
            )

        if not webhook_url or not outgoing_webhook_enabled:
            warnings.append(
                {
                    "entity_type": "WEBHOOK",
                    "error_code": None,
                    "message": (
                        "Green-API outgoing webhook is not configured (status updates rely on webhook delivery to /webhooks/green-api)."
                    ),
                    "solution": (
                        "In Green-API Settings, enable outgoingMessageWebhook and point webhookUrl to /webhooks/green-api."
                    ),
                }
            )

        return {
            "provider": "green_api",
            "phone_number_id": self.settings.id_instance.strip(),
            "display_phone_number": wa_phone or "",
            "verified_name": f"Green-API #{self.settings.id_instance.strip()}",
            "status": state.upper(),
            "account_mode": state.upper(),
            "quality_rating": "GREEN" if is_authorized else "UNKNOWN",
            "is_test_number": False,
            "waba_id": None,
            "app_id": self.settings.id_instance.strip(),
            "can_send_message": can_send,
            "meta_webhook_subscribed": bool(webhook_url and outgoing_webhook_enabled),
            "blockers": blockers,
            "warnings": warnings,
            "templates": [],
        }

    def send_text_message(self, recipient_phone: str, body: str) -> WhatsAppSendResult:
        """Send a WhatsApp text message via Green-API sendMessage endpoint."""
        text_body = body.strip() if body else ""
        if not text_body:
            raise ValueError("Message content is empty.")

        digits = normalize_whatsapp_phone(recipient_phone)
        data = self._request_json(
            "POST",
            "sendMessage",
            json_payload={"chatId": f"{digits}@c.us", "message": text_body},
        )
        message_id = str(data.get("idMessage") or "").strip() or None
        return WhatsAppSendResult(
            success=True,
            recipient=digits,
            message_id=message_id,
            raw_response=data,
        )

    def send_template_message(
        self,
        recipient_phone: str,
        template_name: str,
        language_code: str = "en_US",
        body_parameters: Sequence[str] | Mapping[str, str] | None = None,
    ) -> WhatsAppSendResult:
        """Send plain text on Green-API (custom templates are not required by Green-API)."""
        _ = (template_name, language_code)
        if isinstance(body_parameters, Mapping):
            body_text = " | ".join(f"{k}: {v}" for k, v in body_parameters.items())
        elif body_parameters:
            body_text = " | ".join(str(v) for v in body_parameters)
        else:
            body_text = "Payment reminder notification."
        return self.send_text_message(recipient_phone, body_text)
