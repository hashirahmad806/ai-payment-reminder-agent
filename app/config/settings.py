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
    webhook_verify_token: str = ""
    app_secret: SecretStr = Field(default=SecretStr(""))
    default_template_name: str = ""
    default_template_language: str = "en_US"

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


GROQ_OPENAI_BASE_URL = "https://api.groq.com/openai/v1"


class LLMSettings(BaseModel):
    """Validated configuration for OpenAI or OpenAI-compatible chat models (e.g. Groq)."""

    provider: str = "openai"
    api_key: SecretStr = Field(default=SecretStr(""))
    model: str = "gpt-4o-mini"
    base_url: str | None = None
    temperature: float = 0.0

    @property
    def is_configured(self) -> bool:
        """Return True when an LLM API key is configured."""
        return bool(self.api_key.get_secret_value().strip())


def get_whatsapp_settings(require_configured: bool = True) -> WhatsAppSettings:
    """Read WhatsApp configuration from environment / .env."""
    load_dotenv(ENV_PATH, override=False)

    access_token = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
    phone_number_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    api_version = normalize_api_version(os.getenv("WHATSAPP_API_VERSION", "v22.0"))
    webhook_verify_token = os.getenv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "").strip()
    app_secret = os.getenv("WHATSAPP_APP_SECRET", "").strip()
    default_template_name = os.getenv("WHATSAPP_DEFAULT_TEMPLATE_NAME", "").strip()
    default_template_language = (
        os.getenv("WHATSAPP_DEFAULT_TEMPLATE_LANGUAGE", "en_US").strip() or "en_US"
    )

    settings = WhatsAppSettings(
        access_token=SecretStr(access_token),
        phone_number_id=phone_number_id,
        api_version=api_version,
        webhook_verify_token=webhook_verify_token,
        app_secret=SecretStr(app_secret),
        default_template_name=default_template_name,
        default_template_language=default_template_language,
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


def get_llm_settings(require_configured: bool = True) -> LLMSettings:
    """Read OpenAI or Groq LLM configuration from environment / .env."""
    load_dotenv(ENV_PATH, override=False)

    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    explicit_provider = os.getenv("MODEL_PROVIDER", "").strip().lower()

    if explicit_provider:
        provider = explicit_provider
    elif groq_key and not openai_key:
        provider = "groq"
    else:
        provider = "openai"

    if provider == "groq":
        api_key = groq_key or openai_key
        default_model = "llama-3.3-70b-versatile"
        base_url = (
            os.getenv("GROQ_BASE_URL", "").strip()
            or os.getenv("OPENAI_BASE_URL", "").strip()
            or GROQ_OPENAI_BASE_URL
        )
    elif provider == "openai":
        api_key = openai_key
        default_model = "gpt-4o-mini"
        base_url = os.getenv("OPENAI_BASE_URL", "").strip() or None
    else:
        raise ValueError(
            f"Unsupported MODEL_PROVIDER {provider!r}. Expected 'openai' or 'groq'."
        )

    model = (
        os.getenv("MODEL", "").strip()
        or os.getenv("OPENAI_MODEL", "").strip()
        or os.getenv("GROQ_MODEL", "").strip()
        or default_model
    )

    raw_temp = os.getenv("LLM_TEMPERATURE", "0.0").strip()
    try:
        temperature = float(raw_temp) if raw_temp else 0.0
    except ValueError as exc:
        raise ValueError(f"Invalid LLM_TEMPERATURE value: {raw_temp!r}") from exc

    settings = LLMSettings(
        provider=provider,
        api_key=SecretStr(api_key),
        model=model,
        base_url=base_url,
        temperature=temperature,
    )

    if require_configured and not settings.is_configured:
        expected_var = "GROQ_API_KEY" if provider == "groq" else "OPENAI_API_KEY (or GROQ_API_KEY)"
        raise ValueError(
            f"Missing required LLM environment variable in .env: {expected_var}"
        )

    return settings
