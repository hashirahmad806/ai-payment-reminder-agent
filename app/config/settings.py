"""Settings: OpenAI/LLM and WhatsApp/Green-API. Also auth/google settings."""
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


DEFAULT_GREEN_API_URL = "https://api.green-api.com"


class GreenAPISettings(BaseModel):
    """Validated configuration for Green-API WhatsApp HTTP gateway."""

    api_url: str = DEFAULT_GREEN_API_URL
    id_instance: str = ""
    api_token_instance: SecretStr = Field(default=SecretStr(""))
    webhook_token: SecretStr = Field(default=SecretStr(""))

    @property
    def is_configured(self) -> bool:
        """Return True when Green-API instance ID and token are configured."""
        return bool(
            self.api_url.strip()
            and self.id_instance.strip()
            and self.api_token_instance.get_secret_value().strip()
        )

    def endpoint(self, method_name: str) -> str:
        """Build a Green-API instance endpoint URL for a REST method."""
        base = (self.api_url.strip() or DEFAULT_GREEN_API_URL).rstrip("/")
        return (
            f"{base}/waInstance{self.id_instance.strip()}"
            f"/{method_name.strip('/')}/{self.api_token_instance.get_secret_value().strip()}"
        )


def get_green_api_settings(require_configured: bool = True) -> GreenAPISettings:
    """Read Green-API WhatsApp configuration from environment / .env."""
    load_dotenv(ENV_PATH, override=False)

    api_url = os.getenv("GREEN_API_URL", DEFAULT_GREEN_API_URL).strip() or DEFAULT_GREEN_API_URL
    id_instance = os.getenv("GREEN_API_ID_INSTANCE", "").strip()
    api_token_instance = os.getenv("GREEN_API_TOKEN_INSTANCE", "").strip()
    webhook_token = os.getenv("GREEN_API_WEBHOOK_TOKEN", "").strip()

    settings = GreenAPISettings(
        api_url=api_url,
        id_instance=id_instance,
        api_token_instance=SecretStr(api_token_instance),
        webhook_token=SecretStr(webhook_token),
    )

    if require_configured and not settings.is_configured:
        missing = []
        if not id_instance:
            missing.append("GREEN_API_ID_INSTANCE")
        if not api_token_instance:
            missing.append("GREEN_API_TOKEN_INSTANCE")
        raise ValueError(
            "Missing required Green-API environment variables in .env: "
            + ", ".join(missing)
        )

    return settings


def get_whatsapp_provider() -> str:
    """Resolve active WhatsApp provider ('meta' or 'green_api')."""
    load_dotenv(ENV_PATH, override=False)
    explicit = os.getenv("WHATSAPP_PROVIDER", "").strip().lower()
    if explicit in {"green_api", "greenapi", "green-api"}:
        return "green_api"
    if explicit == "meta":
        return "meta"
    if explicit and explicit != "auto":
        raise ValueError(
            f"Unsupported WHATSAPP_PROVIDER {explicit!r}. Expected 'meta' or 'green_api'."
        )

    green = get_green_api_settings(require_configured=False)
    meta = get_whatsapp_settings(require_configured=False)
    if green.is_configured and not meta.is_configured:
        return "green_api"
    return "meta"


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


def get_survey_template() -> tuple[str, str]:
    """Approved Meta template (name, language) for late-payment surveys."""
    load_dotenv(ENV_PATH, override=False)
    return (
        os.getenv("WHATSAPP_SURVEY_TEMPLATE_NAME", "").strip(),
        os.getenv("WHATSAPP_SURVEY_TEMPLATE_LANGUAGE", "").strip() or "en",
    )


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


def get_vision_max_tokens() -> int:
    """Longest reply asked of the photo model. Groq's free plan refuses more than 1000 a minute."""
    raw = os.getenv("VISION_MAX_TOKENS", "").strip()
    return int(raw) if raw.isdigit() and int(raw) > 0 else 1000


def get_vision_model(provider: str) -> str:
    """Model that reads photos of borrower lists. It uses the same key as the chat model."""
    load_dotenv(ENV_PATH, override=False)
    default = "qwen/qwen3.8-27b" if provider == "groq" else "gpt-4o-mini"
    return os.getenv("VISION_MODEL", "").strip() or default


def get_platform_owner_emails() -> set[str]:
    """Emails that run this website. Set on the server only; empty means nobody is the owner."""
    load_dotenv(ENV_PATH, override=False)
    raw = os.getenv("PLATFORM_OWNER_EMAIL", "")
    return {email.strip().lower() for email in raw.split(",") if email.strip()}


def get_google_oauth_client_id() -> str:
    """Return configured Google OAuth client id (empty when not configured)."""
    load_dotenv(ENV_PATH, override=False)
    return os.getenv("GOOGLE_CLIENT_ID", "").strip()
