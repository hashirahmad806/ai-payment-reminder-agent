"""What a borrower reads, and who must not be sent anything."""
from datetime import date, datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import create_app
from app.database.models import Base, Customer, Payment, Reminder
from app.services.message_service import generate_reminder_message, message_for
from app.tools.reminder_tools import set_reminder_approval_status
from app.services.reminder_service import _resolve_template_dispatch

KEY = "server-key-for-tests"


class Company:
    def __init__(self, currency):
        engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.http = TestClient(create_app(
            session_factory=sessionmaker(bind=engine, autoflush=False, expire_on_commit=False),
            target_engine=engine, seed_from_excel=False, api_key=KEY,
        ))
        body = {"email": "owner@example.com", "password": "test-password-1", "full_name": "Test Owner",
                "company_name": "Gulf Credit", "currency": currency}
        joined = self.http.post("/auth/register", json=body, headers={"X-API-Key": KEY}).json()
        self.headers = {"Authorization": f"Bearer {joined['token']}"}
        self.path = f"/workspaces/{joined['workspaces'][0]['id']}"

    def call(self, method, path, body=None):
        response = self.http.request(method, self.path + path, json=body, headers=self.headers)
        assert response.status_code == 200, response.text
        return response.json()

    def late_loan(self):
        customer = self.call("POST", "/customers", {"full_name": "Ayesha Khan", "phone": "+971500000001"})
        due = date.today() - timedelta(days=3)
        # No currency given: the company's own currency must be used, not a fixed one.
        return self.call("POST", "/payments", {
            "customer_id": customer["customer"]["customer_id"], "invoice_number": "G-1",
            "amount": 900, "due_date": str(due), "status": "overdue"})["payment"]

    def draft(self):
        self.call("POST", "/reminders/drafts", {})
        return self.call("GET", "/reminders")["reminders"]


@pytest.fixture
def gulf():
    return Company("AED")


@pytest.mark.parametrize("kind", ["overdue", "due_today", "upcoming"])
def test_every_reminder_names_the_lender_and_reads_naturally(kind):
    text = generate_reminder_message({
        "customer_name": "Ayesha Khan", "amount": 120000.0, "currency": "AED", "invoice_number": "G-1",
        "due_date": "2026-12-21", "reminder_type": kind, "lender": "Gulf Credit"})
    assert "Gulf Credit" in text
    assert "AED 120,000 " in text
    assert "21 December 2026" in text
    assert "PKR" not in text and "2026-12-21" not in text


def test_part_amounts_keep_their_decimals_and_older_records_still_work():
    text = generate_reminder_message({
        "customer_name": "Ayesha Khan", "amount": 900.5, "currency": "PKR", "invoice_number": "G-1",
        "due_date": "2026-12-21", "reminder_type": "overdue"})
    assert "PKR 900.50 " in text
    assert "None" not in text


def test_a_company_reminder_uses_its_own_name_and_currency(gulf):
    assert gulf.late_loan()["currency"] == "AED"
    message = gulf.draft()[0]["message"]
    assert "Gulf Credit" in message and "AED 900 " in message and "PKR" not in message


def test_meta_templates_use_the_loan_currency():
    loan = SimpleNamespace(amount=900.0, currency="AED", invoice_number="G-1", due_date=date(2026, 12, 21))
    _, values = _resolve_template_dispatch(
        effective_template="reminder", requested_language="en", use_default_language=True,
        customer=SimpleNamespace(full_name="Ayesha Khan"), payment=loan, templates_catalog=[])
    assert values["amount"] == "AED 900" and values["due_date"] == "21 December 2026"


def test_a_paid_loan_is_never_reminded_until_the_payment_is_undone(gulf):
    loan = gulf.late_loan()
    reminder = gulf.draft()[0]["reminder_id"]
    gulf.call("POST", f"/reminders/{reminder}/approval", {"decision": "approved", "reviewer_confirmed": True})
    assert gulf.call("POST", "/reminders/send", {"dry_run": True})["sent"] == 1

    gulf.call("PATCH", f"/payments/{loan['payment_id']}", {"status": "paid"})
    assert gulf.call("POST", "/reminders/send", {"dry_run": True})["total"] == 0
    assert gulf.call("POST", "/reminders/send", {"dry_run": True, "reminder_id": reminder})["total"] == 0
    assert gulf.call("GET", "/reminders")["reminders"] == []
    assert gulf.call("GET", "/summary")["approved_ready_count"] == 0

    gulf.call("PATCH", f"/payments/{loan['payment_id']}", {"status": "overdue"})
    assert gulf.call("GET", "/summary")["approved_ready_count"] == 1
    assert gulf.call("POST", "/reminders/send", {"dry_run": True})["sent"] == 1


def _overdue(days_late, **extra):
    today = date.today()
    return generate_reminder_message({
        "customer_name": "Ayesha Khan", "amount": 100.0, "currency": "PKR", "invoice_number": "G-1",
        "due_date": today - timedelta(days=days_late), "reminder_type": "overdue", **extra})


def test_wording_turns_firm_only_after_a_week_late():
    assert "earliest convenience" in _overdue(1)
    assert "earliest convenience" in _overdue(7)
    assert "still unpaid" in _overdue(8) and "earliest convenience" not in _overdue(8)


@pytest.mark.parametrize("status,firm", [("pending", True), ("failed", True), ("approved", False), ("sent", False)])
def test_an_approved_message_does_not_change_later(status, firm):
    approved = datetime.now() - timedelta(days=5)
    reminder = Reminder(reminder_type="overdue", status=status, approved_at=approved)
    payment = Payment(amount=100.0, currency="PKR", invoice_number="G-1", due_date=date.today() - timedelta(days=10))
    text = message_for(reminder, payment, Customer(full_name="Ayesha Khan"), None)
    assert ("still unpaid" in text) is firm


def test_approving_records_the_day():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    make = sessionmaker(bind=engine)
    with make() as db:
        db.add(Reminder(reminder_id=1, customer_id="C", payment_id="P", reminder_type="overdue", status="pending"))
        db.commit()
    set_reminder_approval_status(1, "approved", session_factory=make)
    with make() as db:
        assert db.get(Reminder, 1).approved_at.date() == date.today()
