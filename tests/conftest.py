"""Keep the test suite away from the developer's database, keys and WhatsApp account."""
import os
import tempfile
from pathlib import Path

import pytest

OWNER_EMAIL = "owner@example.com"

# These run before any app module is imported, and .env never overrides a value that is already set.
os.environ.setdefault(
    "DATABASE_URL", f"sqlite:///{(Path(tempfile.mkdtemp()) / 'tests.db').as_posix()}"
)
for _name in (
    "APP_API_KEY",
    "GOOGLE_CLIENT_ID",
    "GREEN_API_ID_INSTANCE",
    "GREEN_API_TOKEN_INSTANCE",
    "GREEN_API_URL",
    "GREEN_API_WEBHOOK_TOKEN",
    "GROQ_API_KEY",
    "OPENAI_API_KEY",
    "WHATSAPP_ACCESS_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_PROVIDER",
):
    os.environ[_name] = ""


@pytest.fixture(autouse=True)
def platform_owner(monkeypatch):
    """The website owner in every test is owner@example.com."""
    monkeypatch.setenv("PLATFORM_OWNER_EMAIL", OWNER_EMAIL)
    # Real password hashing is slow on purpose; tests only need it to work.
    monkeypatch.setattr("app.identity.service.PBKDF2_ITERATIONS", 1_000)


def activation_code(http, owner_headers, email):
    """A link for one client company, made by the website owner."""
    response = http.post("/platform/activation-links", json={"email": email}, headers=owner_headers)
    assert response.status_code == 200, response.text
    return response.json()["code"]
