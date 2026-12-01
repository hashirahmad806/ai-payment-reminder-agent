from pathlib import Path

from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.orm import sessionmaker

# project root directory
BASE_DIR = Path(__file__).resolve().parents[2]

# DataBase File Location
DATABASE_DIR = BASE_DIR / "data"
DATABASE_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_PATH = DATABASE_DIR / "payment_reminder.db"

# SQlite Connection Url
DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"

# create DATA Base Engine
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)


# Enable Foreign KEY constraint in Sqlite
@event.listens_for(engine, "connect")
def enable_foreign_keys(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


# create dataBase sessions
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def ensure_schema_columns(target_engine: Engine = engine) -> None:
    """Safely add newly introduced columns to existing SQLite tables if missing."""
    inspector = inspect(target_engine)
    if "reminders" not in inspector.get_table_names():
        return

    existing_columns = {col["name"] for col in inspector.get_columns("reminders")}
    migrations = {
        "whatsapp_message_id": "ALTER TABLE reminders ADD COLUMN whatsapp_message_id VARCHAR(120)",
        "error_message": "ALTER TABLE reminders ADD COLUMN error_message TEXT",
    }

    with target_engine.begin() as conn:
        for col_name, ddl in migrations.items():
            if col_name not in existing_columns:
                conn.execute(text(ddl))


if DATABASE_PATH.exists():
    ensure_schema_columns(engine)

