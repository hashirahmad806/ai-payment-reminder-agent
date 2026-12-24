"""Adding borrowers from Excel, CSV and photos: reading, checking and saving."""
import io
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook, load_workbook
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database.models import Base
from app.importing import photo
from app.importing.fields import FieldProblem, clean_amount, clean_date, clean_phone, settle_dates
from app.importing.files import ImportProblem, read_spreadsheet
from app.main import create_app
from conftest import activation_code

HEADER = ["Name", "Phone", "Amount", "Return date"]
JPEG = b"\xff\xd8\xff" + b"0" * 20


@pytest.fixture
def client():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with TestClient(create_app(session_factory=factory, target_engine=engine, seed_from_excel=False, api_key="")) as http:
        yield http


@pytest.fixture
def company(client):
    return _register(client, "owner@example.com")


def _register(client, email, code=None, currency="PKR"):
    body = client.post(
        "/auth/register",
        json={"email": email, "password": "test-password-1", "full_name": "Test", "company_name": "Demo", "currency": currency, "activation_code": code},
    ).json()
    return {"Authorization": f"Bearer {body['token']}"}, f"/workspaces/{body['workspaces'][0]['id']}"


def _excel(*rows, before=()):
    book = Workbook()
    for row in (*before, *rows):
        book.active.append(row)
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def _row(**values):
    return {"full_name": "Ayesha Khan", "phone": "03001234567", "amount": "45000", "due_date": "2030-01-05", **values}


def _save(client, company, *rows, confirmed=True):
    headers, base = company
    return client.post(f"{base}/import/save", json={"rows": rows, "source": "file", "reviewer_confirmed": confirmed}, headers=headers)


def _loans(client, company):
    headers, base = company
    return client.get(f"{base}/payments", headers=headers).json()["payments"]


@pytest.mark.parametrize(
    "written",
    ["0300 1234567", "3001234567", "+92 300 1234567", "0092-300-1234567", "923001234567", "+92 0300 1234567", "۰۳۰۰۱۲۳۴۵۶۷"],
)
def test_pakistani_numbers_all_become_one_form(written):
    assert clean_phone(written, "PKR") == "+923001234567"


@pytest.mark.parametrize("written", ["", "12345", "0300 123456", "9.23E+11", "03001234567 / 03111234567", "ask brother"])
def test_unclear_numbers_are_left_for_a_person(written):
    with pytest.raises(FieldProblem):
        clean_phone(written, "PKR")


def test_local_numbers_are_not_completed_for_other_countries():
    with pytest.raises(FieldProblem):
        clean_phone("03001234567", "USD")
    assert clean_phone("+1 202 555 0143", "USD") == "+12025550143"


@pytest.mark.parametrize("written, amount", [("45000", 45000), ("PKR 45,000", 45000), ("Rs. 1,25,000/-", 125000), ("45000.50", 45000.5)])
def test_amounts(written, amount):
    assert clean_amount(written, "PKR") == amount


@pytest.mark.parametrize("written", ["", "0", "-500", "USD 500", "45.000,00", "4,5000", "45k"])
def test_unclear_amounts_are_refused(written):
    with pytest.raises(FieldProblem):
        clean_amount(written, "PKR")


@pytest.mark.parametrize("written", ["2026-12-25", "25/12/2026", "25-12-26", "25 Dec 2026", "25-Dec-26", "December 25, 2026", "25th December 2026", "46381"])
def test_dates(written):
    assert clean_date(written) == date(2026, 12, 25)


def test_a_clear_date_decides_how_the_whole_column_is_read():
    assert settle_dates(["03/04/2026", "04/25/2026"])[0] == ["2026-03-04", "2026-04-25"]
    assert settle_dates(["03/04/2026", "25/04/2026"])[0] == ["2026-04-03", "2026-04-25"]


def test_unclear_dates_are_explained_and_never_guessed_when_mixed():
    dates, notes = settle_dates(["03/04/2026"])
    assert dates == ["2026-04-03"] and "3 April 2026" in notes[0]
    dates, notes = settle_dates(["03/04/2026", "25/04/2026", "04/26/2026"])
    assert dates == ["", "2026-04-25", "2026-04-26"] and "left empty" in notes[0]


def test_excel_cells_keep_their_meaning():
    data = _excel(
        ["Client Name", "Mobile No.", "Loan Amount", "Balance", "Due Date", "Loan ID", "City"],
        ["Ayesha Khan", 3001234567, 90000, 45000.0, datetime(2030, 1, 5), 17, "Lahore"],
        [None, None, 90000, 45000, None, None, "Total"],
        before=[["Demo Finance"], []],
    )
    found = read_spreadsheet(data)
    assert found["rows"] == [
        {"full_name": "Ayesha Khan", "phone": "3001234567", "email": "", "amount": "45000", "due_date": "2030-01-05", "invoice_number": "17", "status": ""}
    ]
    assert "Balance" in found["notes"][0]
    assert "City" in found["notes"][1] and "Loan Amount" in found["notes"][1]


def test_csv_with_semicolons_and_a_paid_column():
    rows = read_spreadsheet("Name;Phone;Amount;Date;Paid\nAli;03001234567;500;25/12/2026;Yes\n".encode("utf-8-sig"))["rows"]
    assert rows[0]["status"] == "paid" and rows[0]["due_date"] == "2026-12-25"


@pytest.mark.parametrize(
    "data, words",
    [(b"", "empty"), (b"PK broken", "could not be opened"), (b"\xd0\xcf\x11\xe0", ".xlsx"), (b"%PDF\x00", "Use an Excel"), (b"City,Shop\nLahore,A\n", "No borrower list")],
)
def test_unusable_files_say_what_to_do(data, words):
    with pytest.raises(ImportProblem, match=words):
        read_spreadsheet(data)


def test_too_many_rows_are_refused_rather_than_cut_off():
    lines = "\n".join(f"Person {n},0300{n:07d},500,2030-01-01" for n in range(501))
    with pytest.raises(ImportProblem, match="more than 500"):
        read_spreadsheet(f"Name,Phone,Amount,Date\n{lines}".encode())


def test_reading_a_file_saves_nothing_and_saving_adds_everything(client, company):
    headers, base = company
    data = _excel(HEADER, ["Ayesha Khan", "03001234567", 45000, "2030-01-05"], ["Bilal Ahmed", "03001234568", 500, "2020-01-01"])
    read = client.post(f"{base}/import/read", content=data, headers=headers)
    assert read.status_code == 200, read.text
    assert [row["problems"] for row in read.json()["rows"]] == [{}, {}]
    assert _loans(client, company) == []

    fields = ("full_name", "phone", "email", "amount", "due_date", "invoice_number", "status")
    rows = [{field: row[field] for field in fields} for row in read.json()["rows"]]
    saved = _save(client, company, *rows).json()
    assert (saved["saved"], saved["borrowers_added"], saved["loans_added"]) == (True, 2, 2)
    assert {loan["customer_name"]: loan["status"] for loan in _loans(client, company)} == {"Ayesha Khan": "pending", "Bilal Ahmed": "overdue"}
    assert client.get(f"{base}/reminders", headers=headers).json()["reminders"] == []
    audit = client.get(f"{base}/audit", headers=headers).json()["events"]
    assert any(event["action"] == "borrowers.added" for event in audit)


def test_saving_needs_a_review(client, company):
    assert _save(client, company, _row(), confirmed=False).status_code == 400
    assert _loans(client, company) == []


def test_one_bad_row_stops_the_whole_list(client, company):
    body = _save(client, company, _row(), _row(full_name="Bilal", phone="12")).json()
    assert body["saved"] is False
    assert "phone" in body["rows"][1]["problems"]
    assert _loans(client, company) == []


def test_the_same_file_twice_adds_nothing_twice(client, company):
    assert _save(client, company, _row()).json()["saved"]
    again = _save(client, company, _row(phone="+92 300 1234567")).json()
    assert again["saved"] is False and "already in your list" in again["rows"][0]["problems"]["amount"]
    assert _save(client, company, _row(), _row()).json()["saved"] is False
    assert len(_loans(client, company)) == 1


def test_a_known_borrower_gets_the_new_loan(client, company):
    headers, base = company
    client.post(f"{base}/customers", json={"full_name": "Ayesha Khan", "phone": "0300 1234567"}, headers=headers)
    saved = _save(client, company, _row(), _row(due_date="2030-02-05")).json()
    assert (saved["borrowers_added"], saved["loans_added"]) == (0, 2)
    assert len({loan["customer_id"] for loan in _loans(client, company)}) == 1


def test_a_number_that_belongs_to_someone_else_is_stopped(client, company):
    _save(client, company, _row())
    row = _save(client, company, _row(full_name="Bilal Ahmed", amount="10")).json()["rows"][0]
    assert "belongs to Ayesha Khan" in row["problems"]["phone"]


def test_paid_loans_stay_paid_and_get_no_reminder(client, company):
    headers, base = company
    assert _save(client, company, _row(status="Paid", due_date="2020-01-05")).json()["saved"]
    assert _loans(client, company)[0]["status"] == "paid"
    assert client.get(f"{base}/due", headers=headers).json()["count"] == 0
    assert "status" in _save(client, company, _row(status="half", amount="7")).json()["rows"][0]["problems"]


def test_a_borrower_can_be_added_without_a_loan(client, company):
    saved = _save(client, company, {"full_name": "Sana", "phone": "03001234569"}).json()
    assert (saved["borrowers_added"], saved["loans_added"]) == (1, 0)


def test_given_and_made_invoice_numbers_never_clash(client, company):
    headers, base = company
    tail = base[-4:]
    saved = _save(client, company, _row(), _row(amount="9", invoice_number=f"INV-{tail}-0001"), _row(amount="8")).json()
    assert saved["saved"]
    numbers = [loan["invoice_number"] for loan in _loans(client, company)]
    assert len(set(numbers)) == 3
    assert "invoice_number" in _save(client, company, _row(amount="7", invoice_number=numbers[0])).json()["rows"][0]["problems"]


def test_other_companies_and_read_only_members_cannot_import(client, company):
    headers, base = company
    other, _ = _register(client, "other@example.com", activation_code(client, headers, "other@example.com"))
    assert _save(client, (other, base), _row()).status_code == 404
    invite = client.post(f"{base}/invitations", json={"email": "viewer@example.com", "role": "viewer"}, headers=headers).json()
    viewer = client.post(
        "/auth/register",
        json={"email": "viewer@example.com", "password": "test-password-1", "full_name": "V", "invite_token": invite["invite_token"]},
    ).json()
    reader = {"Authorization": f"Bearer {viewer['token']}"}
    assert _save(client, (reader, base), _row()).status_code == 403
    assert client.post(f"{base}/import/read", content=b"x", headers=reader).status_code == 403
    assert client.post(f"{base}/import/read", content=b"x").status_code == 401


def test_a_large_upload_is_refused(client, company):
    headers, base = company
    assert client.post(f"{base}/import/read", content=b"a" * (5 * 1024 * 1024 + 1), headers=headers).status_code == 413


def test_a_photo_is_read_and_checked_like_a_file(client, company, monkeypatch):
    headers, base = company
    reply = '{"rows": [{"full_name": "Ayesha Khan", "phone": "0300-1234567", "amount": "45,000/-", "due_date": "05/01/2030"}, {"full_name": "Bilal", "phone": null}]}'
    seen = []
    monkeypatch.setattr(photo, "ask_model", lambda url: seen.append(url) or reply)
    body = client.post(f"{base}/import/read", content=JPEG, headers=headers).json()
    assert seen[0].startswith("data:image/jpeg;base64,")
    assert body["source"] == "photo" and "Compare every line" in body["notes"][0]
    assert body["rows"][0]["phone"] == "+923001234567" and body["rows"][0]["amount"] == "45000"
    assert body["rows"][1]["problems"]["phone"] == "Add the WhatsApp number."


@pytest.mark.parametrize("reply", ["sorry", '{"rows": []}', '{"rows": ["x"]}', "{}"])
def test_an_unreadable_photo_asks_for_a_better_one(client, company, monkeypatch, reply):
    headers, base = company
    monkeypatch.setattr(photo, "ask_model", lambda url: reply)
    response = client.post(f"{base}/import/read", content=JPEG, headers=headers)
    assert response.status_code == 422 and "good light" in response.json()["detail"]


def test_photos_need_the_ai_key_and_have_an_hourly_limit(client, company, monkeypatch):
    headers, base = company
    assert client.post(f"{base}/import/read", content=JPEG, headers=headers).status_code == 503
    monkeypatch.setattr(photo, "PHOTOS_PER_HOUR", 1)
    assert client.post(f"{base}/import/read", content=JPEG, headers=headers).status_code == 429


def test_an_unpaid_loan_becomes_overdue_when_its_date_passes(client, company):
    headers, base = company
    customer = client.post(f"{base}/customers", json={"full_name": "A", "phone": "+923001234567"}, headers=headers).json()["customer"]
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    client.post(
        f"{base}/payments",
        json={"customer_id": customer["customer_id"], "amount": 700, "due_date": yesterday, "status": "pending"},
        headers=headers,
    )
    assert _loans(client, company)[0]["status"] == "overdue"
    assert client.get(f"{base}/summary", headers=headers).json()["overdue_exposure"] == 700
    assert client.get(f"{base}/payments?status=pending", headers=headers).json()["count"] == 0


def test_the_downloadable_template_is_read_as_it_is_filled_in():
    book = load_workbook(Path(__file__).parents[1] / "frontend" / "public" / "paypulse-borrowers-template.xlsx")
    book["Borrowers"].append(["Ayesha Khan", "03001234567", 45000, datetime(2030, 1, 5), "a@example.com", "L-1", "Paid"])
    out = io.BytesIO()
    book.save(out)
    found = read_spreadsheet(out.getvalue())
    assert found["notes"] == ["Amounts come from the column “Amount”."]
    assert found["rows"] == [
        {"full_name": "Ayesha Khan", "phone": "03001234567", "email": "a@example.com", "amount": "45000",
         "due_date": "2030-01-05", "invoice_number": "L-1", "status": "Paid"}
    ]


def test_a_compact_photo_reply_is_read_in_order(client, company, monkeypatch):
    headers, base = company
    reply = '{"rows":[["Ayesha Khan","0300-1234567","45,000/-","2030-01-05","","L-9",""],["Bilal","03001234568"]]}'
    monkeypatch.setattr(photo, "ask_model", lambda url: reply)
    rows = client.post(f"{base}/import/read", content=JPEG, headers=headers).json()["rows"]
    assert (rows[0]["amount"], rows[0]["due_date"], rows[0]["invoice_number"]) == ("45000", "2030-01-05", "L-9")
    assert rows[1]["full_name"] == "Bilal" and not rows[1]["has_loan"]
