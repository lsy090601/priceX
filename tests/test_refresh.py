import os
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from pricex.chamgage_client import ChamgageError, latest_endpoint

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import refresh_prices
import sync_produce_prices

ENV = {"SUPABASE_URL": "https://example.test", "SUPABASE_SECRET_KEY": "fake",
       "DATA_GO_KR_SERVICE_KEY": "fake"}


class RefreshTest(unittest.TestCase):
    def test_collects_supported_retail_ingredients_with_comparable_prices(self):
        def item(name, category, unit, price=1500, sale_type='소매'):
            return {
                'exmn_ymd': '20261201', 'ctgry_nm': category, 'item_nm': name,
                'item_cd': name, 'vrty_cd': '01', 'vrty_nm': name,
                'grd_cd': '01', 'grd_nm': '상품', 'unit': unit, 'unit_sz': '1',
                'exmn_dd_prc': price, 'se_nm': sale_type,
            }

        grain = item('현미', '식량작물', 'kg')
        rows = sync_produce_prices.collect_rows([
            grain, grain, item('감자', '식량작물', 'kg'),
            item('새송이버섯', '특용작물', 'g'),
            item('고등어', '수산물', '마리'),
            item('갈치', '수산물', '마리', sale_type='도매'),
            item('명태', '수산물', '마리', price=0),
            item('쇠고기', '축산물', 'g'),
        ], '2026-12-13T00:00:00+00:00')

        self.assertEqual({r['item_name']: r['category'] for r in rows}, {
            '현미': '식량작물', '감자': '채소류', '새송이버섯': '특용작물', '고등어': '수산물',
        })
        self.assertEqual(len(rows), 4)

    @patch('builtins.print')
    def test_survey_age(self, output):
        today = date(2026, 12, 12)
        self.assertEqual(sync_produce_prices.report_survey('2026-12-06', today), 6)
        self.assertEqual(output.call_count, 1)
        self.assertEqual(sync_produce_prices.report_survey('2026-12-05', today), 7)
        self.assertIn('::warning::', output.call_args.args[0])
        with self.assertRaisesRegex(SystemExit, 'future'):
            sync_produce_prices.report_survey('2026-12-13', today)

    def test_latest_release(self):
        paths = {
            '/15083256/v1/uddi:abc': {'get': {'summary': '가격 정보_20261130'}},
            '/15083256/v1/uddi:def': {'get': {'summary': '가격 정보_20261031'}},
            '/123/v1/uddi:123': {'get': {'summary': '정보_20270101'}},
        }
        self.assertEqual(latest_endpoint(paths), 'https://api.odcloud.kr/api/15083256/v1/uddi:abc')

    def test_unknown_catalog_fails_closed(self):
        with self.assertRaises(ChamgageError):
            latest_endpoint({'/15083256/v1/uddi:abc': {'get': {}}})

    def test_missing_settings_before_network(self):
        with self.assertRaisesRegex(SystemExit, 'SUPABASE_SECRET_KEY'):
            refresh_prices.validate_settings({'SUPABASE_URL': 'https://example.test'})

    @patch.dict(os.environ, ENV)
    @patch.object(refresh_prices, 'refresh_forecasts')
    @patch.object(subprocess, 'run')
    def test_forecast_order(self, process, forecast):
        refresh_prices.run('produce')
        self.assertTrue(process.call_args.args[0][1].endswith('sync_produce_prices.py'))
        forecast.assert_not_called()
        process.side_effect = subprocess.CalledProcessError(1, 'sync')
        with self.assertRaises(subprocess.CalledProcessError):
            refresh_prices.run('packaged')
        forecast.assert_not_called()
        process.side_effect = None
        refresh_prices.run('packaged')
        forecast.assert_called_once()

    @patch.dict(os.environ, ENV)
    @patch.object(sys, 'argv', ['sync_produce_prices.py'])
    @patch.object(sync_produce_prices, 'fetch_items', return_value=[])
    @patch.object(sync_produce_prices, 'save')
    def test_no_empty_upload(self, save, fetch):
        with self.assertRaisesRegex(SystemExit, 'No valid produce'):
            sync_produce_prices.main()
        save.assert_not_called()

    @patch.object(sys, 'argv', ['sync_produce_prices.py'])
    @patch.object(sync_produce_prices, 'fetch_items', return_value=[{'se_nm': '소매', 'ctgry_nm': '채소류'}])
    @patch.object(sync_produce_prices, 'to_row', return_value={
        'inspected_at': '2026-12-05', 'item_code': '1', 'variety_code': '1',
        'grade_code': '1', 'unit': 'kg', 'unit_size': 1, 'price': 1000,
    })
    @patch.object(sync_produce_prices, 'report_survey', return_value=7)
    @patch.object(sync_produce_prices, 'save', return_value=201)
    def test_reports_age_after_saving(self, save, survey, row, fetch):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / 'output'
            with patch.dict(os.environ, {**ENV, 'GITHUB_OUTPUT': str(output)}):
                save.side_effect = SystemExit('failed to save')
                with self.assertRaisesRegex(SystemExit, 'failed to save'):
                    sync_produce_prices.main()
                self.assertFalse(output.exists())

                save.side_effect = None
                sync_produce_prices.main()
                self.assertEqual(output.read_text(encoding='utf-8'),
                                 'produce_survey_date=2026-12-05\nproduce_survey_age=7\n')
