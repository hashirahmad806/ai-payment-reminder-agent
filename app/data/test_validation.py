import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import pandas as pd

from app.data.data_validator import validate_all
from app.data.excel_reader import load_excel_data


def main() -> None:
    """Load sample workbook data and print all validation check results."""
    customers_df, payments_df = load_excel_data()
    report = validate_all(customers_df, payments_df)

    for check_name, result in report.items():
        print(f"\n{check_name}:")
        if isinstance(result, pd.Series):
            print(result)
        else:
            print(f"Invalid records: {len(result)}")
            print(result)


if __name__ == "__main__":
    main()
