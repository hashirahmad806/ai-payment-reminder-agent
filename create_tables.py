from app.database.connection import engine, ensure_schema_columns
from app.database.models import Base


def main() -> None:
    """Create all database tables and apply any missing column migrations."""
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    print("All database tables created successfully!")


if __name__ == "__main__":
    main()
