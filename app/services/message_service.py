
def generate_reminder_message(reminder):

    customer_name = reminder["customer_name"]
    amount = reminder["amount"]
    invoice = reminder["invoice_number"]
    due_date = reminder["due_date"]
    reminder_type = reminder["reminder_type"]

    if reminder_type == "overdue":

        message = (
            f"Hello {customer_name}, "
            f"this is a friendly reminder that your payment of "
            f"PKR {amount:,.2f} for invoice {invoice} "
            f"was due on {due_date}. "
            f"Please arrange the payment at your earliest convenience. "
            f"Thank you."
        )

    elif reminder_type == "due_today":

        message = (
            f"Hello {customer_name}, "
            f"your payment of PKR {amount:,.2f} "
            f"for invoice {invoice} is due today ({due_date}). "
            f"Please arrange the payment. Thank you."
        )

    else:

        message = (
            f"Hello {customer_name}, "
            f"this is a friendly reminder that your payment of "
            f"PKR {amount:,.2f} for invoice {invoice} "
            f"is due on {due_date}. "
            f"Please make the payment on time. Thank you."
        )

    return message



from app.tools.reminder_tools import get_payments_needing_reminders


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
