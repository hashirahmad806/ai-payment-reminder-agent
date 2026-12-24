"""Who can get in: the website owner, invited client companies, and nobody else."""
import os
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool, StaticPool

import app.identity.service as identity
from app.database.connection import _normalize_database_url
from app.database.models import ActivationLink, Base, Company, User
from app.main import create_app

OWNER = "owner@example.com"
CLIENT = "client@example.com"
KEY = "server-key-for-tests"
PASSWORD = "test-password-1"


class RecordingWhatsApp:
    """Fails the test if anything attempts a live send."""

    provider_name = "green_api"

    def __getattr__(self, name):
        raise AssertionError(f"WhatsApp client used: {name}")


class Site:
    def __init__(self, api_key=KEY):
        postgres = os.getenv("TEST_POSTGRES_URL")
        if postgres:
            engine = create_engine(_normalize_database_url(postgres), poolclass=NullPool)
            Base.metadata.drop_all(engine)
        else:
            engine = create_engine(
                "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
            )
        Base.metadata.create_all(engine)
        self.db = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
        self.app = create_app(
            session_factory=self.db,
            target_engine=engine,
            whatsapp_client=RecordingWhatsApp(),
            seed_from_excel=False,
            api_key=api_key,
        )
        self.http = TestClient(self.app)

    def register(self, email, key=None, **extra):
        body = {"email": email, "password": PASSWORD, "full_name": "Test Person", "company_name": "Test Co", **extra}
        return self.http.post("/auth/register", json=body, headers={"X-API-Key": key} if key else {})

    def owner(self):
        response = self.register(OWNER, key=KEY, company_name="Owner Co")
        assert response.status_code == 200, response.text
        return signed_in(response)

    def link(self, owner, email=CLIENT, company_name="Client Co"):
        response = self.http.post(
            "/platform/activation-links", json={"email": email, "company_name": company_name}, headers=owner
        )
        assert response.status_code == 200, response.text
        return response.json()

    def client(self, owner, email=CLIENT):
        code = self.link(owner, email)["code"]
        response = self.register(email, activation_code=code)
        assert response.status_code == 200, response.text
        return signed_in(response), response.json()["workspaces"][0]["id"]


def signed_in(response):
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture
def site():
    return Site()


# --- The server key belongs to the owner only ---


def test_clients_sign_in_and_work_without_the_server_key(site):
    headers, workspace = site.client(site.owner())
    login = site.http.post("/auth/login", json={"email": CLIENT, "password": PASSWORD})
    assert login.status_code == 200
    assert site.http.get("/auth/providers").status_code == 200
    assert site.http.get(f"/workspaces/{workspace}/customers", headers=headers).status_code == 200


def test_the_server_key_with_another_email_names_the_real_reason(site):
    response = site.register("someone.else@example.com", key=KEY)
    assert response.status_code == 403
    assert "PLATFORM_OWNER_EMAIL" in response.json()["detail"]
    assert "PLATFORM_OWNER_EMAIL" not in site.register("someone.else@example.com").json()["detail"]


LEGACY = [
    ("GET", "/customers"),
    ("GET", "/customers/C001/payments"),
    ("GET", "/payments"),
    ("GET", "/payments/due"),
    ("POST", "/reminders/drafts"),
    ("GET", "/reminders"),
    ("POST", "/reminders/1/approval"),
    ("POST", "/reminders/send"),
    ("GET", "/reports/summary"),
    ("POST", "/agent/chat"),
    ("POST", "/agent/chat/stream"),
]


@pytest.mark.parametrize("method,path", LEGACY)
def test_older_addresses_refuse_signed_in_clients(site, method, path):
    headers, _ = site.client(site.owner())
    assert site.http.request(method, path, json={}, headers=headers).status_code == 401


def test_every_address_outside_a_workspace_is_public_on_purpose_or_protected(site):
    """A new route that forgets its check fails here."""
    public = {
        "/", "/health", "/openapi.json", "/auth/providers", "/auth/register", "/auth/login",
        "/auth/google", "/auth/activation", "/webhooks/whatsapp", "/webhooks/green-api",
        # Checked with that company's own secret; see test_connections.py.
        "/webhooks/company/{company_id}/whatsapp", "/webhooks/company/{company_id}/green-api",
    }
    for path, methods in site.app.openapi()["paths"].items():
        if path in public:
            continue
        for method in methods:
            url = path.replace("{", "").replace("}", "")
            status = site.http.request(method.upper(), url, json={}).status_code
            assert status == 401, f"{method.upper()} {path} answered {status} to a stranger"


def test_older_addresses_stay_closed_when_the_server_has_no_key(monkeypatch):
    monkeypatch.setenv("APP_API_KEY", "")
    site = Site(api_key=None)
    assert site.http.get("/customers").status_code == 503
    assert site.register(OWNER).status_code == 403


# --- Workspaces stay separate ---


def test_no_workspace_address_answers_another_company(site):
    owner = site.owner()
    _, workspace = site.client(owner)
    stranger, _ = site.client(owner, "other@example.com")
    checked = 0
    for path, methods in site.app.openapi()["paths"].items():
        if "{company_id}" not in path:
            continue
        url = path.replace("{company_id}", workspace)
        for name in ("reminder_id", "survey_id", "payment_id", "key"):
            url = url.replace("{%s}" % name, "1")
        for method in methods:
            body = {
                "email": "x@example.com", "role": "viewer", "full_name": "X", "phone": "+923001234567",
                "customer_id": "C1", "amount": 1, "due_date": "2026-01-01", "status": "paid", "instruction": "hi",
            }
            response = site.http.request(method.upper(), url, json=body, headers=stranger)
            assert response.status_code == 404, f"{method.upper()} {path}: {response.status_code}"
            checked += 1
    assert checked > 15


# --- Becoming a customer ---


def test_nobody_can_sign_up_without_a_link(site):
    site.owner()
    assert site.register("stranger@example.com").status_code == 403
    assert site.register("stranger@example.com", key=KEY).status_code == 403


def test_a_link_works_once(site):
    code = site.link(site.owner())["code"]
    assert site.register(CLIENT, activation_code=code).status_code == 200
    again = site.register(CLIENT, activation_code=code)
    assert again.status_code == 400
    headers = signed_in(site.http.post("/auth/login", json={"email": CLIENT, "password": PASSWORD}))
    second = site.http.post("/workspaces", json={"name": "Second", "activation_code": code}, headers=headers)
    assert second.status_code == 400


def test_a_link_only_works_for_its_email(site):
    code = site.link(site.owner())["code"]
    assert site.register("thief@example.com", activation_code=code).status_code == 403
    assert site.register(CLIENT, activation_code=code).status_code == 200


def test_a_failed_sign_up_does_not_use_up_the_link(site):
    owner = site.owner()
    site.client(owner)
    code = site.link(owner)["code"]
    assert site.register(CLIENT, activation_code=code).status_code == 409
    headers = signed_in(site.http.post("/auth/login", json={"email": CLIENT, "password": PASSWORD}))
    second = site.http.post("/workspaces", json={"name": "Second", "activation_code": code}, headers=headers)
    assert second.status_code == 200


def test_expired_cancelled_and_replaced_links_do_not_work(site):
    owner = site.owner()
    expired = site.link(owner, "a@example.com")
    with site.db() as db:
        db.get(ActivationLink, expired["link"]["id"]).expires_at -= timedelta(days=30)
        db.commit()
    cancelled = site.link(owner, "b@example.com")
    assert site.http.post(f"/platform/activation-links/{cancelled['link']['id']}/cancel", headers=owner).status_code == 200
    replaced = site.link(owner, "c@example.com")
    latest = site.link(owner, "c@example.com")

    assert site.register("a@example.com", activation_code=expired["code"]).status_code == 400
    assert site.register("b@example.com", activation_code=cancelled["code"]).status_code == 400
    assert site.register("c@example.com", activation_code=replaced["code"]).status_code == 400
    assert site.register("c@example.com", activation_code=latest["code"]).status_code == 200


def test_the_code_is_never_stored_or_listed(site):
    owner = site.owner()
    code = site.link(owner)["code"]
    with site.db() as db:
        row = db.scalar(select(ActivationLink))
        assert code not in {str(value) for value in vars(row).values()}
    listed = site.http.get("/platform/activation-links", headers=owner)
    assert code not in listed.text
    assert listed.json()["links"][0]["state"] == "waiting"


def test_the_sign_up_page_can_read_who_a_link_is_for(site):
    code = site.link(site.owner())["code"]
    found = site.http.post("/auth/activation", json={"code": code})
    assert found.json() == {"email": CLIENT, "company_name": "Client Co", "has_account": False}
    assert site.http.post("/auth/activation", json={"code": "wrong"}).status_code == 400


def test_a_client_cannot_open_more_workspaces(site):
    headers, _ = site.client(site.owner())
    assert site.http.post("/workspaces", json={"name": "Extra"}, headers=headers).status_code == 403


def test_an_invited_teammate_joins_without_getting_a_company(site):
    headers, workspace = site.client(site.owner())
    invite = site.http.post(
        f"/workspaces/{workspace}/invitations", json={"email": "team@example.com", "role": "viewer"}, headers=headers
    ).json()["invite_token"]
    assert site.register("other@example.com", invite_token=invite).status_code == 403
    joined = site.register("team@example.com", invite_token=invite, company_name=None)
    assert joined.status_code == 200, joined.text
    assert [(w["id"], w["role"]) for w in joined.json()["workspaces"]] == [(workspace, "viewer")]
    with site.db() as db:
        assert db.query(Company).count() == 2


def test_google_cannot_skip_the_link(site, monkeypatch):
    owner = site.owner()
    monkeypatch.setattr(
        identity, "verify_google_id_token", lambda _t: {"email": CLIENT, "sub": "g-1", "name": "Client"}
    )
    assert site.http.post("/auth/google", json={"id_token": "t"}).status_code == 403
    with site.db() as db:
        assert db.scalar(select(User).where(User.email == CLIENT)) is None
    site.client(owner)
    assert site.http.post("/auth/google", json={"id_token": "t"}).status_code == 200


# --- The website owner ---


def test_the_owner_email_cannot_be_claimed(site):
    assert site.register(OWNER).status_code == 403
    assert site.register(OWNER, key="wrong").status_code == 403
    assert site.register("  OWNER@example.com ".strip()).status_code == 403


def test_a_client_cannot_invite_the_owner_email_to_claim_it(site):
    headers, workspace = site.client(site.owner())
    with site.db() as db:
        user = db.scalar(select(User).where(User.email == OWNER))
        user.email = "renamed@example.com"
        db.commit()
    invite = site.http.post(
        f"/workspaces/{workspace}/invitations", json={"email": OWNER, "role": "viewer"}, headers=headers
    ).json()["invite_token"]
    assert site.register(OWNER, invite_token=invite).status_code == 403


def test_only_the_owner_manages_links(site):
    owner = site.owner()
    headers, _ = site.client(owner)
    assert site.http.get("/platform/activation-links", headers=headers).status_code == 403
    assert site.http.post("/platform/activation-links", json={"email": "x@example.com"}, headers=headers).status_code == 403
    assert site.http.get("/platform/activation-links").status_code == 401
    assert site.http.get("/auth/me", headers=owner).json()["user"]["is_platform_owner"] is True
    assert site.http.get("/auth/me", headers=headers).json()["user"]["is_platform_owner"] is False


def test_nobody_is_owner_when_the_setting_is_empty(site, monkeypatch):
    owner = site.owner()
    monkeypatch.setenv("PLATFORM_OWNER_EMAIL", "")
    assert site.http.get("/platform/activation-links", headers=owner).status_code == 403


# --- The owner's WhatsApp ---


def test_a_client_company_can_only_do_test_runs(site):
    headers, workspace = site.client(site.owner())
    base = f"/workspaces/{workspace}"
    assert site.http.post(f"{base}/reminders/send", json={"dry_run": True}, headers=headers).status_code == 200
    live = site.http.post(f"{base}/reminders/send", json={"dry_run": False}, headers=headers)
    assert live.status_code == 409
    assert "WhatsApp" in live.json()["detail"]
    survey = site.http.post(f"{base}/surveys/1/send", json={"dry_run": False}, headers=headers)
    assert survey.status_code == 409
    assert site.http.post(f"{base}/reminders/sync-delivery", headers=headers).status_code == 409
    readiness = site.http.get(f"{base}/surveys", headers=headers).json()["readiness"]
    assert readiness["ready"] is False


def test_a_client_sees_nothing_about_the_owner_whatsapp(site, monkeypatch):
    headers, workspace = site.client(site.owner())
    monkeypatch.setenv("WHATSAPP_PROVIDER", "green_api")
    monkeypatch.setenv("GREEN_API_ID_INSTANCE", "1101000001")
    monkeypatch.setenv("GREEN_API_TOKEN_INSTANCE", "token")
    status = site.http.get(f"/workspaces/{workspace}/whatsapp/status", headers=headers)
    assert status.status_code == 200
    assert status.json()["configured"] is False
    assert "1101000001" not in status.text
    integrations = site.http.get(f"/workspaces/{workspace}/integrations", headers=headers).json()["integrations"]
    whatsapp = next(item for item in integrations if item["key"] == "whatsapp")
    assert whatsapp["state"] == "not_configured"


def test_inviting_the_owner_does_not_unlock_live_sending(site):
    owner = site.owner()
    headers, workspace = site.client(owner)
    invite = site.http.post(
        f"/workspaces/{workspace}/invitations", json={"email": OWNER, "role": "owner"}, headers=headers
    ).json()["invite_token"]
    assert site.http.post("/auth/invitations/accept", json={"invite_token": invite}, headers=owner).status_code == 200
    live = site.http.post(f"/workspaces/{workspace}/reminders/send", json={"dry_run": False}, headers=owner)
    assert live.status_code == 409


# --- Guessing passwords ---


def test_repeated_wrong_passwords_are_paused(site, monkeypatch):
    now = [1000.0]
    monkeypatch.setattr("app.identity.attempts.clock", lambda: now[0])
    site.owner()

    def sign_in(password, email=OWNER):
        return site.http.post("/auth/login", json={"email": email, "password": password})

    for _ in range(5):
        assert sign_in("wrong-password").status_code == 401
    blocked = sign_in(PASSWORD)
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0
    assert sign_in("x", email="someone@example.com").status_code == 401
    now[0] += 15 * 60 + 1
    assert sign_in(PASSWORD).status_code == 200


def test_a_successful_sign_in_clears_earlier_mistakes(site):
    site.owner()
    for _ in range(2):
        for _ in range(4):
            assert site.http.post("/auth/login", json={"email": OWNER, "password": "nope"}).status_code == 401
        assert site.http.post("/auth/login", json={"email": OWNER, "password": PASSWORD}).status_code == 200


# --- Invoice numbers ---


def test_two_companies_can_use_the_same_invoice_number(site):
    owner = site.owner()
    results = []
    for email in ("a@example.com", "b@example.com"):
        headers, workspace = site.client(owner, email)
        base = f"/workspaces/{workspace}"
        customer = site.http.post(
            f"{base}/customers", json={"full_name": "Ayesha", "phone": "+923005550101"}, headers=headers
        ).json()["customer"]["customer_id"]
        body = {"customer_id": customer, "invoice_number": "INV-1", "amount": 10, "due_date": "2026-01-01"}
        results.append(site.http.post(f"{base}/payments", json=body, headers=headers).status_code)
        results.append(site.http.post(f"{base}/payments", json=body, headers=headers).status_code)
    assert results == [200, 409, 200, 409]
