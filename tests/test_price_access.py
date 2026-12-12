import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import check_price_access as access


class PublicPriceTest(unittest.TestCase):
    def exercise(self, total=4000, method="seasonal_damped_v2"):
        responses = {
            "produce_prices": [{"item_name": "사과"}],
            "price_forecasts": [{"product_name": "우유"}],
            "rpc/search_produce_prices": [{"item_name": "사과", "price": 1500}],
            "rpc/search_price_products": [{"product_name": "우유", "min_price": 2000,
                                           "inspected_at": "2026-11-20"}],
            "rpc/compare_product_prices": [{"price": 2000, "inspected_at": "2026-11-20"}],
            "rpc/recommend_purchase_plan": {"is_complete": True, "multi_store_total": total},
            "rpc/get_product_price_history": [{"average_price": 1950}],
            "rpc/get_latest_price_forecast": [{"predicted_price": 2050, "observation_count": 4,
                                               "predicted_for": "2026-12-01"}],
            "rpc/search_price_forecasts": [{"product_name": "우유", "method": method}],
        }

        def reply(url, path, key, body=None):
            self.assertEqual(key, "public" if path.startswith("rpc/") else "server")
            return responses.pop(path.split("?")[0])

        with patch.object(access, "request", side_effect=reply):
            access.verify_app_prices("https://example.test", "server", "public")
        self.assertFalse(responses)

    def test_public_read_path(self):
        self.exercise()

    @patch("builtins.print")
    def test_warns_when_packaged_forecast_uses_previous_method(self, output):
        self.exercise(method="seasonal_median")
        self.assertIn("::warning::", output.call_args.args[0])

    def test_rejects_wrong_basket(self):
        with self.assertRaisesRegex(SystemExit, "basket total"):
            self.exercise(2000)

    def test_empty_database(self):
        with patch.object(access, "request", return_value=[]):
            access.verify_app_prices("https://example.test", "server", "public")
