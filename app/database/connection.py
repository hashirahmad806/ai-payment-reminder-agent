"""Database engine/session setup and lightweight migrations."""
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

# project root directory
BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env", override=False)

# DataBase File Location
DATABASE_DIR = BASE_DIR / "data"
DATABASE_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_PATH = DATABASE_DIR / "payment_reminder.db"


def _resolve_database_url() -> str:
    """Resolve DATABASE_URL from environment or default to local SQLite."""
    configured = os.getenv("DATABASE_URL", "").strip()
    if configured:
        if configured.startswith("postgres://"):
            return configured.replace("postgres://", "postgresql://", 1)
        return configured
    return f"sqlite:///{DATABASE_PATH.as_posix()}"


DATABASE_URL = _resolve_database_url()
_IS_SQLITE = DATABASE_URL.startswith("sqlite")

# create DATA Base Engine
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _IS_SQLITE else {},
)


if _IS_SQLITE:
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


def _add_column_if_missing(conn, table: str, column: str, ddl: str) -> None:
    """Add a column when missing (SQLite-safe additive migration)."""
    cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
    if column not in cols:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))


def ensure_reminder_delivery_columns(target_engine: Engine = engine) -> None:
    """Safely add delivery-tracking columns to pre-existing reminders tables."""
    inspector = inspect(target_engine)
    if "reminders" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("reminders")}
    alter_statements: list[str] = []
    if "whatsapp_message_id" not in existing:
        alter_statements.append(
            "ALTER TABLE reminders ADD COLUMN whatsapp_message_id VARCHAR(120)"
        )
    if "delivery_status" not in existing:
        alter_statements.append(
            "ALTER TABLE reminders ADD COLUMN delivery_status VARCHAR(30)"
        )
    if "failure_reason" not in existing:
        alter_statements.append(
            "ALTER TABLE reminders ADD COLUMN failure_reason VARCHAR(500)"
        )
    if not alter_statements:
        return
    with target_engine.begin() as conn:
        for stmt in alter_statements:
            conn.execute(text(stmt))
        if "error_message" in existing and "failure_reason" not in existing:
            conn.execute(
                text(
                    "UPDATE reminders SET failure_reason = error_message "
                    "WHERE failure_reason IS NULL AND error_message IS NOT NULL"
                )
            )


def ensure_company_scope_columns(target_engine: Engine = engine) -> None:
    """Add nullable company_id columns to legacy business tables if missing."""
    inspector = inspect(target_engine)
    tables = set(inspector.get_table_names())
    statements: list[tuple[str, str, str]] = [
        ("customers", "company_id", "VARCHAR(40)"),
        ("payments", "company_id", "VARCHAR(40)"),
        ("reminders", "company_id", "VARCHAR(40)"),
    ]
    if not any(t in tables for t, _, _ in statements):
        return
    with target_engine.begin() as conn:
        dialect = conn.dialect.name
        for table, column, ddl in statements:
            if table not in tables:
                continue
            if dialect == "sqlite":
                _add_column_if_missing(conn, table, column, ddl)
            else:
                # Best-effort generic additive migration.
                existing = {col["name"] for col in inspect(conn).get_columns(table)}
                if column not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
        # Helpful indexes for scoped lookups.
        if dialect == "sqlite":
            for stmt in [
                "CREATE INDEX IF NOT EXISTS ix_customers_company_id ON customers(company_id)",
                "CREATE INDEX IF NOT EXISTS ix_payments_company_id ON payments(company_id)",
                "CREATE INDEX IF NOT EXISTS ix_reminders_company_id ON reminders(company_id)",
            ]:
                try:
                    conn.execute(text(stmt))
                except Exception:
                    pass


def ensure_database_schema(target_engine: Engine = engine) -> None:
    """Run additive migrations needed by legacy and workspace features."""
    ensure_reminder_delivery_columns(target_engine)
    ensure_company_scope_columns(target_engine)


ensure_database_schema(engine)
