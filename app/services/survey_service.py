"""Late-payment surveys: draft, human approval, sending and reading WhatsApp replies."""
from __future__ import annotations

import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config.settings import (
    get_green_api_settings,
    get_survey_template,
    get_whatsapp_provider,
    get_whatsapp_settings,
)
from app.database.models import BorrowerSurvey, Customer, Payment, Reminder, SurveyOptOut, SurveyReply
from app.integrations.whatsapp import get_active_whatsapp_client
from app.services.connections import companies_with_own_whatsapp
from app.integrations.whatsapp.templates import normalize_whatsapp_phone
from app.services.whatsapp_diagnostics import format_meta_blocker_summary

ANSWERS = {1: "already_paid", 2: "will_pay_soon", 3: "needs_more_time", 4: "amount_problem"}
OPTION_LABELS = {
    1: "I have already paid",
    2: "I will pay soon",
    3: "I need more time",
    4: "There is a problem with the amount",
}
FOLLOWUP_MESSAGE = "Thank you. What date can you pay? Please reply with a date, for example 15 January."
STOP_WORDS = {"stop", "please stop", "stop please", "unsubscribe", "opt out"}
AWAITING_REPLY = ("sent", "date_requested")
OPEN_SURVEY_DAYS = 14
MAX_PROMISE_DAYS = 365
MONTHS = {
    name: number
    for number, names in enumerate(
        ["jan january", "feb february", "mar march", "apr april", "may", "jun june", "jul july",
         "aug august", "sep sept september", "oct october", "nov november", "dec december"],
        start=1,
    )
    for name in names.split()
}


class SurveyError(ValueError):
    """The request cannot be done; nothing was sent."""


class SurveyNotFound(SurveyError):
    pass


class SurveyNotReady(SurveyError):
    """WhatsApp is not set up for live surveys."""


@dataclass(frozen=True)
class InboundMessage:
    message_id: str
    phone: str
    text: str | None
    kind: str = "text"
    quoted_id: str | None = None


def _now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


# --- Understanding replies -------------------------------------------------


def _plain(text: str) -> str:
    """Lowercase words and digits only; handles keycap emoji and Urdu/Arabic digits."""
    chars = []
    for char in unicodedata.normalize("NFKC", text):
        digit = unicodedata.digit(char, None)
        if digit is not None:
            chars.append(str(digit))
        elif unicodedata.category(char)[0] == "M" or char == "\u200d":
            continue
        else:
            chars.append(char.lower() if char.isalnum() else " ")
    return " ".join("".join(chars).split())


def parse_choice(text: str) -> int | None:
    plain = _plain(text)
    match = re.fullmatch(r"(?:option |number |no )?([1-4])", plain)
    if match:
        return int(match.group(1))
    for number, label in OPTION_LABELS.items():
        if plain in {label.lower(), f"{number} {label.lower()}"}:
            return number
    return None


def is_stop(text: str) -> bool:
    return _plain(text) in STOP_WORDS


def parse_pay_date(text: str, today: date) -> date | None:
    """Read one clear future date, day first. Anything ambiguous returns None."""
    plain = _plain(text)
    if plain in {"today", "tomorrow"}:
        return today + timedelta(days=plain == "tomorrow")

    found: set[tuple[int, int, int | None]] = set()
    for y, m, d in re.findall(r"\b(20\d\d) (\d{1,2}) (\d{1,2})\b", plain):
        found.add((int(d), int(m), int(y)))
    if not found:
        for d, m, y in re.findall(r"\b(\d{1,2}) (\d{1,2})(?: (20\d\d|\d\d))?\b", plain):
            found.add((int(d), int(m), (int(y) % 100 + 2000) if y else None))
    names = "|".join(sorted(MONTHS, key=len, reverse=True))
    for d, m, y in re.findall(rf"\b(\d{{1,2}}) ?(?:st|nd|rd|th)?(?: of)? ?({names})\b(?: (20\d\d))?", plain):
        found.add((int(d), MONTHS[m], int(y) if y else None))
    if not found:
        for m, d, y in re.findall(rf"\b({names}) (\d{{1,2}})(?:st|nd|rd|th)?\b(?: (20\d\d))?", plain):
            found.add((int(d), MONTHS[m], int(y) if y else None))
    if len(found) != 1:
        return None

    day, month, year = found.pop()
    # A spare small number means a second option, as in "5 or 6 January".
    spelled = any(word in plain for word in MONTHS)
    expected = {day} if spelled else {day, month, (year or 0) % 100}
    small_numbers = {int(n) for n in re.findall(r"\b(\d{1,2})(?=\b|[a-z])", plain)}
    if small_numbers - expected:
        return None
    try:
        result = date(year or today.year, month, day)
        if year is None and result < today:
            result = date(today.year + 1, month, day)
            if result - today > timedelta(days=180):
                return None  # "10 December" said on 24 December is a mistake, not next year.
    except ValueError:
        return None
    return result if today <= result <= today + timedelta(days=MAX_PROMISE_DAYS) else None


# --- Drafting and approval -------------------------------------------------


def _message_params(customer: Customer, payment: Payment, today: date) -> list[str]:
    amount = f"{payment.amount:,.2f}".removesuffix(".00")
    due = f"{payment.due_date.day} {payment.due_date:%B}"
    if payment.due_date.year != today.year:
        due += f" {payment.due_date.year}"
    return [customer.full_name, f"{payment.currency} {amount}", due]


def _message(params: list[str]) -> str:
    options = "\n".join(f"{number}. {label}" for number, label in OPTION_LABELS.items())
    return (
        f"Hello {params[0]}, your payment of {params[1]} was due on {params[2]}. "
        f"What best describes your situation?\n{options}\n\n"
        "Reply with a number, or STOP to opt out of surveys."
    )


def _is_opted_out(db: Session, phone: str) -> bool:
    try:
        return db.get(SurveyOptOut, normalize_whatsapp_phone(phone)) is not None
    except ValueError:
        return False


def create_survey_drafts(db: Session, company_id: str, today: date | None = None) -> dict[str, int]:
    """Draft one survey for each late, unpaid payment that never had one."""
    today = today or date.today()
    surveyed = {
        row.payment_id
        for row in db.query(BorrowerSurvey.payment_id).filter(BorrowerSurvey.company_id == company_id)
    }
    rows = (
        db.query(Payment, Customer)
        .join(Customer, Payment.customer_id == Customer.customer_id)
        .filter(
            Payment.company_id == company_id,
            Customer.company_id == company_id,
            Payment.status != "paid",
            Payment.due_date < today,
        )
        .order_by(Payment.due_date, Payment.payment_id)
        .all()
    )
    counts = {"new_surveys": 0, "already_surveyed": 0, "opted_out": 0}
    for payment, customer in rows:
        if payment.payment_id in surveyed:
            counts["already_surveyed"] += 1
        elif _is_opted_out(db, customer.phone):
            counts["opted_out"] += 1
        else:
            params = _message_params(customer, payment, today)
            db.add(
                BorrowerSurvey(
                    company_id=company_id,
                    customer_id=customer.customer_id,
                    payment_id=payment.payment_id,
                    message=_message(params),
                    template_params=params,
                )
            )
            counts["new_surveys"] += 1
    db.flush()
    return counts


def _get(db: Session, company_id: str, survey_id: int) -> BorrowerSurvey:
    survey = db.get(BorrowerSurvey, survey_id)
    if survey is None or survey.company_id != company_id:
        raise SurveyNotFound("Survey not found.")
    return survey


def decide_survey(
    db: Session, company_id: str, survey_id: int, decision: str, *, allow_retry_failed: bool = False
) -> BorrowerSurvey:
    survey = _get(db, company_id, survey_id)
    if decision not in {"approved", "rejected"}:
        raise SurveyError("Decision must be approved or rejected.")
    if survey.status not in {"pending", "approved", "rejected", "failed"}:
        raise SurveyError("This survey was already sent.")
    if decision == "approved" and survey.status == "failed" and not allow_retry_failed:
        raise SurveyError("This survey failed before. Confirm that you want to try again.")
    survey.status = decision
    if decision == "approved":
        survey.failure_reason = None
        survey.delivery_status = None
    db.flush()
    return survey


def mark_handled(db: Session, company_id: str, survey_id: int) -> BorrowerSurvey:
    survey = _get(db, company_id, survey_id)
    if attention_reason(survey, date.today()) is None:
        raise SurveyError("This survey does not need attention.")
    survey.handled_at = _now()
    db.flush()
    return survey


# --- Sending ---------------------------------------------------------------


def _is_own(client: Any) -> bool:
    """Whether this is a company's own account. Reading it never calls into the client."""
    return bool(getattr(client, "__dict__", {}).get("company_owned"))


def _template_for(client: Any) -> tuple[str, str]:
    """A company's own account has its own approved template; the server's belongs to the owner."""
    return client.survey_template if _is_own(client) else get_survey_template()


def survey_readiness(client: Any = None) -> dict[str, Any]:
    """What still has to be set up before surveys can be sent and answered."""
    provider = getattr(client, "provider_name", None) or get_whatsapp_provider()
    own = _is_own(client)
    problems: list[str] = []
    if provider == "green_api":
        settings = client.settings if own else get_green_api_settings(require_configured=False)
        secret = settings.webhook_token.get_secret_value().strip()
        secret_name = "GREEN_API_WEBHOOK_TOKEN"
    else:
        settings = client.settings if own else get_whatsapp_settings(require_configured=False)
        secret = settings.app_secret.get_secret_value().strip()
        secret_name = "WHATSAPP_APP_SECRET"
        if not _template_for(client)[0]:
            problems.append(
                "Get the survey template approved by Meta, then add its name in Company settings."
                if own
                else "Get the survey template approved by Meta, then set WHATSAPP_SURVEY_TEMPLATE_NAME."
            )
    if client is None and not settings.is_configured:
        problems.insert(0, "Connect a WhatsApp provider on the server.")
    if not secret:
        problems.append(f"Set {secret_name} on the server so replies can be verified.")
    return {"provider": provider, "ready": not problems, "problems": problems}


def _check_sendable(db: Session, survey: BorrowerSurvey) -> str:
    if survey.status != "approved":
        raise SurveyError("Only an approved survey can be sent.")
    if survey.payment.status == "paid":
        raise SurveyError("This payment is already marked as paid.")
    phone = normalize_whatsapp_phone(survey.customer.phone)
    if _is_opted_out(db, phone):
        raise SurveyError("This borrower opted out of surveys.")
    waiting = (
        db.query(BorrowerSurvey.survey_id)
        .filter(
            BorrowerSurvey.recipient_phone == phone,
            _same_number(db, BorrowerSurvey.company_id, survey.company_id if survey.company_id in companies_with_own_whatsapp(db) else None),
            BorrowerSurvey.survey_id != survey.survey_id,
            BorrowerSurvey.status.in_(("sending", *AWAITING_REPLY)),
            BorrowerSurvey.sent_at > _now() - timedelta(days=OPEN_SURVEY_DAYS),
        )
        .first()
    )
    if waiting:
        raise SurveyError("This borrower has not answered an earlier survey yet.")
    return phone


def send_survey(
    db: Session, company_id: str, survey_id: int, *, dry_run: bool = True, client: Any = None
) -> dict[str, Any]:
    """Check one approved survey, or send it when dry_run is False."""
    survey = _get(db, company_id, survey_id)
    name = survey.customer.full_name

    def outcome(status: str, error: str | None = None) -> dict[str, Any]:
        return {
            "dry_run": dry_run,
            "total": 1,
            "sent": 0 if error else 1,
            "failed": 1 if error else 0,
            "errors": [f"{name}: {error}"] if error else [],
            "results": [{"survey_id": survey_id, "customer_name": name, "status": status}],
        }

    try:
        phone = _check_sendable(db, survey)
    except ValueError as exc:
        return outcome("failed", str(exc))
    if dry_run:
        return outcome("dry_run")

    readiness = survey_readiness(client)
    if not readiness["ready"]:
        raise SurveyNotReady(" ".join(readiness["problems"]))
    active = client or get_active_whatsapp_client()
    if getattr(active, "check_health_before_send", False):
        try:
            health = active.fetch_account_diagnostics(include_templates=False)
        except Exception:
            health = {}
        if str(health.get("can_send_message") or "").upper() == "BLOCKED":
            raise SurveyNotReady(format_meta_blocker_summary(health))

    # Claim it first, so two people pressing Send cannot message the borrower twice.
    claimed = (
        db.query(BorrowerSurvey)
        .filter(BorrowerSurvey.survey_id == survey_id, BorrowerSurvey.status == "approved")
        .update(
            {"status": "sending", "recipient_phone": phone, "sent_at": _now()},
            synchronize_session=False,
        )
    )
    db.commit()
    if not claimed:
        return outcome("failed", "This survey is already being sent.")
    db.refresh(survey)

    try:
        if readiness["provider"] == "green_api":
            result = active.send_text_message(recipient_phone=phone, body=survey.message)
        else:
            template, language = _template_for(active)
            result = active.send_template_message(
                recipient_phone=phone,
                template_name=template,
                language_code=language,
                body_parameters=survey.template_params,
            )
    except Exception as exc:
        survey.status = "failed"
        survey.delivery_status = "failed"
        survey.failure_reason = str(exc)[:500]
        db.commit()
        return outcome("failed", str(exc))

    survey.status = "sent"
    survey.whatsapp_message_id = result.message_id
    survey.delivery_status = "sent" if readiness["provider"] == "green_api" else "accepted"
    survey.failure_reason = None
    db.commit()
    return outcome("sent")


def send_followup(survey_id: int, session_factory: Callable[[], Session], client: Any = None) -> None:
    """Ask for a date. The borrower has just replied, so plain text is allowed on both providers."""
    with session_factory() as db:
        survey = db.get(BorrowerSurvey, survey_id)
        if survey is None or survey.status != "date_requested" or survey.followup_message_id:
            return
        try:
            active = client or get_active_whatsapp_client()
            result = active.send_text_message(
                recipient_phone=survey.recipient_phone, body=FOLLOWUP_MESSAGE
            )
            survey.followup_message_id = result.message_id
        except Exception as exc:
            survey.status = "needs_review"
            survey.failure_reason = f"The follow-up question could not be sent: {exc}"[:500]
        db.commit()


# --- Receiving -------------------------------------------------------------


def meta_inbound(payload: Any) -> list[InboundMessage]:
    """Borrower messages in a Meta webhook payload."""
    messages: list[InboundMessage] = []
    for entry in _dicts(payload, "entry"):
        for change in _dicts(entry, "changes"):
            for item in _dicts(change.get("value"), "messages"):
                kind = str(item.get("type") or "unknown")
                body = item.get(kind) if isinstance(item.get(kind), dict) else {}
                text = body.get("body") if kind == "text" else body.get("text") if kind == "button" else None
                context = item.get("context") if isinstance(item.get("context"), dict) else {}
                messages.append(
                    InboundMessage(
                        message_id=str(item.get("id") or ""),
                        phone=str(item.get("from") or ""),
                        text=text if isinstance(text, str) else None,
                        kind=kind,
                        quoted_id=str(context.get("id") or "") or None,
                    )
                )
    return messages


def green_api_inbound(payload: Any) -> list[InboundMessage]:
    """The borrower message in a Green-API webhook payload; group chats are ignored."""
    if not isinstance(payload, dict) or payload.get("typeWebhook") != "incomingMessageReceived":
        return []
    sender = payload.get("senderData") if isinstance(payload.get("senderData"), dict) else {}
    chat = str(sender.get("chatId") or "")
    if not chat.endswith("@c.us"):
        return []
    data = payload.get("messageData") if isinstance(payload.get("messageData"), dict) else {}
    kind = str(data.get("typeMessage") or "unknown")
    plain = data.get("textMessageData") if isinstance(data.get("textMessageData"), dict) else {}
    extended = data.get("extendedTextMessageData")
    extended = extended if isinstance(extended, dict) else {}
    text = None
    if kind in {"textMessage", "extendedTextMessage", "quotedMessage"}:
        text = plain.get("textMessage") or extended.get("text")
    quoted = data.get("quotedMessage") if isinstance(data.get("quotedMessage"), dict) else {}
    quoted_id = quoted.get("stanzaId") or (extended.get("stanzaId") if kind == "quotedMessage" else None)
    return [
        InboundMessage(
            message_id=str(payload.get("idMessage") or ""),
            phone=chat.removesuffix("@c.us"),
            text=text if isinstance(text, str) else None,
            kind=kind,
            quoted_id=str(quoted_id) if quoted_id else None,
        )
    ]


def _dicts(value: Any, key: str) -> list[dict[str, Any]]:
    items = value.get(key) if isinstance(value, dict) else None
    return [item for item in items if isinstance(item, dict)] if isinstance(items, list) else []


def record_reply(
    message: InboundMessage,
    session_factory: Callable[[], Session],
    today: date | None = None,
    company_id: str | None = None,
) -> int | None:
    """Store a borrower's reply. Returns the survey id when the follow-up must be sent."""
    text = (message.text or "").strip()
    if not message.message_id or not re.fullmatch(r"\d{7,15}", message.phone):
        return None

    with session_factory() as db:
        surveys = db.query(BorrowerSurvey).filter(
            BorrowerSurvey.recipient_phone == message.phone,
            BorrowerSurvey.whatsapp_message_id.is_not(None),
            _same_number(db, BorrowerSurvey.company_id, company_id),
        )
        stopping = is_stop(text)
        known = stopping and (surveys.first() is not None or _was_reminded(db, message.phone, company_id))
        if known and db.get(SurveyOptOut, message.phone) is None:
            db.add(SurveyOptOut(phone=message.phone))

        waiting = surveys.filter(BorrowerSurvey.status.in_(AWAITING_REPLY))
        if message.quoted_id and not stopping:
            # A reply that quotes something else, such as a reminder, is not a survey answer.
            waiting = waiting.filter(
                (BorrowerSurvey.whatsapp_message_id == message.quoted_id)
                | (BorrowerSurvey.followup_message_id == message.quoted_id)
            )
        survey = waiting.order_by(BorrowerSurvey.sent_at.desc()).first()
        ask_date = False
        if survey is not None:
            db.add(
                SurveyReply(
                    survey_id=survey.survey_id,
                    provider_message_id=message.message_id,
                    text=text[:500] or f"[{message.kind}]",
                )
            )
            if stopping:
                survey.status = "opted_out"
            elif survey.status == "sent":
                choice = parse_choice(text)
                if choice is None:
                    survey.status = "needs_review"
                else:
                    survey.answer = ANSWERS[choice]
                    ask_date = choice in (2, 3)
                    survey.status = "date_requested" if ask_date else "answered"
            else:
                survey.promised_date = parse_pay_date(text, today or date.today())
                survey.status = "answered" if survey.promised_date else "needs_review"
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # The provider delivered this message twice.
            return None
        return survey.survey_id if survey is not None and ask_date else None


def _was_reminded(db: Session, phone: str, company_id: str | None) -> bool:
    """Whether this number has had a reminder from the same WhatsApp account."""
    rows = (
        db.query(Customer.phone)
        .join(Reminder, Reminder.customer_id == Customer.customer_id)
        .filter(Reminder.status == "sent", _same_number(db, Reminder.company_id, company_id))
        .distinct()
    )
    for (stored,) in rows:
        try:
            if normalize_whatsapp_phone(stored) == phone:
                return True
        except ValueError:
            continue
    return False


def _same_number(db: Session, column: Any, company_id: str | None) -> Any:
    """Rows reachable through one WhatsApp number: a company's own, or (None) the server's."""
    if company_id is not None:
        return column == company_id
    return column.not_in(companies_with_own_whatsapp(db))


def process_inbound(
    messages: list[InboundMessage], session_factory: Callable[[], Session], company_id: str | None = None
) -> list[int]:
    """Record replies and return the surveys that need the follow-up question."""
    followups = (record_reply(message, session_factory, company_id=company_id) for message in messages)
    return [survey_id for survey_id in followups if survey_id is not None]


def apply_delivery_status(
    message_id: str,
    state: str,
    reason: str | None,
    session_factory: Callable[[], Session],
    company_id: str | None = None,
) -> None:
    """Update a survey from a provider receipt."""
    if not message_id or not state:
        return
    with session_factory() as db:
        survey = db.query(BorrowerSurvey).filter_by(whatsapp_message_id=message_id).first()
        if survey is None or (company_id is not None and survey.company_id != company_id):
            return
        survey.delivery_status = state
        if state in {"failed", "noaccount", "notingroup"} and survey.status == "sent":
            survey.status = "failed"
            survey.failure_reason = (reason or f"WhatsApp could not deliver this survey ({state}).")[:500]
        db.commit()


# --- Reading ---------------------------------------------------------------


def attention_reason(survey: BorrowerSurvey, today: date) -> str | None:
    """Why a person should look at this survey, if they should."""
    if survey.handled_at is not None:
        return None
    if survey.status == "needs_review":
        return "followup_failed" if survey.failure_reason else "unclear_reply"
    if survey.status != "answered":
        return None
    if survey.answer == "amount_problem":
        return "amount_problem"
    if survey.payment.status == "paid":
        return None
    if survey.answer in {"already_paid", "needs_more_time"}:
        return survey.answer
    if survey.promised_date and survey.promised_date < today:
        return "promise_missed"
    return None


def list_surveys(db: Session, company_id: str, today: date | None = None) -> list[dict[str, Any]]:
    today = today or date.today()
    surveys = (
        db.query(BorrowerSurvey)
        .filter(BorrowerSurvey.company_id == company_id)
        .order_by(BorrowerSurvey.survey_id.desc())
        .all()
    )
    return [survey_out(survey, today) for survey in surveys]


def survey_out(survey: BorrowerSurvey, today: date | None = None) -> dict[str, Any]:
    customer, payment = survey.customer, survey.payment
    return {
        "survey_id": survey.survey_id,
        "customer_id": survey.customer_id,
        "customer_name": customer.full_name,
        "phone": customer.phone,
        "payment_id": survey.payment_id,
        "invoice_number": payment.invoice_number,
        "amount": payment.amount,
        "currency": payment.currency,
        "due_date": str(payment.due_date),
        "payment_status": payment.status,
        "message": survey.message,
        "followup_message": FOLLOWUP_MESSAGE,
        "status": survey.status,
        "delivery_status": survey.delivery_status,
        "failure_reason": survey.failure_reason,
        "sent_at": f"{survey.sent_at.isoformat()}Z" if survey.sent_at else None,
        "answer": survey.answer,
        "promised_date": str(survey.promised_date) if survey.promised_date else None,
        "attention": attention_reason(survey, today or date.today()),
        "handled": survey.handled_at is not None,
        "replies": [
            {"text": reply.text, "received_at": f"{reply.received_at.isoformat()}Z"}
            for reply in survey.replies
        ],
    }
