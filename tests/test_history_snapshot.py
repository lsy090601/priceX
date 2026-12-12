import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import import_price_history as history


class HistorySnapshotTest(unittest.TestCase):
    def test_snapshot_integrity(self):
        rows = history.read_snapshot()
        dates = {row["inspected_at"] for row in rows}
        self.assertEqual((len(dates), min(dates), max(dates)), (174, "2020-01-10", "2024-12-20"))
        self.assertEqual(len({(r["product_name"], r["inspected_at"]) for r in rows}), 42066)
        self.assertEqual({r["source"] for r in rows}, {"chamgage_product_statistics"})
        prices = [r["average_price"] for r in rows if r["product_name"] == "해표 꽃소금(1kg)"
                  and r["inspected_at"] == "2020-01-10"]
        self.assertEqual(prices, [1397])

    @patch.object(history, "load_local_env")
    @patch.object(history, "upsert")
    def test_source_selection(self, upload, _):
        with patch.object(sys, "argv", ["import", "--snapshot", "--batch-size", "1000"]):
            history.main()
        self.assertEqual(len(upload.call_args.args[0]), 42066)
        self.assertEqual(upload.call_args.args[1], 1000)
        with patch.object(sys, "argv", ["import", "original.csv"]), patch.object(history, "read_rows") as read:
            history.main()
            read.assert_called_once_with(Path("original.csv"))
