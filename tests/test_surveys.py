"""Late-payment surveys: approval, safe sending and reply handling."""
import hashlib
import hmac
import json
from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database.models import Base
from app.main import create_app
from conftest import activation_code
from app.services.survey_service import FOLLOWUP_MESSAGE, is_stop, parse_choice, parse_pay_date

PHONE = "923005550101"
TOKEN = "hook-token"
TODAY = date(2026, 12, 24)


class FakeWhatsApp:
    check_health_before_send = False

    def __init__(self, provider="green_api"):
        self.provider_name = provider
        self.sent = []
        self.fail = False

    def _record(self, phone, content):
        if self.fail:
            raise RuntimeError("provider down")
        self.sent.append((phone, content))
        return SimpleNamespace(message_id=f"out-{len(self.sent)}", recipient=phone)

    def send_text_message(self, recipient_phone, body):
        return self._record(recipient_phone, body)

    def send_template_message(self, recipient_phone, template_name, language_code, body_parameters):
        return self._record(recipient_phone, (template_name, language_code, body_parameters))


class World:
    def __init__(self, provider="green_api"):
        engine = create_engine(
            "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        Base.metadata.create_all(engine)
        self.whatsapp = FakeWhatsApp(provider)
        self.http = TestClient(
            create_app(
                session_factory=sessionmaker(bind=engine, autoflush=False, expire_on_commit=False),
                target_engine=engine,
                whatsapp_client=self.whatsapp,
                seed_from_excel=False,
                api_key="",
            )
        )
        self.headers, self.workspace = self.register("owner@example.com")

    def register(self, email, code=None):
        body = self.http.post(
            "/auth/register",
            json={"email": email, "password": "test-password-1", "full_name": "Owner", "company_name": email, "activation_code": code},
        ).json()
        return {"Authorization": f"Bearer {body['token']}"}, body["workspaces"][0]["id"]

    def call(self, method, path, body=None, headers=None):
        return self.http.request(
            method, f"/workspaces/{self.workspace}{path}", json=body, headers=headers or self.headers
        )

    def borrower(self, name="Ayesha Khan", phone="+" + PHONE):
        return self.call("POST", "/customers", {"full_name": name, "phone": phone}).json()["customer"]["customer_id"]

    def payment(self, customer, days=-9, amount=45000):
        due = date.today() + timedelta(days=days)
        body = {"customer_id": customer, "amount": amount, "due_date": str(due), "status": "pending"}
        return self.call("POST", "/payments", body).json()["payment"]["payment_id"]

    def surveys(self):
        return self.call("GET", "/surveys").json()["surveys"]

    def draft(self):
        assert self.call("POST", "/surveys/drafts").status_code == 200
        return self.surveys()

    def approve(self, survey_id, **extra):
        body = {"decision": "approved", "reviewer_confirmed": True, **extra}
        return self.call("POST", f"/surveys/{survey_id}/approval", body)

    def send(self, survey_id, body):
        return self.call("POST", f"/surveys/{survey_id}/send", body)

    def sent_survey(self):
        self.payment(self.borrower())
        survey_id = self.draft()[0]["survey_id"]
        self.approve(survey_id)
        assert self.send(survey_id, {"dry_run": False}).json()["sent"] == 1
        return survey_id

    def reply(self, text, message_id, token=TOKEN, phone=PHONE, message=None):
        return self.http.post(
            "/webhooks/green-api",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "typeWebhook": "incomingMessageReceived",
                "idMessage": message_id,
                "senderData": {"chatId": f"{phone}@c.us"},
                "messageData": message
                or {"typeMessage": "textMessage", "textMessageData": {"textMessage": text}},
            },
        )


@pytest.fixture
def world(monkeypatch):
    monkeypatch.setenv("GREEN_API_WEBHOOK_TOKEN", TOKEN)
    return World()


@pytest.mark.parametrize(
    ("text", "expected"),
    [("1", 1), (" 2. ", 2), ("3️⃣", 3), ("۴", 4), ("Option 2", 2), ("I need more time", 3),
     ("5", None), ("1 or 2", None), ("12", None), ("", None), ("I have paid 2 of them", None)],
)
def test_parse_choice(text, expected):
    assert parse_choice(text) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [("15 January", date(2027, 1, 15)), ("I can pay on 5th of Jan, 2027", date(2027, 1, 5)),
     ("Jan 15", date(2027, 1, 15)), ("28/12", date(2026, 12, 28)), ("05-01-27", date(2027, 1, 5)),
     ("2027-01-05", date(2027, 1, 5)), ("tomorrow", date(2026, 12, 25)), ("31 Dec", date(2026, 12, 31)),
     ("10 December", None), ("30 February", None), ("5 or 6 January", None), ("1 or 5 January", None),
     ("5 Jan or 9 Jan", None), ("next week", None), ("15 January 2030", None), ("1/2/2020", None)],
)
def test_parse_pay_date(text, expected):
    assert parse_pay_date(text, TODAY) == expected


def test_stop_must_be_the_whole_message():
    assert is_stop("STOP!") and is_stop("please stop")
    assert not is_stop("I cannot stop by the office")


def test_only_late_unpaid_payments_get_one_survey(world):
    customer = world.borrower()
    late = world.payment(customer)
    world.payment(customer, days=0)
    world.payment(customer, days=5)
    paid = world.payment(customer, days=-20)
    world.call("PATCH", f"/payments/{paid}", {"status": "paid"})

    surveys = world.draft()
    assert [s["payment_id"] for s in surveys] == [late]
    assert "PKR 45,000 was due on" in surveys[0]["message"]
    assert len(world.draft()) == 1


def test_sending_needs_approval_and_defaults_to_a_test(world):
    world.payment(world.borrower())
    survey_id = world.draft()[0]["survey_id"]
    unapproved = world.send(survey_id, {"dry_run": False}).json()
    assert (unapproved["sent"], unapproved["failed"]) == (0, 1)

    path = f"/surveys/{survey_id}/approval"
    assert world.call("POST", path, {"decision": "approved"}).status_code == 400
    assert world.approve(survey_id).status_code == 200
    for body in ({}, {"dry_run": None}, {"dry_run": "false"}):
        assert world.send(survey_id, body).json()["dry_run"] is True
    assert world.whatsapp.sent == []

    message = world.surveys()[0]["message"]
    assert world.send(survey_id, {"dry_run": False}).json()["sent"] == 1
    assert world.whatsapp.sent == [(PHONE, message)]
    assert world.send(survey_id, {"dry_run": False}).json()["sent"] == 0
    assert len(world.whatsapp.sent) == 1


def test_live_sending_is_refused_until_replies_can_be_verified(world, monkeypatch):
    world.payment(world.borrower())
    survey_id = world.draft()[0]["survey_id"]
    world.approve(survey_id)
    monkeypatch.setenv("GREEN_API_WEBHOOK_TOKEN", "")
    response = world.send(survey_id, {"dry_run": False})
    assert response.status_code == 503
    assert "GREEN_API_WEBHOOK_TOKEN" in response.json()["detail"]
    assert world.whatsapp.sent == []
    assert world.surveys()[0]["status"] == "approved"


def test_paid_or_second_open_survey_is_not_sent(world):
    customer = world.borrower()
    first, second = world.payment(customer, days=-9), world.payment(customer, days=-5)
    ids = {s["payment_id"]: s["survey_id"] for s in world.draft()}
    for survey_id in ids.values():
        world.approve(survey_id)
    assert world.send(ids[first], {"dry_run": False}).json()["sent"] == 1
    blocked = world.send(ids[second], {"dry_run": False}).json()
    assert "not answered an earlier survey" in blocked["errors"][0]
    world.call("PATCH", f"/payments/{second}", {"status": "paid"})
    assert "already marked as paid" in world.send(ids[second], {}).json()["errors"][0]


def test_failed_send_needs_explicit_retry(world):
    world.payment(world.borrower())
    survey_id = world.draft()[0]["survey_id"]
    world.approve(survey_id)
    world.whatsapp.fail = True
    assert world.send(survey_id, {"dry_run": False}).json()["failed"] == 1
    assert world.surveys()[0]["status"] == "failed"
    assert world.approve(survey_id).status_code == 400
    assert world.approve(survey_id, allow_retry_failed=True).status_code == 200


def test_reply_gets_one_followup_and_a_date_even_when_webhooks_repeat(world):
    world.sent_survey()
    for _ in range(2):
        assert world.reply("3", "in-1").status_code == 200
    assert [body for _, body in world.whatsapp.sent[1:]] == [FOLLOWUP_MESSAGE]
    assert world.surveys()[0]["status"] == "date_requested"

    promised = date.today() + timedelta(days=10)
    world.reply(promised.isoformat(), "in-2")
    survey = world.surveys()[0]
    assert (survey["status"], survey["answer"]) == ("answered", "needs_more_time")
    assert survey["promised_date"] == promised.isoformat()
    assert survey["attention"] == "needs_more_time"
    assert len(survey["replies"]) == 2
    assert len(world.whatsapp.sent) == 2
    assert world.call("GET", "/summary").json()["survey_attention_count"] == 1

    assert world.call("POST", f"/surveys/{survey['survey_id']}/handled").status_code == 200
    assert world.surveys()[0]["attention"] is None


def test_saying_paid_flags_the_payment_without_changing_it(world):
    world.sent_survey()
    world.reply("1", "in-1")
    survey = world.surveys()[0]
    assert survey["attention"] == "already_paid"
    assert survey["payment_status"] != "paid"
    assert len(world.whatsapp.sent) == 1


@pytest.mark.parametrize(
    "message",
    [{"typeMessage": "textMessage", "textMessageData": {"textMessage": "call me please"}},
     {"typeMessage": "audioMessage"}],
)
def test_unclear_and_voice_replies_go_to_a_person(world, message):
    world.sent_survey()
    world.reply("", "in-1", message=message)
    assert world.surveys()[0]["attention"] == "unclear_reply"


def test_stop_opts_the_phone_out_of_later_surveys(world):
    world.sent_survey()
    world.reply("STOP", "in-1")
    assert world.surveys()[0]["status"] == "opted_out"
    customer = world.surveys()[0]["customer_id"]
    world.payment(customer, days=-3)
    assert world.call("POST", "/surveys/drafts").json()["opted_out"] == 1
    assert len(world.surveys()) == 1


def test_untrusted_and_unrelated_messages_change_nothing(world, monkeypatch):
    world.sent_survey()
    assert world.reply("1", "in-1", token="wrong").status_code == 403
    world.reply("1", "in-2", phone="923009999999")
    quoted = {
        "typeMessage": "quotedMessage",
        "extendedTextMessageData": {"text": "1"},
        "quotedMessage": {"stanzaId": "some-reminder"},
    }
    world.reply("", "in-3", message=quoted)
    monkeypatch.setenv("GREEN_API_WEBHOOK_TOKEN", "")
    assert world.reply("1", "in-4").status_code == 200
    assert world.surveys()[0]["status"] == "sent"


def test_other_companies_cannot_see_or_send_surveys(world):
    survey_id = world.sent_survey()
    other_headers, other_workspace = world.register(
        "other@example.com", activation_code(world.http, world.headers, "other@example.com")
    )
    assert world.call("GET", "/surveys", headers=other_headers).status_code == 404
    world.headers, world.workspace = other_headers, other_workspace
    assert world.surveys() == []
    assert world.approve(survey_id).status_code == 404
    assert world.send(survey_id, {}).status_code == 404


def test_meta_uses_the_approved_template_and_signed_replies(monkeypatch):
    monkeypatch.setenv("WHATSAPP_APP_SECRET", "meta-secret")
    monkeypatch.setenv("WHATSAPP_SURVEY_TEMPLATE_NAME", "late_payment_survey")
    monkeypatch.setenv("WHATSAPP_SURVEY_TEMPLATE_LANGUAGE", "en")
    world = World("meta")
    world.sent_survey()
    template, language, params = world.whatsapp.sent[0][1]
    assert (template, language, params[:2]) == ("late_payment_survey", "en", ["Ayesha Khan", "PKR 45,000"])

    def post(value, secret="meta-secret"):
        raw = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode()
        signature = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
        return world.http.post(
            "/webhooks/whatsapp", content=raw, headers={"X-Hub-Signature-256": f"sha256={signature}"}
        )

    answer = {"messages": [{"id": "wamid.1", "from": PHONE, "type": "text", "text": {"body": "4"}}]}
    assert post(answer, "wrong").status_code == 403
    assert post({"statuses": [{"id": "out-1", "status": "delivered"}]}).status_code == 200
    assert world.surveys()[0]["delivery_status"] == "delivered"
    assert post(answer).status_code == 200
    assert world.surveys()[0]["attention"] == "amount_problem"
