from typing import Any

from pydantic import BaseModel, Field


class ReminderMessagePayload(BaseModel):
    """Structured reminder item ready for message delivery."""

    payment_id: str
    customer_name: str
    phone: str
    reminder_type: str
    message: str


class WhatsAppSendResult(BaseModel):
    """Result returned after sending a WhatsApp message."""

    success: bool
    recipient: str
    message_id: str | None = None
    raw_response: dict[str, Any] = Field(default_factory=dict)


class ReminderDispatchSummary(BaseModel):
    """Batch summary for approved reminder dispatch."""

    total: int
    sent: int
    failed: int
    errors: list[str] = Field(default_factory=list)
    results: list[dict[str, Any]] = Field(default_factory=list)
