from importlib import import_module
from typing import Any

_EXPORTS = {
    "Base": ("app.database.models", "Base"),
    "Customer": ("app.database.models", "Customer"),
    "CustomerRepository": ("app.database.customer_repository", "CustomerRepository"),
    "Payment": ("app.database.models", "Payment"),
    "PaymentRepository": ("app.database.payment_repository", "PaymentRepository"),
    "Reminder": ("app.database.models", "Reminder"),
    "ReminderRepository": ("app.database.reminder_repository", "ReminderRepository"),
    "SessionLocal": ("app.database.connection", "SessionLocal"),
    "engine": ("app.database.connection", "engine"),
    "ensure_schema_columns": ("app.database.connection", "ensure_schema_columns"),
}

__all__ = list(_EXPORTS)


def __getattr__(name: str) -> Any:
    if name not in _EXPORTS:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attr_name = _EXPORTS[name]
    value = getattr(import_module(module_name), attr_name)
    globals()[name] = value
    return value
