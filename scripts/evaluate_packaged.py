"""Walk forward by target month with the same eligibility rule for all methods."""
import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from statistics import mean

from import_price_history import read_snapshot

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pricex.forecast import aggregate_monthly, forecast_from_seasonality


def backtest(rows, *, adjusted=False, skip_recent=False):
    products = defaultdict(list)
    for row in rows:
        day = date.fromisoformat(row["inspected_at"])
        products[row["product_name"]].append((day, row["average_price"]))
    for name, items in sorted(products.items()):
        series = aggregate_monthly(items)
        for index, current in enumerate(series[:-1]):
            history = series[:index]
            if skip_recent:
                # Simulate a missing recent window without removing last year's seasonal data.
                history = [p for p in history if month_id(current.month) - month_id(p.month) > 5]
            result = forecast_from_seasonality(history, current, adjusted=adjusted)
            actual = series[index + 1]
            if result and actual.month == result.predicted_for:
                yield (name, month_id(actual.month), current.average_price,
                       result.predicted_price, actual.average_price)


def month_id(day):
    return day.year * 12 + day.month - 1


def summarize(results):
    if not results:
        raise ValueError("No eligible transitions")
    def mape(index):
        return round(100 * mean(abs(r[index] - r[4]) / r[4] for r in results), 3)
    def label(m):
        return f"{m // 12}-{m % 12 + 1:02}"
    months = [r[1] for r in results]
    return dict(products=len({r[0] for r in results}), matched=len(results),
                start=label(min(months)), end=label(max(months)),
                forecastMAPE=mape(3), unchangedMAPE=mape(2),
                maeWon=round(mean(abs(r[3] - r[4]) for r in results), 2))


if __name__ == "__main__":
    rows = read_snapshot()
    models = {
        "seasonal": list(backtest(rows)),
        "adjusted": list(backtest(rows, adjusted=True)),
        "without_recent_window": list(backtest(rows, adjusted=True, skip_recent=True)),
    }
    def cohort(results):
        return [(name, month, current, actual) for name, month, current, _, actual in results]
    for model, results in models.items():
        if cohort(results) != cohort(models["seasonal"]):
            raise ValueError("Model comparison requires identical products and target months")
        for year in (2023, 2024):
            subset = [r for r in results if r[1] // 12 == year]
            print(json.dumps({"model": model, **summarize(subset)}))
