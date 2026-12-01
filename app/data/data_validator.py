import pandas as pd


def check_missing_values(df: pd.DataFrame) -> pd.Series:
    """Return null value counts per column."""
    return df.isnull().sum()


def check_duplicate_ids(df: pd.DataFrame, column: str) -> pd.DataFrame:
    """Return rows with duplicate non-null values in the specified column."""
    non_null = df[column].notna()
    return df[non_null & df.duplicated(subset=[column], keep=False)]


def validate_phone_numbers(df: pd.DataFrame) -> pd.DataFrame:
    """Return customer rows with missing or invalid Pakistani mobile numbers."""
    phone = (
        df["phone"]
        .astype("string")
        .str.strip()
        .str.replace(r"\.0$", "", regex=True)
        .str.replace(r"[\s-]+", "", regex=True)
    )
    valid = phone.str.fullmatch(r"(?:\+92|92|0)3\d{9}", na=False)
    return df[~valid]


def validate_emails(df: pd.DataFrame) -> pd.DataFrame:
    """Return customer rows with non-null, malformed email addresses."""
    email = df["email"].astype("string")
    valid = email.str.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", na=False)
    return df[email.notna() & ~valid]


def validate_payment_amounts(df: pd.DataFrame) -> pd.DataFrame:
    """Return payment rows with missing, non-numeric, or non-positive amounts."""
    amount = pd.to_numeric(df["amount"], errors="coerce")
    return df[amount.isna() | (amount <= 0)]


def validate_payment_dates(df: pd.DataFrame) -> pd.DataFrame:
    """Return payment rows with missing or invalid due dates."""
    dates = pd.to_datetime(df["due_date"], errors="coerce")
    return df[dates.isna()]


def validate_payment_status(df: pd.DataFrame) -> pd.DataFrame:
    """Return payment rows with missing or unrecognized status values."""
    allowed_statuses = {"pending", "paid", "overdue"}
    status = df["status"].astype("string").str.strip().str.lower()
    return df[status.isna() | ~status.isin(allowed_statuses)]


def validate_customer_references(
    customers_df: pd.DataFrame,
    payments_df: pd.DataFrame,
) -> pd.DataFrame:
    """Return payment rows whose customer_id does not exist in customers_df."""
    customer_ids = set(customers_df["customer_id"].dropna())
    return payments_df[~payments_df["customer_id"].isin(customer_ids)]


def validate_all(
    customers_df: pd.DataFrame,
    payments_df: pd.DataFrame,
) -> dict[str, pd.Series | pd.DataFrame]:
    """Run all validation checks across customer and payment DataFrames."""
    return {
        "missing_customer_values": check_missing_values(customers_df),
        "missing_payment_values": check_missing_values(payments_df),
        "duplicate_customer_ids": check_duplicate_ids(customers_df, "customer_id"),
        "duplicate_payment_ids": check_duplicate_ids(payments_df, "payment_id"),
        "invalid_phones": validate_phone_numbers(customers_df),
        "invalid_emails": validate_emails(customers_df),
        "invalid_amounts": validate_payment_amounts(payments_df),
        "invalid_dates": validate_payment_dates(payments_df),
        "invalid_statuses": validate_payment_status(payments_df),
        "unknown_customers": validate_customer_references(customers_df, payments_df),
    }


def summarize_validation_errors(
    report: dict[str, pd.Series | pd.DataFrame],
) -> dict[str, int]:
    """Return non-zero error counts across required fields and DataFrame checks."""
    optional_columns = {
        "missing_customer_values": {"email"},
        "missing_payment_values": {"paid_date"},
    }

    errors: dict[str, int] = {}
    for check_name, result in report.items():
        if isinstance(result, pd.Series):
            ignored = optional_columns.get(check_name, set())
            required = result.drop(labels=list(ignored), errors="ignore")
            count = int(required.sum())
        else:
            count = len(result)

        if count > 0:
            errors[check_name] = count

    return errors
