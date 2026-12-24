"""Older databases are upgraded in place without losing anything."""
import os

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError

from app.database.connection import _normalize_database_url, ensure_database_schema
from app.database.models import Base

OLD_PAYMENTS = """
CREATE TABLE payments (
    payment_id VARCHAR(20) NOT NULL PRIMARY KEY,
    company_id VARCHAR(40),
    customer_id VARCHAR(20) NOT NULL REFERENCES customers (customer_id),
    invoice_number VARCHAR(50) NOT NULL UNIQUE,
    amount FLOAT NOT NULL,
    currency VARCHAR(10) NOT NULL,
    due_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL,
    paid_date DATE
)
"""
ADD_PAYMENT = (
    "INSERT INTO payments (payment_id, company_id, customer_id, invoice_number, amount, currency, due_date, status) "
    "VALUES (:id, :company, 'C1', :invoice, 10, 'PKR', '2026-01-01', 'pending')"
)


def _urls():
    yield "sqlite"
    if os.getenv("TEST_POSTGRES_URL"):
        yield "postgres"


@pytest.fixture(params=_urls())
def old_engine(request, tmp_path):
    if request.param == "sqlite":
        engine = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    else:
        engine = create_engine(_normalize_database_url(os.environ["TEST_POSTGRES_URL"]))
        Base.metadata.drop_all(engine)
    others = [t for t in Base.metadata.sorted_tables if t.name in {"companies", "customers"}]
    Base.metadata.create_all(engine, tables=others)
    with engine.begin() as conn:
        conn.execute(text(OLD_PAYMENTS))
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        for company in ("cmp_a", "cmp_b"):
            conn.execute(
                text("INSERT INTO companies (id, name, slug, onboarding_complete, created_at) VALUES (:c, :c, :c, false, '2026-01-01')"),
                {"c": company},
            )
        conn.execute(text("INSERT INTO customers (customer_id, full_name, phone) VALUES ('C1', 'Ayesha', '+923005550101')"))
        conn.execute(text(ADD_PAYMENT), {"id": "P1", "company": "cmp_a", "invoice": "INV-1"})
        conn.execute(text(ADD_PAYMENT), {"id": "P0", "company": None, "invoice": "OLD-1"})
        conn.execute(
            text(
                "INSERT INTO reminders (payment_id, customer_id, reminder_type, status) "
                "VALUES ('P1', 'C1', 'overdue', 'pending')"
            )
        )
    yield engine
    engine.dispose()


def _add(engine, **values):
    with engine.begin() as conn:
        conn.execute(text(ADD_PAYMENT), values)


def test_invoice_numbers_become_unique_per_company(old_engine):
    with pytest.raises(IntegrityError):
        _add(old_engine, id="P2", company="cmp_b", invoice="INV-1")

    ensure_database_schema(old_engine)
    ensure_database_schema(old_engine)  # running it again changes nothing

    _add(old_engine, id="P2", company="cmp_b", invoice="INV-1")
    with pytest.raises(IntegrityError):
        _add(old_engine, id="P3", company="cmp_a", invoice="INV-1")
    with pytest.raises(IntegrityError):
        _add(old_engine, id="P4", company=None, invoice="OLD-1")
    with old_engine.connect() as conn:
        rows = conn.execute(text("SELECT payment_id, invoice_number FROM payments ORDER BY payment_id")).all()
        joined = conn.execute(text("SELECT COUNT(*) FROM reminders r JOIN payments p ON p.payment_id = r.payment_id")).scalar()
        if old_engine.dialect.name == "sqlite":
            assert conn.execute(text("PRAGMA foreign_key_check")).all() == []
            assert conn.execute(text("PRAGMA integrity_check")).scalar() == "ok"
    assert [tuple(r) for r in rows] == [("P0", "OLD-1"), ("P1", "INV-1"), ("P2", "INV-1")]
    assert joined == 1
    assert {fk["referred_table"] for fk in inspect(old_engine).get_foreign_keys("reminders")} >= {"payments"}


def test_postgres_addresses_use_the_installed_driver():
    for given in ("postgres://u:p@h/db", "postgresql://u:p@h/db", "postgresql+psycopg://u:p@h/db"):
        assert _normalize_database_url(given) == "postgresql+psycopg://u:p@h/db"
    assert _normalize_database_url("sqlite:///x.db") == "sqlite:///x.db"
