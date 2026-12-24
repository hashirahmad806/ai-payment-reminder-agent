"""Read borrower rows from an Excel or CSV file. Nothing is written to disk."""
from __future__ import annotations

import csv
import io
import re
import zipfile
from collections.abc import Iterable, Iterator
from datetime import date, datetime
from typing import Any

from openpyxl import load_workbook

from app.importing.fields import settle_dates

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_UNPACKED_BYTES = 60 * 1024 * 1024
MAX_ROWS = 500
MAX_LINES = 20_000
FIELDS = ("full_name", "phone", "email", "amount", "due_date", "invoice_number", "status")

# Earlier names win: what is still owed is a better reminder amount than the original loan.
COLUMN_NAMES: dict[str, tuple[str, ...]] = {
    "full_name": ("full name", "borrower name", "customer name", "client name", "borrower", "customer", "client", "name", "member name", "party name"),
    "phone": ("whatsapp number", "whatsapp no", "whatsapp", "phone number", "phone no", "phone", "mobile number", "mobile no", "mobile", "cell number", "cell no", "cell", "contact number", "contact no", "contact"),
    "email": ("email", "email address", "e mail", "mail"),
    "amount": ("amount due", "balance due", "remaining amount", "remaining balance", "outstanding amount", "outstanding", "remaining", "balance", "installment amount", "instalment amount", "installment", "instalment", "amount", "loan amount", "total amount", "total", "loan"),
    "due_date": ("return date", "due date", "next due date", "payment date due", "repayment date", "installment date", "instalment date", "due", "due on", "date due", "date"),
    "invoice_number": ("invoice number", "invoice no", "invoice", "loan number", "loan no", "loan id", "reference", "ref", "ref no", "account number", "account no"),
    "status": ("status", "payment status", "loan status", "paid"),
}


class ImportProblem(ValueError):
    """The file or photo cannot be read. The message is shown to the user."""


def _header_key(value: Any) -> str:
    text = re.sub(r"\(.*?\)", " ", _cell_text(value).lower())
    return re.sub(r"[^a-z]+", " ", text).strip()


def _cell_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, (datetime, date)):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _match_columns(cells: list[Any]) -> dict[str, int]:
    keys = [_header_key(cell) for cell in cells]
    found: dict[str, int] = {}
    for field, names in COLUMN_NAMES.items():
        match = next((keys.index(name) for name in names if name in keys), None)
        if match is not None:
            found[field] = match
    return found


def _excel_sheets(data: bytes) -> Iterator[Iterable[tuple[Any, ...]]]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(item.file_size for item in archive.infolist()) > MAX_UNPACKED_BYTES:
                raise ImportProblem("This Excel file is too large. Copy the borrower list into a new file.")
        book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except ImportProblem:
        raise
    except Exception as exc:
        raise ImportProblem("This Excel file could not be opened. If it has a password, remove it and try again.") from exc
    try:
        for sheet in book.worksheets:
            yield sheet.iter_rows(values_only=True, max_row=MAX_LINES)
    finally:
        book.close()


def _csv_sheet(data: bytes) -> list[list[str]]:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("cp1252", errors="replace")
    first = next((line for line in text.splitlines() if line.strip()), "")
    delimiter = max(",;\t", key=first.count)
    try:
        return list(csv.reader(io.StringIO(text), delimiter=delimiter))[:MAX_LINES]
    except csv.Error as exc:
        raise ImportProblem("This CSV file could not be read. Save it again from Excel and try once more.") from exc


def read_spreadsheet(data: bytes) -> dict[str, Any]:
    """Return {"rows": [...], "notes": [...]} with every value as text."""
    if not data:
        raise ImportProblem("This file is empty.")
    if len(data) > MAX_FILE_BYTES:
        raise ImportProblem("This file is larger than 5 MB. Split it into smaller files.")
    if data.startswith(b"\xd0\xcf\x11\xe0"):
        raise ImportProblem("This is an old Excel file or has a password. In Excel, choose Save As and pick .xlsx.")
    if data.startswith(b"PK"):
        sheets: Iterable[Iterable[Any]] = _excel_sheets(data)
    elif b"\x00" in data[:4096]:
        raise ImportProblem("Use an Excel (.xlsx) or CSV file.")
    else:
        sheets = [_csv_sheet(data)]

    for sheet in sheets:
        lines = iter(sheet)
        for _, cells in zip(range(15), lines):
            columns = _match_columns(list(cells))
            if "full_name" in columns and "phone" in columns:
                return _collect(list(cells), columns, lines)
    raise ImportProblem("No borrower list was found. The first row needs column names such as Name, Phone, Amount and Return date.")


def _collect(header: list[Any], columns: dict[str, int], lines: Iterable[Any]) -> dict[str, Any]:
    rows: list[dict[str, str]] = []
    for cells in lines:
        row = {field: _cell_text(cells[at])[:200] if (at := columns.get(field)) is not None and at < len(cells) else "" for field in FIELDS}
        # A line with neither a name nor a phone is blank space or a total.
        if not row["full_name"] and not row["phone"]:
            continue
        rows.append(row)
        if len(rows) > MAX_ROWS:
            raise ImportProblem(f"This file has more than {MAX_ROWS} borrowers. Split it into smaller files.")
    if not rows:
        raise ImportProblem("The column names were found, but there are no borrowers under them.")
    if columns.get("status") is not None and _header_key(header[columns["status"]]) == "paid":
        words = {"yes": "paid", "y": "paid", "no": "unpaid", "n": "unpaid"}
        for row in rows:
            row["status"] = words.get(row["status"].lower(), row["status"])
    unused = [_cell_text(cell) for at, cell in enumerate(header) if _cell_text(cell) and at not in columns.values()]
    notes = [f"Columns not used: {', '.join(unused[:8])}."] if unused else []
    if "amount" in columns:
        notes.insert(0, f"Amounts come from the column “{_cell_text(header[columns['amount']])}”.")
    return finish_rows(rows, notes)


def finish_rows(rows: list[dict[str, str]], notes: list[str]) -> dict[str, Any]:
    dates, date_notes = settle_dates([row["due_date"] for row in rows])
    for row, settled in zip(rows, dates):
        row["due_date"] = settled
    return {"rows": rows, "notes": [*notes, *date_notes]}
