from collections.abc import Mapping
from datetime import date
from typing import Any

from app.database.models import Customer, Payment, Reminder


def format_money(amount: float, currency: str | None) -> str:
    """'AED 900', or 'AED 900.50' when there is a part amount."""
    return f"{(currency or 'PKR').upper()} {amount:,.2f}".removesuffix(".00")


# Later than this, an overdue reminder is worded more firmly.
FIRM_AFTER_DAYS = 7


def _as_date(value: date | str) -> date:
    return value if isinstance(value, date) else date.fromisoformat(value)


def format_day(value: date | str) -> str:
    """'21 December 2026', from a date or its ISO text."""
    day = _as_date(value)
    return f"{day.day} {day:%B %Y}"


def generate_reminder_message(reminder: Mapping[str, Any]) -> str:
    """Write the text a borrower receives. Names the lender when the loan belongs to a company."""
    lender = reminder.get("lender")
    greeting = f"Hello {reminder['customer_name']}, "
    greeting += f"this is a reminder from {lender}. Your payment" if lender else "this is a friendly reminder that your payment"
    loan = f"{greeting} of {format_money(reminder['amount'], reminder.get('currency'))} for invoice {reminder['invoice_number']}"
    due = format_day(reminder["due_date"])

    if reminder["reminder_type"] == "overdue":
        days_late = ((reminder.get("as_of") or date.today()) - _as_date(reminder["due_date"])).days
        if days_late > FIRM_AFTER_DAYS:
            return (
                f"{loan} was due on {due} and is still unpaid. "
                "Please pay within the next few days, or contact us if there is a problem. Thank you."
            )
        return f"{loan} was due on {due}. Please arrange the payment at your earliest convenience. Thank you."
    if reminder["reminder_type"] == "due_today":
        return f"{loan} is due today ({due}). Please arrange the payment. Thank you."
    return f"{loan} is due on {due}. Please make the payment on time. Thank you."


def message_for(reminder: Reminder, payment: Payment, customer: Customer, lender: str | None) -> str:
    """The message for one stored reminder. Previews and real sends must both use this."""
    # An approved or sent reminder keeps the wording of the day it was approved.
    fixed = (reminder.approved_at or reminder.sent_at) if reminder.status in ("approved", "sent") else None
    return generate_reminder_message(
        {
            "customer_name": customer.full_name,
            "amount": payment.amount,
            "currency": payment.currency,
            "invoice_number": payment.invoice_number,
            "due_date": payment.due_date,
            "reminder_type": reminder.reminder_type,
            "lender": lender,
            "as_of": fixed.date() if fixed else None,
        }
    )


def generate_all_reminder_messages():

    reminders = get_payments_needing_reminders()

    generated_messages = []

    for reminder in reminders:

        message = generate_reminder_message(reminder)

        generated_messages.append({
            "payment_id": reminder["payment_id"],
            "customer_name": reminder["customer_name"],
            "phone": reminder["phone"],
            "reminder_type": reminder["reminder_type"],
            "message": message
        })

    return generated_messages
