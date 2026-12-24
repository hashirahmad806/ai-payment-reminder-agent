"""Turn what people write in spreadsheets and registers into clean values, or say why not."""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta

from email_validator import EmailNotValidError, validate_email

PAID_WORDS = {"paid", "cleared", "received", "settled", "closed", "complete", "completed", "recovered"}
OPEN_WORDS = {"", "unpaid", "not paid", "pending", "due", "overdue", "late", "open", "active", "outstanding", "upcoming"}
DATE_FORMATS = ("%d %b %Y", "%d %B %Y", "%b %d %Y", "%B %d %Y", "%d %b %y", "%d %B %y")
NUMERIC_DATE = re.compile(r"(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})")


class FieldProblem(ValueError):
    """The value needs a person to fix it. The message says how."""


def tidy(value: str) -> str:
    """Single spaces, and ordinary digits in place of Urdu and Arabic ones."""
    text = "".join(str(int(ch)) if ch.isdecimal() and not ch.isascii() else ch for ch in value)
    return re.sub(r"\s+", " ", text).strip()


def clean_name(value: str) -> str:
    name = tidy(value)
    if not name:
        raise FieldProblem("Add the borrower's name.")
    if len(name) > 100:
        raise FieldProblem("This name is too long. Use 100 letters or fewer.")
    return name


def clean_phone(value: str, currency: str) -> str:
    """International form, such as +923001234567. Local Pakistani numbers are completed for PKR companies."""
    text = tidy(value)
    if not text:
        raise FieldProblem("Add the WhatsApp number.")
    if re.search(r"\dE\+?\d", text, re.IGNORECASE):
        raise FieldProblem("Excel shortened this number. Type it again in full.")
    if not re.fullmatch(r"\+?[\d\s().\-/]+", text):
        raise FieldProblem("Use only one phone number, without letters.")
    digits = re.sub(r"\D", "", text)
    international = text.startswith("+")
    if not international and digits.startswith("00"):
        digits, international = digits[2:], True
    if not international and currency == "PKR" and re.fullmatch(r"0?3\d{9}", digits):
        digits, international = f"92{digits[-10:]}", True
    # Excel drops the plus sign from a full number.
    if not international and not digits.startswith("0") and 11 <= len(digits) <= 15:
        international = True
    if not international and currency == "PKR" and digits.startswith("03"):
        raise FieldProblem("A mobile number has 11 digits, like 0300 1234567.")
    if not international:
        raise FieldProblem("Add the country code, for example +92 300 1234567.")
    if digits.startswith("920"):
        digits = f"92{digits[3:]}"
    if not 8 <= len(digits) <= 15 or (digits.startswith("92") and len(digits) != 12):
        raise FieldProblem("This phone number has the wrong number of digits.")
    return f"+{digits}"


def clean_email(value: str) -> str | None:
    text = tidy(value)
    if not text or text in {"-", "n/a", "N/A"}:
        return None
    try:
        return validate_email(text, check_deliverability=False).normalized.lower()
    except EmailNotValidError as exc:
        raise FieldProblem("This email address is not complete. Fix it or leave it empty.") from exc


def clean_amount(value: str, currency: str) -> float:
    text = tidy(value)
    if not text:
        raise FieldProblem("Add the amount.")
    own = [re.escape(currency)] + ([r"rs\.?", r"rupees", "₨"] if currency in {"PKR", "INR"} else [])
    bare = re.sub(rf"^(?:{'|'.join(own)})\s*|\s*(?:{'|'.join(own)})$", "", text, flags=re.IGNORECASE)
    bare = re.sub(r"\s*/[-=]?$", "", bare).strip()
    if re.search(r"[A-Za-z$€£₹]", bare):
        raise FieldProblem(f"Write the amount in {currency}, using numbers only.")
    # Accepts 125,000 and the South Asian 1,25,000.
    if not re.fullmatch(r"\d+(?:\.\d{1,2})?|\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d{1,2})?", bare):
        raise FieldProblem("This amount is not clear. Write it like 45000 or 45,000.")
    amount = float(bare.replace(",", ""))
    if amount <= 0:
        raise FieldProblem("The amount must be more than zero.")
    if amount >= 1e12:
        raise FieldProblem("This amount is too large. Check the digits.")
    return amount


def _checked(year: int, month: int, day: int) -> date:
    if year < 100:
        year += 2000
    try:
        found = date(year, month, day)
    except ValueError as exc:
        raise FieldProblem("This date does not exist. Check the day and month.") from exc
    if not 2000 <= found.year <= 2100:
        raise FieldProblem("Check the year of this date.")
    return found


def clean_date(value: str, month_first: bool = False) -> date:
    text = tidy(value)
    if not text:
        raise FieldProblem("Add the return date.")
    iso = re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]\d{2}:\d{2}.*)?", text)
    if iso:
        return _checked(*(int(part) for part in iso.groups()))
    numeric = NUMERIC_DATE.fullmatch(text)
    if numeric:
        first, second, year = (int(part) for part in numeric.groups())
        day, month = (second, first) if month_first else (first, second)
        return _checked(year, month, day)
    if re.fullmatch(r"\d{5}", text) and 36526 <= int(text) <= 73415:
        # Excel stores dates as a count of days.
        return date(1899, 12, 30) + timedelta(days=int(text))
    words = re.sub(r"(\d)(?:st|nd|rd|th)\b", r"\1", text, flags=re.IGNORECASE)
    words = re.sub(r"[\s,./\-]+", " ", words).strip()
    for pattern in DATE_FORMATS:
        try:
            found = datetime.strptime(words, pattern)
        except ValueError:
            continue
        return _checked(found.year, found.month, found.day)
    raise FieldProblem("This date is not clear. Pick it from the calendar.")


def settle_dates(values: list[str]) -> tuple[list[str], list[str]]:
    """Decide once for a whole column whether 03/04/2026 is day first or month first.

    Returns the dates as YYYY-MM-DD where they are clear, and notes for the reviewer.
    """
    pairs = [(int(m[1]), int(m[2])) if (m := NUMERIC_DATE.fullmatch(tidy(v))) else None for v in values]
    day_first = any(pair and pair[0] > 12 for pair in pairs)
    month_first = any(pair and pair[1] > 12 for pair in pairs)
    settled: list[str] = []
    unclear: list[str] = []
    for value, pair in zip(values, pairs):
        ambiguous = pair is not None and max(pair) <= 12 and pair[0] != pair[1]
        if ambiguous and day_first == month_first:
            unclear.append(value)
        if ambiguous and day_first and month_first:
            settled.append("")
            continue
        # A date that only works one way is read that way, whatever the rest of the column does.
        by_month = pair[1] > 12 if pair and max(pair) > 12 else month_first
        try:
            settled.append(clean_date(value, month_first=by_month).isoformat())
        except FieldProblem:
            settled.append(value)
    if unclear and day_first:
        return settled, [f"Some dates are written day first and some month first, so {len(unclear)} unclear dates were left empty."]
    if unclear:
        read = clean_date(unclear[0])
        return settled, [f"Dates are read day first: {tidy(unclear[0])} means {read.day} {read:%B %Y}."]
    return settled, []


def clean_status(value: str) -> bool:
    """True when the loan is already paid."""
    word = re.sub(r"[\s_\-]+", " ", tidy(value).lower()).strip()
    if word in PAID_WORDS:
        return True
    if word in OPEN_WORDS:
        return False
    raise FieldProblem("Write Paid or Unpaid.")
