
from app.services.message_service import generate_all_reminder_messages

messages = generate_all_reminder_messages()

for item in messages:
    print("\n--------------------------------")
    print("Customer:", item["customer_name"])
    print("Payment ID:", item["payment_id"])
    print("Reminder type:", item["reminder_type"])
    print("Message:", item["message"])

print("\nTotal messages generated:", len(messages))

