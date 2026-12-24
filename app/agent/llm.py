from langchain_openai import ChatOpenAI

from app.config.settings import LLMSettings, get_llm_settings


def create_llm(
    settings: LLMSettings | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> ChatOpenAI:
    """Create a configured ChatOpenAI instance for the payment reminder agent."""
    resolved = settings or get_llm_settings(require_configured=True)
    if not resolved.is_configured:
        raise ValueError(
            "LLM settings must include an API key (GROQ_API_KEY or OPENAI_API_KEY)."
        )

    kwargs: dict[str, object] = {
        "model": model or resolved.model,
        "api_key": resolved.api_key,
        "temperature": resolved.temperature if temperature is None else temperature,
    }
    if resolved.provider == "openai" and kwargs["model"].startswith("gpt-6"):
        # Chat Completions allows tools on these only without reasoning, and they take no temperature.
        kwargs["reasoning_effort"] = "none"
        del kwargs["temperature"]
    if resolved.base_url:
        kwargs["base_url"] = resolved.base_url

    return ChatOpenAI(**kwargs)
