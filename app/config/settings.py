import os
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, Field, SecretStr

BASE_DIR = Path(__file__).resolve().parents[2]
ENV_PATH = BASE_DIR / ".env"

# Load project .env once without overwriting explicitly exported process env vars
load_dotenv(ENV_PATH, override=False)


def normalize_api_version(version: str) -> str:
    """Normalize Meta Graph API version string (e.g. '21.0' -> 'v21.0')."""
    cleaned = version.strip()
    if not cleaned:
        return "v22.0"
    return cleaned if cleaned.startswith("v") else f"v{cleaned}"


class WhatsAppSettings(BaseModel):
    """Validated configuration for Meta WhatsApp Cloud API."""

    access_token: SecretStr = Field(default=SecretStr(""))
    phone_number_id: str = ""
    api_version: str = "v22.0"

    @property
    def is_configured(self) -> bool:
        """Return True when required token and phone number ID are non-empty."""
        return bool(
            self.access_token.get_secret_value().strip()
            and self.phone_number_id.strip()
        )

    @property
    def messages_url(self) -> str:
        """Return the Meta Graph API messages endpoint URL."""
        version = normalize_api_version(self.api_version)
        return f"https://graph.facebook.com/{version}/{self.phone_number_id.strip()}/messages"


def get_whatsapp_settings(require_configured: bool = True) -> WhatsAppSettings:
    """Read WhatsApp configuration from environment / .env."""
    load_dotenv(ENV_PATH, override=False)

    access_token = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
    phone_number_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    api_version = normalize_api_version(os.getenv("WHATSAPP_API_VERSION", "v22.0"))

    settings = WhatsAppSettings(
        access_token=SecretStr(access_token),
        phone_number_id=phone_number_id,
        api_version=api_version,
    )

    if require_configured and not settings.is_configured:
        missing = []
        if not access_token:
            missing.append("WHATSAPP_ACCESS_TOKEN")
        if not phone_number_id:
            missing.append("WHATSAPP_PHONE_NUMBER_ID")
        raise ValueError(
            "Missing required WhatsApp environment variables in .env: "
            + ", ".join(missing)
        )

    return settings
