"""Automatic sending: only loans nearly due, once, in daytime, and only when switched on."""
from datetime import date, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.database.models import AuditEvent, Company, Customer, Payment, Reminder, SurveyOptOut
from app.agent.workspace_chat import build_tools
from app.integrations.whatsapp import GreenAPIClient
from app.services.survey_service import InboundMessage, record_reply
from app.services.auto_reminders import is_switched_on_here, run_auto_reminders
from app.services.reminder_service import AUTO_SENDING, send_approved_reminders
from tests.test_client_access import Site

NOON = datetime.combine(date.today(), datetime.min.time()).replace(hour=12)


class Outbox(GreenAPIClient):
    provider_name = "green_api"
    check_health_before_send = False

    def __init__(self, fail=False):
        self.sent, self.fail = [], fail

    def send_text_message(self, recipient_phone, body):
        if self.fail:
            raise RuntimeError("phone not on WhatsApp")
        self.sent.append((recipient_phone, body))
        return SimpleNamespace(message_id=f"m{len(self.sent)}", recipient=recipient_phone)


@pytest.fixture
def company(monkeypatch):
    # The owner's company sends from the server's own account.
    site = Site()
    headers = site.owner()
    company_id = site.http.get("/workspaces", headers=headers).json()["workspaces"][0]["id"]
    monkeypatch.setattr("app.services.auto_reminders.has_whatsapp", lambda db, cid: True)
    return site, headers, company_id


def switch_on(site, headers, company_id, **choice):
    body = {"settings": {"auto_reminders": {"enabled": True, **choice}}}
    return site.http.patch(f"/workspaces/{company_id}", json=body, headers=headers)


def loan(site, company_id, name, days, status="pending", phone="03001234567"):
    with site.db() as db:
        db.add(Customer(customer_id=name, company_id=company_id, full_name=name, phone=phone, email=f"{name}@example.com"))
        db.add(Payment(payment_id=f"p-{name}", company_id=company_id, customer_id=name, invoice_number=f"INV-{name}",
                       amount=100.0, currency="PKR", due_date=date.today() + timedelta(days=days), status=status))
        db.commit()


def run(site, outbox, now=NOON):
    return run_auto_reminders(site.db, outbox, now=now, pause=lambda seconds: None)


def reminders(site):
    with site.db() as db:
        return {r.payment_id: r.status for r in db.query(Reminder).all()}


def test_nothing_is_sent_until_a_company_switches_it_on(company):
    site, _, company_id = company
    loan(site, company_id, "Ali", 1)
    outbox = Outbox()
    assert run(site, outbox) == {"sent": 0, "failed": 0}
    assert outbox.sent == [] and reminders(site) == {}


def test_only_loans_due_within_the_chosen_days_are_sent_once(company):
    site, headers, company_id = company
    for name, days, status in [("Today", 0, "pending"), ("Two", 2, "pending"), ("Three", 3, "pending"),
                               ("Late", -1, "overdue"), ("Paid", 1, "paid")]:
        loan(site, company_id, name, days, status)
    assert switch_on(site, headers, company_id, days_before=2).status_code == 200
    outbox = Outbox()
    assert run(site, outbox) == {"sent": 2, "failed": 0}
    assert reminders(site) == {"p-Today": "sent", "p-Two": "sent"}
    assert "is due today" in outbox.sent[0][1] and "Owner Co" in outbox.sent[0][1]
    assert run(site, outbox) == {"sent": 0, "failed": 0} and len(outbox.sent) == 2
    with site.db() as db:
        assert db.query(AuditEvent).filter(AuditEvent.action == "reminders.auto_sent").count() == 1


def test_a_message_already_sent_is_not_repeated_on_the_due_day(company):
    site, headers, company_id = company
    loan(site, company_id, "Ali", 0)
    with site.db() as db:
        db.add(Reminder(company_id=company_id, customer_id="Ali", payment_id="p-Ali", reminder_type="upcoming", status="sent"))
        db.commit()
    switch_on(site, headers, company_id)
    outbox = Outbox()
    run(site, outbox)
    assert outbox.sent == []


@pytest.mark.parametrize("status", ["rejected", "failed"])
def test_a_rejected_or_failed_reminder_is_left_alone(company, status):
    site, headers, company_id = company
    loan(site, company_id, "Ali", 1)
    with site.db() as db:
        db.add(Reminder(company_id=company_id, customer_id="Ali", payment_id="p-Ali", reminder_type="upcoming", status=status))
        db.commit()
    switch_on(site, headers, company_id)
    outbox = Outbox()
    run(site, outbox)
    assert outbox.sent == [] and reminders(site) == {"p-Ali": status}


def test_a_failure_is_recorded_and_not_retried(company):
    site, headers, company_id = company
    loan(site, company_id, "Ali", 1)
    switch_on(site, headers, company_id)
    assert run(site, Outbox(fail=True)) == {"sent": 0, "failed": 1}
    outbox = Outbox()
    run(site, outbox)
    assert outbox.sent == [] and reminders(site) == {"p-Ali": "failed"}


def test_no_messages_at_night_or_to_someone_who_asked_to_stop(company):
    site, headers, company_id = company
    loan(site, company_id, "Ali", 1)
    switch_on(site, headers, company_id)
    outbox = Outbox()
    for hour in (8, 20, 23):
        run(site, outbox, now=NOON.replace(hour=hour))
    with site.db() as db:
        db.add(SurveyOptOut(phone="923001234567"))
        db.commit()
    run(site, outbox)
    assert outbox.sent == []


def test_send_all_approved_skips_one_being_sent_automatically(company):
    site, _, company_id = company
    loan(site, company_id, "Ali", 1)
    with site.db() as db:
        db.add(Reminder(company_id=company_id, customer_id="Ali", payment_id="p-Ali", reminder_type="upcoming",
                        status="approved", delivery_status=AUTO_SENDING))
        db.commit()
    outbox = Outbox()
    send_approved_reminders(client=outbox, session_factory=site.db, company_id=company_id, verbose=False)
    assert outbox.sent == []


def test_the_setting_is_checked_and_needs_whatsapp(company, monkeypatch):
    site, headers, company_id = company
    assert switch_on(site, headers, company_id, days_before=9).status_code == 400
    monkeypatch.setattr("app.workspace_api.has_whatsapp", lambda db, cid: False)
    assert switch_on(site, headers, company_id).status_code == 409
    with site.db() as db:
        assert "auto_reminders" not in (db.get(Company, company_id).settings or {})


def test_only_the_hosted_server_sends_by_itself(monkeypatch):
    monkeypatch.delenv("RENDER", raising=False)
    monkeypatch.delenv("AUTO_REMINDERS", raising=False)
    assert not is_switched_on_here()
    monkeypatch.setenv("RENDER", "true")
    assert is_switched_on_here()
    monkeypatch.setenv("AUTO_REMINDERS", "off")
    assert not is_switched_on_here()


def test_stop_from_someone_who_only_had_a_reminder_is_remembered(company):
    site, headers, company_id = company
    loan(site, company_id, "Ali", 1)
    switch_on(site, headers, company_id)
    run(site, Outbox())
    record_reply(InboundMessage(message_id="in1", phone="923001234567", text="STOP", kind="textMessage"), site.db)
    with site.db() as db:
        assert db.get(SurveyOptOut, "923001234567") is not None


def test_the_agent_drafts_but_never_sends(company):
    site, _, company_id = company
    loan(site, company_id, "Ali", -3, "overdue")
    assert "prepare_reminder" not in [t.name for t in build_tools(site.db, company_id)]
    prepare = {t.name: t for t in build_tools(site.db, company_id, can_draft=True)}["prepare_reminder"]
    first = prepare.invoke({"name": "ali"})
    assert first["prepared"] and not first["sent"] and "INV-Ali" in first["message"]
    assert prepare.invoke({"name": "ali"})["prepared"]
    assert reminders(site) == {"p-Ali": "pending"}
    assert not prepare.invoke({"name": "nobody"})["prepared"]
