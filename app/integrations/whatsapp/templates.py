from collections.abc import Mapping, Sequence
import re
from typing import Any


def normalize_whatsapp_phone(phone: str) -> str:
    """Normalize a phone number to digits-only international format for Meta Cloud API."""
    if not phone or not str(phone).strip():
        raise ValueError("Customer phone number is missing.")

    digits = re.sub(r"[\s\-()]+", "", str(phone).strip())
    if digits.startswith("+"):
        digits = digits[1:]
    if digits.startswith("00"):
        digits = digits[2:]

    # Convert local Pakistani mobile numbers (03xxxxxxxxx) to 923xxxxxxxxx
    if re.fullmatch(r"03\d{9}", digits):
        digits = f"92{digits[1:]}"

    if not re.fullmatch(r"\d{7,15}", digits):
        raise ValueError(f"Invalid WhatsApp recipient phone number: {phone!r}")

    return digits


def build_text_message_payload(recipient_phone: str, body: str) -> dict[str, Any]:
    """Build a Meta WhatsApp Cloud API text message payload."""
    text_body = body.strip() if body else ""
    if not text_body:
        raise ValueError("Message content is empty.")

    return {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": normalize_whatsapp_phone(recipient_phone),
        "type": "text",
        "text": {
            "preview_url": False,
            "body": text_body,
        },
    }


def build_template_message_payload(
    recipient_phone: str,
    template_name: str,
    language_code: str = "en_US",
    body_parameters: Sequence[str] | Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Build a Meta WhatsApp Cloud API template message payload (positional or named)."""
    cleaned_template = template_name.strip() if template_name else ""
    if not cleaned_template:
        raise ValueError("Template name is required.")

    template_block: dict[str, Any] = {
        "name": cleaned_template,
        "language": {"code": language_code.strip() or "en_US"},
    }

    if body_parameters:
        if isinstance(body_parameters, Mapping):
            params = [
                {
                    "type": "text",
                    "parameter_name": str(key),
                    "text": str(value),
                }
                for key, value in body_parameters.items()
            ]
        else:
            params = [
                {"type": "text", "text": str(value)}
                for value in body_parameters
            ]
        if params:
            template_block["components"] = [
                {
                    "type": "body",
                    "parameters": params,
                }
            ]

    return {
        "messaging_product": "whatsapp",
        "to": normalize_whatsapp_phone(recipient_phone),
        "type": "template",
        "template": template_block,
    }
