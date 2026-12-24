"""Check borrower rows against a company's loan book and save them all together."""
from __future__ import annotations

from collections.abc import Callable, Iterator
from datetime import date
from itertools import count
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.models import Company, Customer, Payment, User
from app.identity.service import write_audit
from app.importing.fields import (
    FieldProblem,
    clean_amount,
    clean_date,
    clean_email,
    clean_name,
    clean_phone,
    clean_status,
)


def _phone_key(phone: str, currency: str) -> str:
    try:
        return clean_phone(phone, currency)
    except FieldProblem:
        return phone.strip()


def _same_name(one: str, other: str) -> bool:
    return " ".join(one.lower().split()) == " ".join(other.lower().split())


class _Book:
    """The company's borrowers and loans, plus the rows accepted so far."""

    def __init__(self, db: Session, company: Company) -> None:
        self.currency = (company.currency or "PKR").upper()
        self.customers: dict[str, Customer] = {}
        phones: dict[str, str] = {}
        for customer in db.scalars(select(Customer).where(Customer.company_id == company.id)):
            phones[customer.customer_id] = key = _phone_key(customer.phone, self.currency)
            self.customers.setdefault(key, customer)
        self.names = {phone: customer.full_name for phone, customer in self.customers.items()}
        self.emails = {c.email.lower(): phone for phone, c in self.customers.items() if c.email}
        self.invoices: set[str] = set()
        self.loans: dict[tuple[str, float, str], set[str]] = {}
        for payment in db.scalars(select(Payment).where(Payment.company_id == company.id)):
            self.remember(phones.get(payment.customer_id, ""), payment.amount, payment.due_date.isoformat(), payment.invoice_number)

    def remember(self, phone: str, amount: float, due: str, invoice: str) -> None:
        if invoice:
            self.invoices.add(invoice.lower())
        self.loans.setdefault((phone, amount, due), set()).add(invoice.lower())


def _check_row(raw: dict[str, str], book: _Book) -> dict[str, Any]:
    problems: dict[str, str] = {}
    values: dict[str, Any] = {}

    def take(field: str, clean: Callable[[], Any]) -> None:
        try:
            values[field] = clean()
        except FieldProblem as exc:
            values[field] = None
            problems[field] = str(exc)

    has_loan = any(raw[field].strip() for field in ("amount", "due_date", "invoice_number", "status"))
    take("full_name", lambda: clean_name(raw["full_name"]))
    take("phone", lambda: clean_phone(raw["phone"], book.currency))
    take("email", lambda: clean_email(raw["email"]))
    if has_loan:
        take("amount", lambda: clean_amount(raw["amount"], book.currency))
        take("due_date", lambda: clean_date(raw["due_date"]).isoformat())
        take("status", lambda: "paid" if clean_status(raw["status"]) else "pending")
    invoice = " ".join(raw["invoice_number"].split())
    if len(invoice) > 50:
        problems["invoice_number"] = "This invoice number is too long."

    phone = values["phone"]
    known = book.names.get(phone) if phone else None
    if known and values["full_name"] and not _same_name(known, values["full_name"]):
        problems["phone"] = f"This number already belongs to {known}. Correct the name or the number."
    elif known and not has_loan:
        problems["phone"] = f"{known} is already in your list. Add an amount and a date to record a loan."
    if values["email"] and not known and values["email"] in book.emails:
        problems["email"] = f"{book.names[book.emails[values['email']]]} already uses this email."
    if has_loan and not problems:
        same = book.loans.get((phone, values["amount"], values["due_date"]))
        if same is not None and (not invoice or invoice.lower() in same):
            problems["amount"] = "This loan is already in your list, with the same amount and date."
        elif invoice and invoice.lower() in book.invoices:
            problems["invoice_number"] = "Another loan already uses this invoice number."

    if not problems:
        book.names.setdefault(phone, values["full_name"])
        if values["email"]:
            book.emails.setdefault(values["email"], phone)
        if has_loan:
            book.remember(phone, values["amount"], values["due_date"], invoice)

    shown = {field: raw[field] if values.get(field) is None else str(values[field]) for field in raw}
    if values.get("amount") is not None:
        shown["amount"] = f"{values['amount']:.2f}".removesuffix(".00")
    return {
        **shown,
        "invoice_number": invoice,
        "has_loan": has_loan,
        "known_borrower": bool(known),
        "problems": problems,
    }


def check_rows(db: Session, company: Company, rows: list[dict[str, str]]) -> list[dict[str, Any]]:
    book = _Book(db, company)
    return [_check_row(row, book) for row in rows]


def _free(taken: set[str], pattern: Callable[[int], str]) -> Iterator[str]:
    return (made for made in (pattern(n) for n in count(1)) if made.lower() not in taken)


def save_rows(db: Session, company: Company, actor: User, rows: list[dict[str, str]], source: str) -> dict[str, Any]:
    """Save every row, or none if any row still has a problem."""
    book = _Book(db, company)
    customers = dict(book.customers)
    invoices = set(book.invoices)
    checked = [_check_row(row, book) for row in rows]
    result: dict[str, Any] = {"saved": False, "rows": checked, "borrowers_added": 0, "loans_added": 0}
    if any(row["problems"] for row in checked):
        return result

    tail = company.id[-4:]
    # Another company can share the ending, so ids are compared across all of them.
    taken = {
        value.lower()
        for column in (Customer.customer_id, Payment.payment_id)
        for value in db.scalars(select(column).where(column.endswith(f"-{tail}", autoescape=True)))
    }
    customer_ids = _free(taken, lambda n: f"C{n:04d}-{tail}")
    payment_ids = _free(taken, lambda n: f"P{n:04d}-{tail}")
    given = {row["invoice_number"].lower() for row in checked if row["invoice_number"]}
    invoice_numbers = _free(invoices | given, lambda n: f"INV-{tail}-{n:04d}")
    today = date.today()

    try:
        for row in checked:
            if row["phone"] in customers:
                continue
            customer = Customer(
                customer_id=next(customer_ids),
                company_id=company.id,
                full_name=row["full_name"],
                phone=row["phone"],
                email=row["email"] or None,
            )
            customers[row["phone"]] = customer
            db.add(customer)
            result["borrowers_added"] += 1
        db.flush()
        for row in checked:
            if not row["has_loan"]:
                continue
            due = date.fromisoformat(row["due_date"])
            paid = row["status"] == "paid"
            db.add(
                Payment(
                    payment_id=next(payment_ids),
                    company_id=company.id,
                    customer_id=customers[row["phone"]].customer_id,
                    invoice_number=row["invoice_number"] or next(invoice_numbers),
                    amount=float(row["amount"]),
                    currency=book.currency,
                    due_date=due,
                    # The list says it is paid but not when, so no paid date is made up.
                    status="paid" if paid else "overdue" if due < today else "pending",
                )
            )
            result["loans_added"] += 1
        write_audit(
            db,
            company_id=company.id,
            actor_user_id=actor.id,
            action="borrowers.added",
            target=source,
            metadata={"borrowers": result["borrowers_added"], "loans": result["loans_added"]},
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Someone else was adding borrowers at the same moment. Nothing was saved. Try again."
        ) from exc
    return {**result, "saved": True}
