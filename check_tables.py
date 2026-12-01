from sqlalchemy import inspect

from app.database.connection import engine


def main() -> None:
    """List all tables present in the configured SQLite database."""
    inspector = inspect(engine)
    tables = inspector.get_table_names()

    print("Tables in database:")
    for table in tables:
        print("-", table)


if __name__ == "__main__":
    main()
