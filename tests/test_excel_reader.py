from datetime import date
from pathlib import Path

from openpyxl import Workbook
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.data.data_validator import summarize_validation_errors, validate_all
from app.data.excel_reader import load_excel_data
from app.data.importer import import_excel_data
from app.database.models import Base, Customer, Payment


def _write_workbook(path: Path, customers: list[tuple], payments: list[tuple]) -> None:
    wb = Workbook()
    c_ws = wb.active
    c_ws.title = "Customers"
    c_ws.append(["customer_id", "full_name", "phone", "email"])
    for row in customers:
        c_ws.append(list(row))

    p_ws = wb.create_sheet("Payments")
    p_ws.append(
        [
            "payment_id",
            "customer_id",
            "invoice_number",
            "amount",
            "currency",
            "due_date",
            "status",
            "paid_date",
        ]
    )
    for row in payments:
        p_ws.append(list(row))

    wb.save(path)


def _create_memory_session_factory():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def test_load_excel_data_missing_and_empty(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        load_excel_data(tmp_path / "missing.xlsx")

    empty_file = tmp_path / "empty.xlsx"
    empty_file.write_bytes(b"")
    with pytest.raises(ValueError, match="empty"):
        load_excel_data(empty_file)


def test_load_sample_workbook_and_validate_clean() -> None:
    customers_df, payments_df = load_excel_data()
    assert len(customers_df) == 20
    assert len(payments_df) == 20
    assert customers_df["phone"].dtype.name == "string"

    report = validate_all(customers_df, payments_df)
    assert summarize_validation_errors(report) == {}


def test_importer_validates_and_imports_idempotently(tmp_path: Path) -> None:
    valid_path = tmp_path / "valid.xlsx"
    _write_workbook(
        valid_path,
        customers=[("C001", "Ali Khan", "03001234567", None)],
        payments=[
            ("P001", "C001", "INV-1", 15000.0, "PKR", date(2026, 12, 5), "pending", None)
        ],
    )
    session_factory = _create_memory_session_factory()

    first = import_excel_data(file_path=valid_path, session_factory=session_factory)
    assert first == (1, 1)

    second = import_excel_data(file_path=valid_path, session_factory=session_factory)
    assert second == (0, 0)

    # Invalid phone/amount must abort before inserting any rows
    bad_path = tmp_path / "invalid.xlsx"
    _write_workbook(
        bad_path,
        customers=[("C002", "Bad User", "123", "not-an-email")],
        payments=[
            ("P002", "C999", "INV-2", -10.0, "PKR", date(2026, 12, 5), "pending", None)
        ],
    )
    with pytest.raises(ValueError, match="Excel validation failed before import"):
        import_excel_data(file_path=bad_path, session_factory=session_factory)

    with session_factory() as session:
        assert session.query(Customer).count() == 1
        assert session.query(Payment).count() == 1
