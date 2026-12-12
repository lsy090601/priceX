import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import produce_history as history


def record(market, price, kind='소매', size='1', grade='4'):
    row = [''] * 26
    row[0:2] = ['20250203', market]
    row[8], row[10], row[13], row[14] = '152', '1', kind, grade
    row[16], row[21], row[22] = str(price), size, 'kg'
    return row


class ProduceHistoryTest(unittest.TestCase):
    def test_market_averages_and_separate_units(self):
        records = [record('a', 100), record('b', 101), record('b', 101),
                   record('c', 235, '도매'), record('d', 0), record('e', 200, size='2'),
                   record('f', 88, grade='5')]
        prices = {key: value for key, day, value in history.aggregate(records)}
        self.assertEqual(prices, {('152', '01', '04', 'kg', '1'): 101,
                                  ('152', '01', '04', 'kg', '2'): 200,
                                  ('152', '01', '05', 'kg', '1'): 88})
        with self.assertRaises(ValueError):
            list(history.aggregate([record('a', 100), record('a', 200)]))

    def test_calendar_lags_never_fill_gaps(self):
        self.assertEqual(history.previous_month(date(2025, 1, 1)), date(2024, 12, 1))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'sample.csv'
            path.write_text(','.join(history.FIELDS) + ',2024-02-29,2024-03-24,2024-03-31,2024-04-07\n'
                            '152,01,04,kg,1,300,400,500,900\n'
                            '152,02,04,kg,1,200,,600,800\n', encoding='utf-8')
            rows = [r for r in history.observations(path) if r['inspected_at'] == '2024-03-31']
        self.assertEqual([(r['price_1w_ago'], r['price_1m_ago']) for r in rows],
                         [(400, 300), (None, 200)])

    def test_snapshot_and_target_year_split(self):
        rows = list(history.observations())
        def key(r):
            return tuple(r[f] for f in history.FIELDS)
        dates = {(key(r), date.fromisoformat(r['inspected_at'])) for r in rows}
        self.assertEqual(len(rows), 32274)
        self.assertEqual(len(dates), len(rows))
        self.assertEqual(len({d for _, d in dates}), 403)
        self.assertEqual(len({k for k, _ in dates}), 136)
        counts = {}
        for r in rows:
            day = date.fromisoformat(r['inspected_at']) + history.WEEK
            if r['price_1w_ago'] and r['price_1m_ago'] and (key(r), day) in dates:
                counts[day.year] = counts.get(day.year, 0) + 1
        self.assertEqual(counts, {2024: 7458, 2025: 6126})
