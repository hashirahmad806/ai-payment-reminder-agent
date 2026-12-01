from importlib import import_module
from typing import Any

_EXPORTS = {
    "create_reminder_records": ("app.tools.reminder_tools", "create_reminder_records"),
    "generate_reminder_report": ("app.tools.report_tools", "generate_reminder_report"),
    "get_customer_by_id": ("app.tools.customer_tools", "get_customer_by_id"),
    "get_customer_payments": ("app.tools.customer_tools", "get_customer_payments"),
    "get_overdue_payments": ("app.tools.payment_tools", "get_overdue_payments"),
    "get_payments_by_status": ("app.tools.payment_tools", "get_payments_by_status"),
    "get_payments_needing_reminders": (
        "app.tools.reminder_tools",
        "get_payments_needing_reminders",
    ),
    "get_pending_payments": ("app.tools.payment_tools", "get_pending_payments"),
    "get_reminder_history": ("app.tools.report_tools", "get_reminder_history"),
    "get_reminder_status_summary": (
        "app.tools.report_tools",
        "get_reminder_status_summary",
    ),
    "get_total_outstanding": ("app.tools.payment_tools", "get_total_outstanding"),
    "search_customers": ("app.tools.customer_tools", "search_customers"),
    "set_reminder_approval_status": (
        "app.tools.reminder_tools",
        "set_reminder_approval_status",
    ),
}

__all__ = list(_EXPORTS)


def __getattr__(name: str) -> Any:
    if name not in _EXPORTS:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attr_name = _EXPORTS[name]
    value = getattr(import_module(module_name), attr_name)
    globals()[name] = value
    return value
