from app.database.connection import engine
from app.database.models import Base


def main() -> None:
    """Create all database tables defined on SQLAlchemy metadata."""
    Base.metadata.create_all(bind=engine)
    print("All database tables created successfully!")


if __name__ == "__main__":
    main()
