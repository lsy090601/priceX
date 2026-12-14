from datetime import date
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import sync_seoul as source


def record(day="2026-12-02", price=1000, **fields):
    return {
        "점검일자": day, "시장/마트 이름": "테스트시장", "자치구 이름": "도봉구",
        "품목 번호": "2", "가격(원)": str(price), "비고": "", "실판매규격": "",
        "품목 이름": "사과(부사) 1개", "품종": "부사", "단위": "",
        "시장유형 구분(시장/마트) 이름": "전통시장", **fields,
    }


class SeoulSurveyTests(unittest.TestCase):
    today = date(2026, 12, 14)

    def test_matching_pack_and_shop_on_exact_week(self):
        rows = [record(), record("2026-11-25", 800), record("2026-11-24", 500),
                record("2026-11-25", 400, **{"자치구 이름": "중구"}),
                record("2026-12-07", 950, **{"시장/마트 이름": "다른시장"})]
        result = source.normalize(rows, self.today)
        self.assertEqual(result["through"], "2026-12-07")
        self.assertEqual(result["products"]["2"], [[0, 950, 0, 0], [1, 1000, 5, 800]])

    def test_bad_size_promotion_and_unknown_items_are_excluded(self):
        dirty = [{"비고": "행사"}, {"실판매규격": "2개"}, {"단위": "100g"},
                 {"품종": "다른품종"}, {"품목 번호": "40400"}, {"품목 이름": "다른품목"},
                 {"점검일자": "2026-12-15"}, {"가격(원)": "0"}, {"가격(원)": "-1"},
                 {"시장유형 구분(시장/마트) 이름": "기타"}]
        rows = [record()] + [record(price=200, **changes) for changes in dirty]
        self.assertEqual(source.normalize(rows, self.today)["products"], {"2": [[0, 1000, 0, 0]]})

    def test_duplicate_conflicting_prices_and_expiration(self):
        self.assertEqual(source.normalize([record(), record(price=500)], self.today)["products"], {})
        self.assertEqual(source.normalize([record(), record()], self.today)["products"], {"2": [[0, 1000, 0, 0]]})
        with self.assertRaises(ValueError):
            source.normalize([record("2026-11-21")], self.today)
        with self.assertRaises(ValueError):
            source.parse(b"invalid header")

    def test_snapshot_only_includes_interpretable_prices(self):
        data = json.loads((source.ROOT / "data/seoul_retail.json").read_text(encoding="utf-8"))
        self.assertEqual(len({(r["kind"], r["name"]) for r in source.CATALOG.values()}), len(source.CATALOG))
        self.assertGreaterEqual(len(data["products"]), 35)
        for code, offers in data["products"].items():
            spec = source.CATALOG[code]
            self.assertGreater(spec["multiplier"], 0)
            if spec["kind"] == "produce":
                self.assertRegex(spec["cartUnit"], r"^\d+(\.\d+)?\D+")
            self.assertEqual(len(set(row[0] for row in offers)), len(offers))
            for index, price, days, prior in offers:
                self.assertTrue(0 <= index < len(data["stores"]) and 0 <= days <= 6)
                self.assertTrue(0 < price <= 1_000_000 and prior >= 0)
