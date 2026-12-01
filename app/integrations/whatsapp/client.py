from typing import Any

import httpx

from app.config.settings import WhatsAppSettings, get_whatsapp_settings
from app.integrations.whatsapp.templates import (
    build_template_message_payload,
    build_text_message_payload,
)
from app.schemas.reminder import WhatsAppSendResult


class WhatsAppAPIError(RuntimeError):
    """Raised when the Meta WhatsApp Cloud API returns an error or cannot be reached."""

    def __init__(
        self,
        message: str,
        status_code: int | None = None,
        details: dict[str, Any] | str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.details = details


class WhatsAppClient:
    """HTTP client for sending WhatsApp messages via Meta Cloud API."""

    def __init__(
        self,
        settings: WhatsAppSettings | None = None,
        http_client: httpx.Client | None = None,
        timeout: float = 15.0,
    ) -> None:
        self.settings = settings or get_whatsapp_settings(require_configured=True)
        if not self.settings.is_configured:
            raise ValueError(
                "WhatsApp settings must define WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID."
            )
        self._http_client = http_client
        self._timeout = timeout

    def _headers(self) -> dict[str, str]:
        token = self.settings.access_token.get_secret_value().strip()
        return {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }

    def _post_payload(self, payload: dict[str, Any]) -> WhatsAppSendResult:
        """Send a prepared payload to Meta Graph API and parse the response."""
        try:
            if self._http_client is not None:
                response = self._http_client.post(
                    self.settings.messages_url,
                    headers=self._headers(),
                    json=payload,
                    timeout=self._timeout,
                )
            else:
                with httpx.Client(timeout=self._timeout) as client:
                    response = client.post(
                        self.settings.messages_url,
                        headers=self._headers(),
                        json=payload,
                    )
        except httpx.HTTPError as exc:
            raise WhatsAppAPIError(
                f"WhatsApp network error: {exc}",
            ) from exc

        try:
            data: dict[str, Any] = response.json()
        except ValueError:
            data = {"raw_text": response.text}

        if response.is_error:
            error_info = data.get("error") if isinstance(data, dict) else None
            if isinstance(error_info, dict):
                error_msg = error_info.get("message") or response.reason_phrase
            else:
                error_msg = response.text or response.reason_phrase
            raise WhatsAppAPIError(
                f"WhatsApp API error ({response.status_code}): {error_msg}",
                status_code=response.status_code,
                details=data,
            )

        messages = data.get("messages") if isinstance(data, dict) else None
        message_id = None
        if isinstance(messages, list) and messages and isinstance(messages[0], dict):
            message_id = messages[0].get("id")

        return WhatsAppSendResult(
            success=True,
            recipient=str(payload["to"]),
            message_id=message_id,
            raw_response=data if isinstance(data, dict) else {},
        )

    def send_text_message(self, recipient_phone: str, body: str) -> WhatsAppSendResult:
        """Send a freeform text message via WhatsApp Cloud API."""
        payload = build_text_message_payload(recipient_phone, body)
        return self._post_payload(payload)

    def send_template_message(
        self,
        recipient_phone: str,
        template_name: str,
        language_code: str = "en_US",
        body_parameters: list[str] | None = None,
    ) -> WhatsAppSendResult:
        """Send a pre-approved Meta WhatsApp template message."""
        payload = build_template_message_payload(
            recipient_phone=recipient_phone,
            template_name=template_name,
            language_code=language_code,
            body_parameters=body_parameters,
        )
        return self._post_payload(payload)
