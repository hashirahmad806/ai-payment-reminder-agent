"""Database engine/session setup and lightweight migrations."""
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateIndex, CreateTable

# project root directory
BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env", override=False)

# DataBase File Location
DATABASE_DIR = BASE_DIR / "data"
DATABASE_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_PATH = DATABASE_DIR / "payment_reminder.db"


def _normalize_database_url(url: str) -> str:
    """Point the PostgreSQL addresses hosts hand out at the installed driver (psycopg 3)."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def _resolve_database_url() -> str:
    """Resolve DATABASE_URL from environment or default to local SQLite."""
    configured = os.getenv("DATABASE_URL", "").strip()
    if configured:
        return _normalize_database_url(configured)
    return f"sqlite:///{DATABASE_PATH.as_posix()}"


DATABASE_URL = _resolve_database_url()
_IS_SQLITE = DATABASE_URL.startswith("sqlite")

# create DATA Base Engine
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _IS_SQLITE else {},
    # Hosted databases close idle connections; check one before using it.
    pool_pre_ping=not _IS_SQLITE,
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
    if "approved_at" not in existing:
        alter_statements.append("ALTER TABLE reminders ADD COLUMN approved_at TIMESTAMP")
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


def _rebuild_sqlite_payments(target_engine: Engine) -> None:
    """Copy payments into a table without the old rule. SQLite cannot drop one in place."""
    from app.database.models import Payment

    table = Payment.__table__
    columns = [col["name"] for col in inspect(target_engine).get_columns("payments")]
    unknown = set(columns) - set(table.columns.keys())
    if unknown:
        raise RuntimeError(f"payments has columns this version does not know: {sorted(unknown)}")
    create = str(CreateTable(table).compile(target_engine)).replace(
        "CREATE TABLE payments", "CREATE TABLE payments_new", 1
    )
    names = ", ".join(columns)
    raw = target_engine.raw_connection()
    connection = raw.driver_connection
    previous = connection.isolation_level
    try:
        # Python must not open transactions by itself here: the whole swap is one transaction.
        connection.isolation_level = None
        enforced = connection.execute("PRAGMA foreign_keys").fetchone()[0]
        connection.execute("PRAGMA foreign_keys=OFF")
        connection.execute("BEGIN IMMEDIATE")
        try:
            connection.execute(create)
            connection.execute(f"INSERT INTO payments_new ({names}) SELECT {names} FROM payments")
            connection.execute("DROP TABLE payments")
            connection.execute("ALTER TABLE payments_new RENAME TO payments")
            for index in sorted(table.indexes, key=lambda item: item.name or ""):
                connection.execute(str(CreateIndex(index).compile(target_engine)))
            connection.execute("COMMIT")
        except Exception:
            connection.execute("ROLLBACK")
            raise
        finally:
            connection.execute(f"PRAGMA foreign_keys={'ON' if enforced else 'OFF'}")
    finally:
        connection.isolation_level = previous
        raw.close()


def _sqlite_invoice_rule_exists(target_engine: Engine) -> bool:
    """Ask SQLite itself; reading the table's text misses some ways of writing the rule."""
    with target_engine.connect() as conn:
        for row in conn.execute(text("PRAGMA index_list(payments)")).all():
            # origin "u": created by a UNIQUE rule inside the table, so it cannot be dropped alone.
            if row[3] == "u":
                columns = conn.execute(text("SELECT name FROM pragma_index_info(:index)"), {"index": row[1]})
                if columns.scalars().all() == ["invoice_number"]:
                    return True
    return False


def ensure_invoice_numbers_per_company(target_engine: Engine = engine) -> None:
    """Older databases allowed each invoice number once across all companies."""
    inspector = inspect(target_engine)
    if "payments" not in inspector.get_table_names():
        return
    old_rules = []
    if target_engine.dialect.name != "sqlite":
        rules = inspector.get_unique_constraints("payments")
        old_rules = [rule for rule in rules if rule["column_names"] == ["invoice_number"]]
    elif _sqlite_invoice_rule_exists(target_engine):
        _rebuild_sqlite_payments(target_engine)
        return

    from app.database.models import Payment

    with target_engine.begin() as conn:
        for rule in old_rules:
            name = conn.dialect.identifier_preparer.quote(rule["name"])
            conn.execute(text(f"ALTER TABLE payments DROP CONSTRAINT {name}"))
        for index in Payment.__table__.indexes:
            if index.unique:
                index.create(conn, checkfirst=True)


def ensure_company_billing_columns(target_engine: Engine = engine) -> None:
    """Add the subscription columns to companies tables made before they existed."""
    inspector = inspect(target_engine)
    if "companies" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("companies")}
    wanted = {"monthly_fee": "DOUBLE PRECISION", "paid_until": "DATE", "paused_at": "TIMESTAMP"}
    with target_engine.begin() as conn:
        for name, kind in wanted.items():
            if name not in existing:
                conn.execute(text(f"ALTER TABLE companies ADD COLUMN {name} {kind}"))


def ensure_database_schema(target_engine: Engine = engine) -> None:
    """Run additive migrations needed by legacy and workspace features."""
    ensure_reminder_delivery_columns(target_engine)
    ensure_company_scope_columns(target_engine)
    ensure_invoice_numbers_per_company(target_engine)
    ensure_company_billing_columns(target_engine)


ensure_database_schema(engine)
