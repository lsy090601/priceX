"""Walk-forward test of the seasonal median against keeping the last monthly mean."""
import json
from collections import defaultdict
from datetime import date
from statistics import mean, median

from import_price_history import read_snapshot


def backtest(rows):
    monthly = defaultdict(list)
    for row in rows:
        day = date.fromisoformat(row["inspected_at"])
        monthly[row["product_name"], day.year * 12 + day.month - 1].append(row["average_price"])
    prices = {key: int(mean(values) + 0.5) for key, values in monthly.items()}
    history = defaultdict(list)
    for (name, month), current in sorted(prices.items()):
        actual = prices.get((name, month + 1))
        if not actual:
            continue
        changes = history[name, month % 12]
        if len(changes) >= 3:
            rate = min(0.20, max(-0.20, median(changes)))
            forecast = int(current * (1 + rate) + 0.5)
            yield name, month + 1, current, forecast, actual
        # Reveal the next price only after predicting this transition.
        changes.append((actual - current) / current)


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
                forecastMAPE=mape(3), unchangedMAPE=mape(2))


if __name__ == "__main__":
    print(json.dumps(summarize(list(backtest(read_snapshot())))))
