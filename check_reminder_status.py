
from sqlalchemy import func
from app.database.connection import SessionLocal
from app.database.models import Reminder

session = SessionLocal()

try:
    results = (
        session.query(Reminder.status, func.count(Reminder.reminder_id))
        .group_by(Reminder.status)
        .all()
    )

    print("REMINDER STATUS REPORT")

    for status, count in results:
        print(f"{status}: {count}")

finally:
    session.close()
