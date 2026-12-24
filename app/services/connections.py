"""Each company's own AI key and WhatsApp account, encrypted in the database.

A company without its own AI key uses the website's. A company without its own WhatsApp account
sends nothing, unless the website owner created it: the server's number is the owner's.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import secrets
from datetime import datetime
from typing import Any
from urllib.parse import urlsplit

import httpx
from cryptography.fernet import Fernet, InvalidToken
from dotenv import load_dotenv
from pydantic import SecretStr
from sqlalchemy.orm import Session

from app.config.settings import ENV_PATH, GreenAPISettings, LLMSettings, WhatsAppSettings
from app.database.models import CompanyConnection, CompanyMembership
from app.identity.access import NO_WHATSAPP, uses_platform_whatsapp
from app.integrations.whatsapp import GreenAPIClient, WhatsAppClient

AI_PROVIDERS: dict[str, dict[str, str]] = {
    "openai": {"label": "OpenAI", "base_url": "https://api.openai.com/v1", "model": "gpt-6-luna"},
    "google": {
        "label": "Google Gemini",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "model": "gemini-3.5-flash-lite",
    },
    "groq": {"label": "Groq", "base_url": "https://api.groq.com/openai/v1", "model": "openai/gpt-oss-120b"},
}
WHATSAPP_LABELS = {"green_api": "Green-API", "meta": "Meta WhatsApp Cloud API"}

# The server sends requests to this address, so only Green-API's own hosts are allowed.
GREEN_HOSTS = (".green-api.com", ".greenapi.com")

NO_SECRET_KEY = "Saving keys is not switched on yet. The server needs SETTINGS_ENCRYPTION_KEY."
UNREADABLE = "Your saved key can no longer be read. Enter it again in Company settings."


class ConnectionProblem(ValueError):
    """Something a person can fix, said in words they can act on."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _box() -> Fernet:
    load_dotenv(ENV_PATH, override=False)
    value = os.getenv("SETTINGS_ENCRYPTION_KEY", "").strip()
    if len(value) < 32:
        raise ConnectionProblem(NO_SECRET_KEY, 503)
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(value.encode()).digest()))


def can_store_keys() -> bool:
    try:
        _box()
    except ConnectionProblem:
        return False
    return True


def get_connection(db: Session, company_id: str, kind: str) -> CompanyConnection | None:
    return db.get(CompanyConnection, (company_id, kind))


def read_secret(row: CompanyConnection) -> dict[str, str]:
    try:
        return json.loads(_box().decrypt(row.secret.encode()))
    except InvalidToken as exc:
        raise ConnectionProblem(UNREADABLE, 409) from exc


def _store(db: Session, company_id: str, kind: str, *, provider: str, model: str, secret: dict[str, str], hint: str, user_id: str) -> CompanyConnection:
    sealed = _box().encrypt(json.dumps(secret).encode()).decode()
    row = get_connection(db, company_id, kind)
    if row is None:
        row = CompanyConnection(company_id=company_id, kind=kind)
        db.add(row)
    row.provider, row.model, row.secret, row.hint = provider, model, sealed, hint
    row.updated_by, row.updated_at = user_id, datetime.utcnow()
    db.flush()
    return row


def remove_connection(db: Session, company_id: str, kind: str) -> bool:
    row = get_connection(db, company_id, kind)
    if row is None:
        return False
    db.delete(row)
    db.flush()
    return True


def companies_with_own_whatsapp(db: Session) -> set[str]:
    return {row for (row,) in db.query(CompanyConnection.company_id).filter(CompanyConnection.kind == "whatsapp")}


def companies_off_platform_whatsapp(db: Session) -> set[str]:
    """Companies whose messages must not leave from the server's number.

    A company with no members at all (older data, seeds) stays with the server.
    """
    members = {row for (row,) in db.query(CompanyMembership.company_id).distinct()}
    clients = {company_id for company_id in members if not uses_platform_whatsapp(db, company_id)}
    return clients | companies_with_own_whatsapp(db)


def _last_four(value: str) -> str:
    return f"…{value[-4:]}"


def _fetch(url: str, headers: dict[str, str] | None, who: str) -> Any:
    """One read-only call that only works when the key is good."""
    try:
        response = httpx.get(url, headers=headers, timeout=15)
    except httpx.HTTPError as exc:
        # The message could contain the address, and Green-API puts the token in it.
        raise ConnectionProblem(f"{who} could not be reached. Try again in a minute.", 502) from exc
    if response.status_code == 429 or response.status_code >= 500:
        raise ConnectionProblem(f"{who} is busy. Try again in a minute.", 502)
    if response.status_code >= 400:
        raise ConnectionProblem(f"{who} rejected these details. Check them and try again.")
    try:
        return response.json()
    except ValueError as exc:
        raise ConnectionProblem(f"{who} did not answer as expected. Check the details.", 502) from exc


def save_ai(db: Session, company_id: str, user_id: str, *, provider: str, api_key: str, model: str) -> None:
    known = AI_PROVIDERS.get(provider)
    if known is None:
        raise ConnectionProblem("Choose OpenAI, Google Gemini or Groq.")
    key = api_key.strip()
    if not re.fullmatch(r"[\x21-\x7e]{16,400}", key):
        raise ConnectionProblem("This does not look like an API key. Copy it again, without spaces.")
    wanted = model.strip() or known["model"]
    _box()  # Say so before calling anyone if nothing could be saved.
    found = _fetch(f"{known['base_url'].rstrip('/')}/models", {"Authorization": f"Bearer {key}"}, known["label"])
    names = {str(item.get("id", "")).removeprefix("models/") for item in found.get("data", []) if isinstance(item, dict)}
    if names and wanted not in names:
        raise ConnectionProblem(f"Your {known['label']} key cannot use the model '{wanted}'. Choose another model.")
    _store(db, company_id, "ai", provider=provider, model=wanted, secret={"api_key": key}, hint=_last_four(key), user_id=user_id)


def ai_settings_for(db: Session, company_id: str) -> LLMSettings | None:
    """The company's own AI settings, or None to use the website's."""
    row = get_connection(db, company_id, "ai")
    if row is None:
        return None
    known = AI_PROVIDERS[row.provider]
    return LLMSettings(
        provider=row.provider,
        api_key=SecretStr(read_secret(row)["api_key"]),
        model=row.model,
        base_url=known["base_url"],
    )


def _green_url(value: str) -> str:
    address = value.strip().rstrip("/") or "https://api.green-api.com"
    parts = urlsplit(address)
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or parts.path or parts.query or parts.username or not host.endswith(GREEN_HOSTS):
        raise ConnectionProblem("Copy the apiUrl from your Green-API console, such as https://7103.api.greenapi.com.")
    return address


def save_whatsapp(db: Session, company_id: str, user_id: str, *, provider: str, fields: dict[str, str]) -> None:
    value = {name: str(text or "").strip() for name, text in fields.items()}
    existing = get_connection(db, company_id, "whatsapp")
    _box()
    if provider == "green_api":
        instance, token = value.get("id_instance", ""), value.get("api_token", "")
        if not re.fullmatch(r"\d{6,20}", instance):
            raise ConnectionProblem("The idInstance is the number shown in your Green-API console.")
        if not re.fullmatch(r"[A-Za-z0-9]{20,200}", token):
            raise ConnectionProblem("Copy the apiTokenInstance again, without spaces.")
        address = _green_url(value.get("api_url", ""))
        state = _fetch(f"{address}/waInstance{instance}/getStateInstance/{token}", None, "Green-API")
        if str(state.get("stateInstance", "")).lower() != "authorized":
            raise ConnectionProblem("This Green-API instance is not linked to a phone yet. Scan the QR code in its console first.")
        secret = {"api_url": address, "id_instance": instance, "api_token": token}
        hint = f"instance {_last_four(instance)}"
    elif provider == "meta":
        number_id, token = value.get("phone_number_id", ""), value.get("access_token", "")
        app_secret = value.get("app_secret", "")
        if not re.fullmatch(r"\d{6,30}", number_id):
            raise ConnectionProblem("The Phone number ID is the long number Meta shows next to your WhatsApp number.")
        if not re.fullmatch(r"[\x21-\x7e]{20,600}", token):
            raise ConnectionProblem("Copy the access token again, without spaces.")
        if not re.fullmatch(r"[A-Za-z0-9]{16,100}", app_secret):
            raise ConnectionProblem("Copy the App secret from your Meta app. Replies and receipts are checked with it.")
        _fetch(
            f"https://graph.facebook.com/v22.0/{number_id}?fields=id",
            {"Authorization": f"Bearer {token}"},
            "Meta",
        )
        secret = {
            "phone_number_id": number_id,
            "access_token": token,
            "app_secret": app_secret,
            "reminder_template": value.get("reminder_template", "")[:120],
            "survey_template": value.get("survey_template", "")[:120],
            "template_language": value.get("template_language", "")[:16] or "en_US",
        }
        hint = f"number ID {_last_four(number_id)}"
    else:
        raise ConnectionProblem("Choose Green-API or Meta.")
    # Kept across changes, so the address already entered at the provider keeps working.
    old: dict[str, str] = {}
    if existing is not None and existing.provider == provider:
        try:
            old = read_secret(existing)
        except ConnectionProblem:
            old = {}
    secret["webhook_token"] = old.get("webhook_token") or secrets.token_urlsafe(24)
    _store(db, company_id, "whatsapp", provider=provider, model="", secret=secret, hint=hint, user_id=user_id)


def build_whatsapp_client(row: CompanyConnection) -> GreenAPIClient | WhatsAppClient:
    secret = read_secret(row)
    client: GreenAPIClient | WhatsAppClient
    if row.provider == "green_api":
        client = GreenAPIClient(settings=GreenAPISettings(
            api_url=secret["api_url"],
            id_instance=secret["id_instance"],
            api_token_instance=SecretStr(secret["api_token"]),
            webhook_token=SecretStr(secret["webhook_token"]),
        ))
    else:
        client = WhatsAppClient(settings=WhatsAppSettings(
            access_token=SecretStr(secret["access_token"]),
            phone_number_id=secret["phone_number_id"],
            webhook_verify_token=secret["webhook_token"],
            app_secret=SecretStr(secret["app_secret"]),
            default_template_name=secret.get("reminder_template", ""),
            default_template_language=secret.get("template_language", "en_US"),
        ))
        client.survey_template = (secret.get("survey_template", ""), secret.get("template_language", "en_US"))
    # Readiness and templates then come from this account, never from the server's settings.
    client.company_owned = True
    return client


def whatsapp_client_for(db: Session, company_id: str, platform_client: Any = None) -> Any:
    """The account this company sends from. None means the server's own, for the owner's companies."""
    row = get_connection(db, company_id, "whatsapp")
    if row is not None:
        return build_whatsapp_client(row)
    if uses_platform_whatsapp(db, company_id):
        return platform_client
    raise ConnectionProblem(NO_WHATSAPP, 409)


def has_whatsapp(db: Session, company_id: str) -> bool:
    return get_connection(db, company_id, "whatsapp") is not None or uses_platform_whatsapp(db, company_id)
