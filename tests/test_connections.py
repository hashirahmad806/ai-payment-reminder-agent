"""A company's own AI key and WhatsApp account: saved safely, and never crossing companies."""
import pytest

from app import agent_api
from app.database.models import BorrowerSurvey, CompanyConnection, Reminder
from app.integrations.whatsapp import GreenAPIClient
from app.schemas.reminder import WhatsAppSendResult
from app.services import connections
from test_client_access import KEY, Site
from test_workspace_agent import Script

AI_KEY = "sk-test-0000000000000000abcd"
GREEN = {"id_instance": "7105000001", "api_token": "a" * 50, "api_url": "https://7105.api.greenapi.com"}


class Answer:
    def __init__(self, status=200, body=None):
        self.status_code, self._body = status, body or {}

    def json(self):
        return self._body


@pytest.fixture
def provider(monkeypatch):
    """Stands in for OpenAI, Gemini, Groq and Green-API when a key is checked."""
    calls = []
    answers = {"next": Answer(200, {"data": [{"id": "gpt-6-luna"}, {"id": "models/gemini-3.5-flash-lite"}], "stateInstance": "authorized"})}

    def get(url, **kwargs):
        calls.append(url)
        return answers["next"]

    monkeypatch.setattr(connections.httpx, "get", get)
    monkeypatch.setenv("SETTINGS_ENCRYPTION_KEY", "test-only-secret-value-that-is-long-enough")
    return calls, answers


@pytest.fixture
def site():
    return Site()


def client_company(site):
    headers, workspace = site.client(site.owner())
    return headers, workspace, f"/workspaces/{workspace}"


def save_ai(site, headers, base, **change):
    body = {"provider": "openai", "api_key": AI_KEY, "model": "", **change}
    return site.http.put(f"{base}/connections/ai", json=body, headers=headers)


def save_green(site, headers, base, **change):
    body = {"provider": "green_api", "fields": {**GREEN, **change}}
    return site.http.put(f"{base}/connections/whatsapp", json=body, headers=headers)


def test_a_key_is_encrypted_and_never_comes_back(site, provider):
    headers, workspace, base = client_company(site)
    saved = save_ai(site, headers, base)
    assert saved.status_code == 200, saved.text
    assert saved.json()["ai"]["own"] == {"provider": "openai", "label": "OpenAI", "model": "gpt-6-luna", "hint": "…abcd"}
    assert AI_KEY not in saved.text
    assert AI_KEY not in site.http.get(f"{base}/connections", headers=headers).text
    with site.db() as db:
        assert AI_KEY not in db.get(CompanyConnection, (workspace, "ai")).secret
    assert site.http.delete(f"{base}/connections/ai", headers=headers).json()["ai"]["own"] is None


def test_gemini_model_names_are_matched(site, provider):
    headers, _, base = client_company(site)
    assert save_ai(site, headers, base, provider="google").status_code == 200


def test_nothing_is_saved_without_a_secret_or_with_a_bad_key(site, provider, monkeypatch):
    calls, answers = provider
    headers, workspace, base = client_company(site)
    assert save_ai(site, headers, base, model="no-such-model").status_code == 400
    answers["next"] = Answer(401)
    refused = save_ai(site, headers, base)
    assert refused.status_code == 400 and "rejected" in refused.json()["detail"]
    monkeypatch.setenv("SETTINGS_ENCRYPTION_KEY", "")
    assert save_ai(site, headers, base).status_code == 503
    with site.db() as db:
        assert db.get(CompanyConnection, (workspace, "ai")) is None


@pytest.mark.parametrize("address", [
    "http://7105.api.greenapi.com", "https://localhost", "https://169.254.169.254", "https://greenapi.com.evil.test",
    "https://evil.test/.greenapi.com", "https://user@7105.api.greenapi.com",
])
def test_the_server_only_calls_green_api_hosts(site, provider, address):
    calls, _ = provider
    headers, _, base = client_company(site)
    assert save_green(site, headers, base, api_url=address).status_code == 400
    assert calls == []


def test_only_owners_and_admins_change_connections(site, provider):
    headers, workspace, base = client_company(site)
    invite = site.http.post(f"{base}/invitations", json={"email": "viewer@example.com", "role": "viewer"}, headers=headers).json()
    joined = site.register("viewer@example.com", invite_token=invite["invite_token"])
    if joined.status_code != 200:
        pytest.skip("invited people join another way")
    viewer = {"Authorization": f"Bearer {joined.json()['token']}"}
    assert save_ai(site, viewer, base).status_code == 403
    assert save_green(site, viewer, base).status_code == 403


def approved_reminder(site, headers, base, phone="+923005550101"):
    customer = site.http.post(f"{base}/customers", json={"full_name": "Ayesha", "phone": phone}, headers=headers).json()["customer"]
    loan = {"customer_id": customer["customer_id"], "amount": 5000, "due_date": "2026-01-01"}
    assert site.http.post(f"{base}/payments", json=loan, headers=headers).status_code == 200
    site.http.post(f"{base}/reminders/drafts", json={}, headers=headers)
    reminder = site.http.get(f"{base}/reminders", headers=headers).json()["reminders"][0]["reminder_id"]
    approval = {"decision": "approved", "reviewer_confirmed": True}
    assert site.http.post(f"{base}/reminders/{reminder}/approval", json=approval, headers=headers).status_code == 200
    return reminder


@pytest.fixture
def green_sends(monkeypatch):
    sent = []

    def send(self, recipient_phone, body):
        sent.append(self.settings.id_instance)
        return WhatsAppSendResult(success=True, recipient=recipient_phone, message_id=f"msg-{len(sent)}", raw_response={})

    monkeypatch.setattr(GreenAPIClient, "send_text_message", send)
    monkeypatch.setattr(GreenAPIClient, "fetch_account_diagnostics", lambda self, **kwargs: {})
    return sent


def test_a_company_sends_from_its_own_number(site, provider, green_sends):
    headers, _, base = client_company(site)
    reminder = approved_reminder(site, headers, base)
    assert save_green(site, headers, base).status_code == 200
    live = site.http.post(f"{base}/reminders/send", json={"dry_run": False}, headers=headers)
    assert live.status_code == 200, live.text
    assert live.json()["sent"] == 1
    assert green_sends == [GREEN["id_instance"]]
    with site.db() as db:
        assert db.get(Reminder, reminder).whatsapp_message_id == "msg-1"


def test_the_older_send_address_leaves_client_messages_alone(site, provider):
    headers, _, base = client_company(site)
    reminder = approved_reminder(site, headers, base)
    response = site.http.post("/reminders/send", json={"dry_run": False}, headers={"X-API-Key": KEY})
    assert response.status_code == 200 and response.json()["total"] == 0
    with site.db() as db:
        assert db.get(Reminder, reminder).status == "approved"


def test_a_company_webhook_needs_its_token_and_only_touches_its_own_rows(site, provider, green_sends):
    headers, workspace, base = client_company(site)
    reminder = approved_reminder(site, headers, base)
    hook = save_green(site, headers, base).json()["whatsapp"]["webhook"]
    site.http.post(f"{base}/reminders/send", json={"dry_run": False}, headers=headers)
    path = f"/webhooks/company/{workspace}/green-api"
    assert hook["url"].endswith(path)
    receipt = {"typeWebhook": "outgoingMessageStatus", "idMessage": "msg-1", "status": "read"}

    assert site.http.post(path, json=receipt).status_code == 403
    assert site.http.post(path, json=receipt, headers={"Authorization": "Bearer wrong"}).status_code == 403
    assert site.http.post("/webhooks/company/cmp_nobody/green-api", json=receipt).status_code == 404
    ok = site.http.post(path, json=receipt, headers={"Authorization": f"Bearer {hook['token']}"})
    assert ok.status_code == 200 and ok.json()["updated"] == 1
    with site.db() as db:
        assert db.get(Reminder, reminder).delivery_status == "read"

    # Saving again keeps the address and token already entered at Green-API.
    assert save_green(site, headers, base).json()["whatsapp"]["webhook"] == hook


def test_the_owners_number_cannot_record_a_reply_for_a_company_with_its_own(site, provider, monkeypatch):
    from app.services.survey_service import InboundMessage, record_reply

    headers, workspace, base = client_company(site)
    approved_reminder(site, headers, base)
    assert save_green(site, headers, base).status_code == 200
    site.http.post(f"{base}/surveys/drafts", headers=headers)
    with site.db() as db:
        survey = db.query(BorrowerSurvey).filter_by(company_id=workspace).one()
        survey.status, survey.whatsapp_message_id, survey.recipient_phone = "sent", "survey-1", "923005550101"
        db.commit()
    reply = InboundMessage(phone="923005550101", text="1", message_id="in-1", quoted_id=None, kind="text")

    record_reply(reply, site.db)
    with site.db() as db:
        assert db.query(BorrowerSurvey).one().status == "sent"
    record_reply(reply, site.db, company_id=workspace)
    with site.db() as db:
        assert db.query(BorrowerSurvey).one().status == "answered"


def test_the_agent_uses_the_companys_key(site, provider, monkeypatch):
    headers, _, base = client_company(site)
    assert save_ai(site, headers, base).status_code == 200
    used = []

    def build(settings):
        used.append((settings.provider, settings.model, settings.api_key.get_secret_value()))
        return Script(replies=[])

    monkeypatch.setattr(agent_api, "create_llm", build)
    site.http.post(f"{base}/agent/chat", json={"question": "Who is late?"}, headers=headers)
    assert used == [("openai", "gpt-6-luna", AI_KEY)]
