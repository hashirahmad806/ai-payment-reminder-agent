from collections.abc import Callable
from typing import Any

from langchain_core.tools import BaseTool, tool
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.integrations.whatsapp import GreenAPIClient, WhatsAppClient
from app.services.reminder_service import send_approved_reminders
from app.services.whatsapp_diagnostics import get_whatsapp_diagnostics
from app.tools.customer_tools import get_customer_payments, search_customers
from app.tools.payment_tools import get_payments_by_status, get_total_outstanding
from app.tools.reminder_tools import (
    create_reminder_records,
    get_payments_needing_reminders,
    set_reminder_approval_status,
)
from app.tools.report_tools import generate_reminder_report, get_reminder_history


def build_agent_tools(
    session_factory: Callable[[], Session] = SessionLocal,
    whatsapp_client: WhatsAppClient | GreenAPIClient | None = None,
) -> list[BaseTool]:
    """Build registered LangChain tools bound to the provided DB session factory."""

    @tool
    def lookup_customer_tool(query: str) -> dict[str, Any]:
        """Search customers by customer_id, full_name, phone, or email."""
        matches = search_customers(query, session_factory=session_factory)
        return {"query": query, "count": len(matches), "customers": matches}

    @tool
    def get_customer_payments_tool(customer_id: str) -> dict[str, Any]:
        """Retrieve all payment records for a specific customer_id."""
        payments = get_customer_payments(customer_id, session_factory=session_factory)
        return {"customer_id": customer_id, "count": len(payments), "payments": payments}

    @tool
    def list_payments_tool(status: str = "all") -> dict[str, Any]:
        """List payments filtered by status ('all', 'pending', 'overdue', or 'paid')."""
        try:
            payments = get_payments_by_status(status, session_factory=session_factory)
            outstanding = get_total_outstanding(session_factory=session_factory)
            return {
                "count": len(payments),
                "total_outstanding_amount": outstanding,
                "payments": payments,
            }
        except ValueError as exc:
            return {"error": str(exc)}

    @tool
    def classify_due_payments_tool(
        reminder_type: str = "all",
        upcoming_days: int = 3,
    ) -> dict[str, Any]:
        """Classify unpaid payments ('all', 'overdue', 'due_today', or 'upcoming')."""
        try:
            normalized_type = reminder_type.strip().lower() if reminder_type else "all"
            if normalized_type not in {"all", "overdue", "due_today", "upcoming"}:
                return {
                    "error": (
                        f"Invalid reminder_type {reminder_type!r}. "
                        "Expected 'all', 'overdue', 'due_today', or 'upcoming'."
                    )
                }
            items = get_payments_needing_reminders(
                upcoming_days=upcoming_days,
                session_factory=session_factory,
            )
            if normalized_type != "all":
                items = [
                    item for item in items if item["reminder_type"] == normalized_type
                ]
            return {
                "reminder_type": normalized_type,
                "count": len(items),
                "eligible_payments": items,
            }
        except ValueError as exc:
            return {"error": str(exc)}

    @tool
    def create_pending_reminders_tool(upcoming_days: int = 3) -> dict[str, Any]:
        """Create pending reminder records for eligible payments without duplicating."""
        try:
            return create_reminder_records(
                upcoming_days=upcoming_days,
                verbose=False,
                session_factory=session_factory,
            )
        except Exception as exc:
            return {"error": str(exc)}

    @tool
    def draft_reminder_messages_tool(
        reminder_id: int | None = None,
    ) -> dict[str, Any]:
        """Retrieve pending reminders along with their formatted polite WhatsApp message drafts."""
        pending = get_reminder_history(
            status="pending",
            limit=25,
            include_message=True,
            session_factory=session_factory,
        )
        if reminder_id is not None:
            pending = [item for item in pending if item["reminder_id"] == reminder_id]
        return {"count": len(pending), "drafts": pending}

    @tool
    def get_reminder_history_tool(
        status: str = "all",
        customer_id: str | None = None,
    ) -> dict[str, Any]:
        """Retrieve reminder records by status ('all', 'pending', 'approved', 'rejected', 'mock_sent', 'sent', 'failed')."""
        history = get_reminder_history(
            status=status,
            customer_id=customer_id,
            limit=25,
            include_message=False,
            session_factory=session_factory,
        )
        return {"status": status, "count": len(history), "reminders": history}

    @tool
    def get_summary_report_tool() -> dict[str, Any]:
        """Generate an aggregate report of payment statuses, outstanding totals, and reminder statuses."""
        return generate_reminder_report(session_factory=session_factory)

    @tool
    def check_whatsapp_status_tool(include_live: bool = True) -> dict[str, Any]:
        """Inspect live Meta WhatsApp Cloud API health_status, account blockers (e.g. 141006), webhooks, and approved templates."""
        return get_whatsapp_diagnostics(
            client=whatsapp_client,
            include_live_check=include_live,
            include_templates=True,
        )

    @tool
    def record_human_approval_tool(
        reminder_id: int,
        decision: str,
        reviewer_confirmed: bool = False,
        allow_retry_failed: bool = False,
        allow_retry_unconfirmed: bool = False,
    ) -> dict[str, Any]:
        """Record an explicit human decision ('approved' or 'rejected') for a pending reminder.

        Set allow_retry_failed=True only when retrying a failed reminder, or
        allow_retry_unconfirmed=True when re-queuing a sent reminder whose delivery was never confirmed.
        """
        if not reviewer_confirmed:
            return {
                "error": (
                    "Explicit human confirmation (reviewer_confirmed=True) is required "
                    "before approving or rejecting a reminder."
                )
            }
        try:
            return set_reminder_approval_status(
                reminder_id=reminder_id,
                decision=decision,
                allow_retry_failed=allow_retry_failed,
                allow_retry_unconfirmed=allow_retry_unconfirmed,
                session_factory=session_factory,
            )
        except ValueError as exc:
            return {"error": str(exc)}

    @tool
    def send_approved_reminders_tool(
        dry_run: bool = True,
        reminder_id: int | None = None,
        template_name: str | None = None,
        language_code: str = "en_US",
    ) -> dict[str, Any]:
        """Dispatch approved reminders via WhatsApp. Set reminder_id to target only one approved reminder.

        Prefer specifying an approved template_name (for example from check_whatsapp_status_tool) for outbound reminders.
        """
        try:
            summary = send_approved_reminders(
                dry_run=dry_run,
                template_name=template_name,
                language_code=language_code,
                reminder_id=reminder_id,
                verbose=False,
                client=whatsapp_client,
                session_factory=session_factory,
            )
            payload: dict[str, Any] = {
                "dry_run": dry_run,
                "total": summary.total,
                "sent": summary.sent,
                "failed": summary.failed,
                "errors": summary.errors,
                "results": summary.results,
            }
            if not dry_run and summary.total > 0 and summary.sent > 0:
                used_provider = (
                    str(summary.results[0].get("provider") or "")
                    if summary.results
                    else ""
                )
                payload["delivery_confirmed"] = False
                if used_provider == "green_api":
                    payload["delivery_summary_note"] = (
                        f"{summary.sent} reminder(s) were sent to WhatsApp via Green-API "
                        "(check /webhooks/green-api or /reminders/sync-delivery for delivered/read receipts)."
                    )
                else:
                    payload["delivery_summary_note"] = (
                        f"{summary.sent} reminder(s) were ONLY accepted/queued by Meta Cloud API "
                        "(delivery to the customer's WhatsApp phone is NOT confirmed yet until Meta webhook delivers 'delivered')."
                    )
            return payload
        except Exception as exc:
            return {"error": str(exc)}

    return [
        lookup_customer_tool,
        get_customer_payments_tool,
        list_payments_tool,
        classify_due_payments_tool,
        create_pending_reminders_tool,
        draft_reminder_messages_tool,
        get_reminder_history_tool,
        get_summary_report_tool,
        check_whatsapp_status_tool,
        record_human_approval_tool,
        send_approved_reminders_tool,
    ]


DEFAULT_AGENT_TOOLS = build_agent_tools()
