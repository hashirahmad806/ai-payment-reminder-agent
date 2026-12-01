
from app.services.message_service import generate_reminder_message

sample_reminder = {
    "customer_name": "Ahmed Raza",
    "amount": 24500,
    "invoice_number": "INV-2026-002",
    "due_date": "2026-12-03",
    "reminder_type": "upcoming"
}

message = generate_reminder_message(sample_reminder)

print(message)
