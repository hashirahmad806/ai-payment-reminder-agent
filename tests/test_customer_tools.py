from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database.models import Base, Customer, Payment, Reminder
from app.tools.customer_tools import (
    get_customer_by_id,
    get_customer_payments,
    search_customers,
)
from app.tools.payment_tools import (
    get_overdue_payments,
    get_payments_by_status,
    get_pending_payments,
    get_total_outstanding,
)
from app.tools.reminder_tools import (
    create_reminder_records,
    get_payments_needing_reminders,
    set_reminder_approval_status,
)
from app.tools.report_tools import (
    generate_reminder_report,
    get_reminder_history,
    get_reminder_status_summary,
)


def _create_seeded_session_factory():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )

    today = date(2026, 12, 2)
    with session_factory() as session:
        session.add_all(
            [
                Customer(
                    customer_id="C001",
                    full_name="Ali Khan",
                    phone="923001234567",
                    email="ali@example.com",
                ),
                Customer(
                    customer_id="C002",
                    full_name="Sara Malik",
                    phone="923012345678",
                    email="sara@example.com",
                ),
            ]
        )
        session.add_all(
            [
                Payment(
                    payment_id="P001",
                    customer_id="C001",
                    invoice_number="INV-1",
                    amount=15000.0,
                    currency="PKR",
                    due_date=today - timedelta(days=2),
                    status="overdue",
                ),
                Payment(
                    payment_id="P002",
                    customer_id="C001",
                    invoice_number="INV-2",
                    amount=10000.0,
                    currency="PKR",
                    due_date=today,
                    status="pending",
                ),
                Payment(
                    payment_id="P003",
                    customer_id="C002",
                    invoice_number="INV-3",
                    amount=20000.0,
                    currency="PKR",
                    due_date=today + timedelta(days=2),
                    status="pending",
                ),
                Payment(
                    payment_id="P004",
                    customer_id="C002",
                    invoice_number="INV-4",
                    amount=5000.0,
                    currency="PKR",
                    due_date=today - timedelta(days=5),
                    status="paid",
                    paid_date=today - timedelta(days=5),
                ),
            ]
        )
        session.commit()

    return session_factory, today


def test_customer_and_payment_queries() -> None:
    session_factory, _ = _create_seeded_session_factory()

    customer = get_customer_by_id("C001", session_factory=session_factory)
    assert customer is not None
    assert customer["full_name"] == "Ali Khan"
    assert get_customer_by_id("C999", session_factory=session_factory) is None

    matches = search_customers("sara", session_factory=session_factory)
    assert len(matches) == 1
    assert matches[0]["customer_id"] == "C002"

    c1_payments = get_customer_payments("C001", session_factory=session_factory)
    assert [p["payment_id"] for p in c1_payments] == ["P001", "P002"]

    assert len(get_pending_payments(session_factory=session_factory)) == 2
    assert len(get_overdue_payments(session_factory=session_factory)) == 1
    assert len(get_payments_by_status("paid", session_factory=session_factory)) == 1
    assert get_total_outstanding(session_factory=session_factory) == 45000.0


def test_reminder_classification_creation_approval_and_reports() -> None:
    session_factory, today = _create_seeded_session_factory()

    eligible = get_payments_needing_reminders(
        today_date=today,
        upcoming_days=3,
        session_factory=session_factory,
    )
    assert [(item["payment_id"], item["reminder_type"]) for item in eligible] == [
        ("P001", "overdue"),
        ("P002", "due_today"),
        ("P003", "upcoming"),
    ]

    first_run = create_reminder_records(
        today_date=today,
        upcoming_days=3,
        session_factory=session_factory,
    )
    assert first_run == {"new_reminders": 3, "skipped_duplicates": 0}

    second_run = create_reminder_records(
        today_date=today,
        upcoming_days=3,
        session_factory=session_factory,
    )
    assert second_run == {"new_reminders": 0, "skipped_duplicates": 3}

    summary = get_reminder_status_summary(session_factory=session_factory)
    assert summary == {"pending": 3}

    approved = set_reminder_approval_status(1, "approved", session_factory=session_factory)
    assert approved["status"] == "approved"

    with pytest.raises(ValueError, match="current status is 'approved'"):
        set_reminder_approval_status(1, "rejected", session_factory=session_factory)

    history = get_reminder_history(status="approved", session_factory=session_factory)
    assert len(history) == 1
    assert history[0]["customer_name"] == "Ali Khan"
    assert "INV-1" in history[0]["message"]

    report = generate_reminder_report(session_factory=session_factory)
    assert report["total_payments"] == 4
    assert report["total_outstanding_amount"] == 45000.0
    assert report["pending_approval_count"] == 2
    assert report["approved_ready_to_send_count"] == 1
