"""Send reminders shortly before a loan is due, for companies that switched this on.

This is the one path that sends without a person approving the message, so it is narrow:
only loans due today or within the company's chosen days, at most one automatic message
per loan, daytime only, and never a retry of something that failed or was rejected.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.models import Company, Customer, Payment, Reminder, SurveyOptOut
from app.integrations.whatsapp import get_active_whatsapp_client
from app.integrations.whatsapp.templates import normalize_whatsapp_phone
from app.services.billing import subscription_of
from app.services.connections import has_whatsapp, whatsapp_client_for
from app.services.reminder_service import AUTO_SENDING, send_approved_reminders
from app.workspaces.service import write_audit

logger = logging.getLogger(__name__)

SETTING = "auto_reminders"
DAY_CHOICES = (1, 2, 3)
DEFAULT_DAYS = 2
FIRST_HOUR, END_HOUR = 9, 20  # messages go out between 9:00 and 20:00
MAX_PER_COMPANY = 20  # per run; the next run takes the rest
PAUSE_SECONDS = 3  # between messages, so a WhatsApp number is not flagged for bursts
INTERVAL_SECONDS = 15 * 60
BEFORE_DUE = ("upcoming", "due_today")


def clean_setting(raw: Any) -> dict[str, Any]:
    """The stored shape of the company's choice. Raises ValueError for anything else."""
    if not isinstance(raw, dict) or not isinstance(raw.get("enabled"), bool):
        raise ValueError("auto_reminders needs enabled: true or false.")
    days = raw.get("days_before", DEFAULT_DAYS)
    if type(days) is not int or days not in DAY_CHOICES:
        raise ValueError("auto_reminders days_before must be 1, 2 or 3.")
    return {"enabled": raw["enabled"], "days_before": days}


def setting_of(company: Company) -> dict[str, Any]:
    """What this company chose. Anything missing or unreadable means off."""
    try:
        return clean_setting((company.settings or {}).get(SETTING))
    except ValueError:
        return {"enabled": False, "days_before": DEFAULT_DAYS}


def local_now() -> datetime:
    return datetime.now(ZoneInfo(os.getenv("AUTO_REMINDER_TIMEZONE", "").strip() or "Asia/Karachi"))


def _claim(db: Session, company_id: str, payment: Payment, reminder_type: str) -> int | None:
    """Take this loan's one automatic message, or return None if it is not ours to send."""
    rows = (
        db.query(Reminder)
        .filter(Reminder.payment_id == payment.payment_id, Reminder.reminder_type.in_(BEFORE_DUE))
        .all()
    )
    if any(row.status not in ("pending", "approved") or row.delivery_status for row in rows):
        return None  # already sent, failed, rejected or being sent
    if rows:
        reminder_id = rows[0].reminder_id
    else:
        reminder = Reminder(
            company_id=company_id,
            customer_id=payment.customer_id,
            payment_id=payment.payment_id,
            reminder_type=reminder_type,
            status="pending",
        )
        db.add(reminder)
        try:
            db.commit()
        except IntegrityError:  # someone else created it just now
            db.rollback()
            return None
        reminder_id = reminder.reminder_id
    # One statement, so a second server running during a deploy cannot take it too.
    claimed = db.execute(
        update(Reminder)
        .where(
            Reminder.reminder_id == reminder_id,
            Reminder.status.in_(("pending", "approved")),
            Reminder.delivery_status.is_(None),
        )
        .values(status="approved", delivery_status=AUTO_SENDING)
    )
    db.commit()
    return reminder_id if claimed.rowcount == 1 else None


def _due_soon(db: Session, company_id: str, today: date, days_before: int) -> list[tuple[Payment, str]]:
    return (
        db.query(Payment, Customer.phone)
        .join(Customer, Payment.customer_id == Customer.customer_id)
        .filter(
            Payment.company_id == company_id,
            Customer.company_id == company_id,
            Payment.status != "paid",
            Payment.due_date >= today,
            Payment.due_date <= today + timedelta(days=days_before),
        )
        .order_by(Payment.due_date, Payment.payment_id)
        .all()
    )


def _opted_out(db: Session, phone: str) -> bool:
    try:
        return db.get(SurveyOptOut, normalize_whatsapp_phone(phone)) is not None
    except ValueError:  # a bad number fails at sending and shows up under Failed
        return False


def _run_company(
    session_factory: Callable[[], Session],
    company_id: str,
    days_before: int,
    today: date,
    platform_client: Any,
    pause: Callable[[float], None],
) -> dict[str, int]:
    totals = {"sent": 0, "failed": 0}
    with session_factory() as db:
        if not has_whatsapp(db, company_id):
            return totals
        due = _due_soon(db, company_id, today, days_before)
        if not due:
            return totals
        # Resolved before anything is claimed, so a broken account leaves the drafts untouched.
        client = whatsapp_client_for(db, company_id, platform_client) or get_active_whatsapp_client()
        for payment, phone in due:
            if totals["sent"] + totals["failed"] >= MAX_PER_COMPANY:
                break
            if _opted_out(db, phone):
                continue
            reminder_id = _claim(db, company_id, payment, "due_today" if payment.due_date == today else "upcoming")
            if reminder_id is None:
                continue
            if totals["sent"] + totals["failed"]:
                pause(PAUSE_SECONDS)
            summary = send_approved_reminders(
                reminder_id=reminder_id,
                verbose=False,
                client=client,
                session_factory=session_factory,
                company_id=company_id,
            )
            totals["sent"] += summary.sent
            totals["failed"] += summary.failed
        if totals["sent"] or totals["failed"]:
            write_audit(db, company_id=company_id, actor_user_id=None, action="reminders.auto_sent", target=company_id, metadata=totals)
            db.commit()
    return totals


def run_auto_reminders(
    session_factory: Callable[[], Session],
    platform_client: Any = None,
    now: datetime | None = None,
    pause: Callable[[float], None] = time.sleep,
) -> dict[str, int]:
    """One pass over every company that switched automatic sending on."""
    now = now or local_now()
    totals = {"sent": 0, "failed": 0}
    if not FIRST_HOUR <= now.hour < END_HOUR:
        return totals
    with session_factory() as db:
        chosen = [
            (company.id, setting_of(company))
            for company in db.query(Company).all()
            if not subscription_of(company)["blocked"]
        ]
        chosen = [(company_id, setting) for company_id, setting in chosen if setting["enabled"]]
    for company_id, setting in chosen:
        try:
            result = _run_company(
                session_factory, company_id, setting["days_before"], now.date(), platform_client, pause
            )
        except Exception as error:  # one company's broken account must not stop the others
            logger.warning("Automatic reminders failed for %s: %s", company_id, type(error).__name__)
            continue
        totals = {key: totals[key] + result[key] for key in totals}
    return totals


def is_switched_on_here() -> bool:
    """Only the hosted server sends by itself, so a developer's machine never messages anyone."""
    choice = os.getenv("AUTO_REMINDERS", "").strip().lower()
    return choice == "on" or (choice != "off" and bool(os.getenv("RENDER")))


def start_auto_reminders(session_factory: Callable[[], Session], platform_client: Any = None) -> threading.Event:
    """Check every 15 minutes while the server is up. Set the returned event to stop."""
    stop = threading.Event()

    def loop() -> None:
        wait = 30  # let the server finish starting
        while not stop.wait(wait):
            wait = INTERVAL_SECONDS
            try:
                totals = run_auto_reminders(session_factory, platform_client)
                if totals["sent"] or totals["failed"]:
                    logger.info("Automatic reminders: %s", totals)
            except Exception as error:
                logger.warning("Automatic reminders could not run: %s", type(error).__name__)

    threading.Thread(target=loop, daemon=True, name="auto-reminders").start()
    return stop
