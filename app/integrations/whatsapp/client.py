from collections.abc import Mapping, Sequence
import re
from typing import Any

import httpx

from app.config.settings import WhatsAppSettings, get_whatsapp_settings, normalize_api_version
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


def _parse_template_metadata(raw: dict[str, Any]) -> dict[str, Any]:
    """Summarize Meta template schema (positional vs named body parameters)."""
    components = raw.get("components")
    components_list = components if isinstance(components, list) else []

    param_style = "none"
    param_names: list[str] = []
    positional_count = 0
    has_media_header = False

    for comp in components_list:
        if not isinstance(comp, dict):
            continue
        comp_type = str(comp.get("type") or "").upper()
        if comp_type == "HEADER" and str(comp.get("format") or "").upper() in {
            "IMAGE",
            "VIDEO",
            "DOCUMENT",
        }:
            has_media_header = True
        elif comp_type == "BODY":
            body_text = str(comp.get("text") or "")
            example = comp.get("example")
            named_examples = (
                example.get("body_text_named_params")
                if isinstance(example, dict)
                else None
            )
            if isinstance(named_examples, list) and named_examples:
                param_style = "named"
                param_names = [
                    str(item.get("param_name") or "").strip()
                    for item in named_examples
                    if isinstance(item, dict) and item.get("param_name")
                ]
            else:
                named_tokens = re.findall(r"\{\{([a-zA-Z_][a-zA-Z0-9_]*)\}\}", body_text)
                pos_tokens = re.findall(r"\{\{(\d+)\}\}", body_text)
                if named_tokens:
                    param_style = "named"
                    param_names = list(dict.fromkeys(named_tokens))
                elif pos_tokens:
                    param_style = "positional"
                    positional_count = len(set(pos_tokens))
        elif comp_type == "CAROUSEL":
            has_media_header = True

    return {
        "name": str(raw.get("name") or ""),
        "language": str(raw.get("language") or "en_US"),
        "category": str(raw.get("category") or "UNKNOWN"),
        "status": str(raw.get("status") or "UNKNOWN"),
        "param_style": param_style,
        "param_names": param_names,
        "positional_count": positional_count,
        "has_media_header": has_media_header,
    }


class WhatsAppClient:
    """HTTP client for sending and diagnosing WhatsApp messages via Meta Cloud API."""

    provider_name = "meta"

    def __init__(
        self,
        settings: WhatsAppSettings | None = None,
        http_client: httpx.Client | None = None,
        timeout: float = 15.0,
        check_health_before_send: bool | None = None,
    ) -> None:
        self.settings = settings or get_whatsapp_settings(require_configured=True)
        if not self.settings.is_configured:
            raise ValueError(
                "WhatsApp settings must define WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID."
            )
        self._http_client = http_client
        self._timeout = timeout
        # Perform live Meta health_status preflight by default; skip automatically on mocked transports unless opted in.
        self.check_health_before_send = (
            (http_client is None)
            if check_health_before_send is None
            else bool(check_health_before_send)
        )

    def _headers(self) -> dict[str, str]:
        token = self.settings.access_token.get_secret_value().strip()
        return {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }

    def _request_json(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, str] | None = None,
        json_payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Execute a Graph API HTTP request using shared transport/timeout/error handling."""
        try:
            if self._http_client is not None:
                response = self._http_client.request(
                    method,
                    url,
                    headers=self._headers(),
                    params=params,
                    json=json_payload,
                    timeout=self._timeout,
                )
            else:
                with httpx.Client(timeout=self._timeout) as client:
                    response = client.request(
                        method,
                        url,
                        headers=self._headers(),
                        params=params,
                        json=json_payload,
                    )
        except httpx.HTTPError as exc:
            raise WhatsAppAPIError(f"WhatsApp network error: {exc}") from exc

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

        return data if isinstance(data, dict) else {}

    def _graph_url(self, object_id: str, edge: str = "") -> str:
        version = normalize_api_version(self.settings.api_version)
        suffix = f"/{edge.lstrip('/')}" if edge else ""
        return f"https://graph.facebook.com/{version}/{object_id.strip()}{suffix}"

    def _post_payload(self, payload: dict[str, Any]) -> WhatsAppSendResult:
        """Send a prepared payload to Meta Graph API and parse the response."""
        data = self._request_json(
            "POST",
            self.settings.messages_url,
            json_payload=payload,
        )

        messages = data.get("messages") if isinstance(data, dict) else None
        message_id = None
        if isinstance(messages, list) and messages and isinstance(messages[0], dict):
            message_id = messages[0].get("id")

        return WhatsAppSendResult(
            success=True,
            recipient=str(payload["to"]),
            message_id=message_id,
            raw_response=data,
        )

    def fetch_account_diagnostics(self, include_templates: bool = True) -> dict[str, Any]:
        """Inspect live Meta Cloud API phone number health_status, WABA blockers, and templates."""
        phone_data = self._request_json(
            "GET",
            self._graph_url(self.settings.phone_number_id),
            params={
                "fields": (
                    "id,display_phone_number,verified_name,status,"
                    "code_verification_status,quality_rating,account_mode,health_status"
                )
            },
        )

        health_status = (
            phone_data.get("health_status")
            if isinstance(phone_data.get("health_status"), dict)
            else {}
        )
        can_send = str(health_status.get("can_send_message") or "UNKNOWN").upper()
        verified_name = str(phone_data.get("verified_name") or "")
        is_test_number = verified_name.strip().lower() == "test number"

        entities = (
            health_status.get("entities")
            if isinstance(health_status.get("entities"), list)
            else []
        )

        waba_id: str | None = None
        app_id: str | None = None
        blockers: list[dict[str, Any]] = []
        warnings: list[dict[str, Any]] = []
        meta_webhook_subscribed: bool | None = None

        for entity in entities:
            if not isinstance(entity, dict):
                continue
            entity_type = str(entity.get("entity_type") or "").upper()
            entity_id = str(entity.get("id") or "")
            entity_can_send = str(entity.get("can_send_message") or "").upper()

            if entity_type == "WABA" and entity_id:
                waba_id = entity_id
            elif entity_type == "APP" and entity_id:
                app_id = entity_id

            additional_info = entity.get("additional_info")
            if isinstance(additional_info, list):
                for note in additional_info:
                    note_str = str(note).strip()
                    if not note_str:
                        continue
                    if "not subscribed" in note_str.lower() and "webhook" in note_str.lower():
                        meta_webhook_subscribed = False
                    warnings.append(
                        {
                            "entity_type": entity_type or "UNKNOWN",
                            "error_code": None,
                            "message": note_str,
                            "solution": (
                                "Subscribe your Meta App webhook to the 'messages' field pointing to /webhooks/whatsapp."
                            ),
                        }
                    )

            entity_errors = entity.get("errors")
            if isinstance(entity_errors, list):
                for err in entity_errors:
                    if not isinstance(err, dict):
                        continue
                    err_code = err.get("error_code")
                    # Ignore SIP calling errors because payment reminders are text/template messages.
                    if err_code in {138024, 138025}:
                        continue
                    entry = {
                        "entity_type": entity_type or "UNKNOWN",
                        "error_code": err_code,
                        "message": str(
                            err.get("error_description") or "Meta account restriction"
                        ),
                        "solution": str(err.get("possible_solution") or "").strip(),
                    }
                    if entity_can_send == "BLOCKED":
                        blockers.append(entry)
                    else:
                        warnings.append(entry)

        templates: list[dict[str, Any]] = []
        if include_templates and waba_id:
            try:
                tpl_data = self._request_json(
                    "GET",
                    self._graph_url(waba_id, "message_templates"),
                    params={"fields": "name,status,category,language,components"},
                )
                raw_templates = tpl_data.get("data")
                if isinstance(raw_templates, list):
                    for tpl in raw_templates:
                        if isinstance(tpl, dict) and str(tpl.get("status") or "").upper() == "APPROVED":
                            templates.append(_parse_template_metadata(tpl))
            except WhatsAppAPIError:
                pass

            if meta_webhook_subscribed is None and app_id:
                try:
                    sub_data = self._request_json(
                        "GET",
                        self._graph_url(waba_id, "subscribed_apps"),
                    )
                    subs = sub_data.get("data") if isinstance(sub_data, dict) else None
                    if isinstance(subs, list):
                        meta_webhook_subscribed = any(
                            isinstance(s, dict)
                            and isinstance(s.get("whatsapp_business_api_data"), dict)
                            and str(s["whatsapp_business_api_data"].get("id") or "") == app_id
                            for s in subs
                        )
                except WhatsAppAPIError:
                    pass

        return {
            "phone_number_id": str(phone_data.get("id") or self.settings.phone_number_id),
            "display_phone_number": str(phone_data.get("display_phone_number") or ""),
            "verified_name": verified_name,
            "status": str(phone_data.get("status") or "UNKNOWN"),
            "account_mode": str(phone_data.get("account_mode") or "UNKNOWN"),
            "quality_rating": str(phone_data.get("quality_rating") or "UNKNOWN"),
            "is_test_number": is_test_number,
            "waba_id": waba_id,
            "app_id": app_id,
            "can_send_message": can_send,
            "meta_webhook_subscribed": meta_webhook_subscribed,
            "blockers": blockers,
            "warnings": warnings,
            "templates": templates,
        }

    def send_text_message(self, recipient_phone: str, body: str) -> WhatsAppSendResult:
        """Send a freeform text message via WhatsApp Cloud API."""
        payload = build_text_message_payload(recipient_phone, body)
        return self._post_payload(payload)

    def send_template_message(
        self,
        recipient_phone: str,
        template_name: str,
        language_code: str = "en_US",
        body_parameters: Sequence[str] | Mapping[str, str] | None = None,
    ) -> WhatsAppSendResult:
        """Send a pre-approved Meta WhatsApp template message."""
        payload = build_template_message_payload(
            recipient_phone=recipient_phone,
            template_name=template_name,
            language_code=language_code,
            body_parameters=body_parameters,
        )
        return self._post_payload(payload)
