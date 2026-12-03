from app.config.settings import get_whatsapp_provider
from app.integrations.whatsapp.client import WhatsAppAPIError, WhatsAppClient
from app.integrations.whatsapp.green_api import GreenAPIClient
from app.integrations.whatsapp.templates import (
    build_template_message_payload,
    build_text_message_payload,
    normalize_whatsapp_phone,
)


def get_active_whatsapp_client() -> WhatsAppClient | GreenAPIClient:
    """Instantiate the configured active WhatsApp client ('meta' or 'green_api')."""
    if get_whatsapp_provider() == "green_api":
        return GreenAPIClient()
    return WhatsAppClient()


__all__ = [
    "GreenAPIClient",
    "WhatsAppAPIError",
    "WhatsAppClient",
    "build_template_message_payload",
    "build_text_message_payload",
    "get_active_whatsapp_client",
    "normalize_whatsapp_phone",
]
