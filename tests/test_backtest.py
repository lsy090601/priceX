import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from evaluate_packaged import backtest, summarize


class BacktestTest(unittest.TestCase):
    def test_no_lookahead_or_mixed_products(self):
        rows = []
        for year, price in enumerate([110, 120, 101, 60], start=2020):
            rows.extend([
                dict(product_name="A", inspected_at=f"{year}-12-01", average_price=100),
                dict(product_name="A", inspected_at=f"{year+1}-01-01", average_price=price),
                dict(product_name="B", inspected_at=f"{year}-12-01", average_price=90),
            ])
        results = list(backtest(rows))
        self.assertEqual(results, [("A", 2024 * 12, 100, 110, 60)])
        self.assertEqual(summarize(results)["forecastMAPE"], 83.333)
        self.assertEqual(summarize(results)["unchangedMAPE"], 66.667)
