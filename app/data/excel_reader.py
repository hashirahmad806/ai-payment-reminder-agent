from pathlib import Path

import pandas as pd

DEFAULT_WORKBOOK_PATH = Path(__file__).resolve().parents[2] / "data" / "sample_customers.xlsx"


def load_excel_data(
    file_path: Path | str = DEFAULT_WORKBOOK_PATH,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Load Customers and Payments sheets from an Excel workbook."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"Excel workbook not found: {path}")
    if path.stat().st_size == 0:
        raise ValueError(f"Excel workbook is empty: {path}")

    customers_df = pd.read_excel(
        path,
        sheet_name="Customers",
        dtype={"phone": "string"},
    )
    payments_df = pd.read_excel(
        path,
        sheet_name="Payments",
    )
    return customers_df, payments_df


if __name__ == "__main__":
    customers_df, payments_df = load_excel_data()
    print("Customers:")
    print(customers_df.head())
    print("Payments:")
    print(payments_df.head())
