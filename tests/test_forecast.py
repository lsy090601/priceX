import unittest
from datetime import date

from pricex.forecast import (
    MonthlyPrice,
    aggregate_monthly,
    forecast_from_seasonality,
    forecast_next_month,
)


class ForecastTest(unittest.TestCase):
    @staticmethod
    def seasonal_history(prices=(1100, 1100, 1100)):
        return [MonthlyPrice(date(year, month, 1), value)
                for year, after in enumerate(prices, start=2020)
                for month, value in ((9, 1000), (10, after))]

    def test_half_up_rounding_and_no_future_history(self):
        self.assertEqual(aggregate_monthly([
            (date(2024, 9, 1), 1000), (date(2024, 9, 2), 1001)
        ])[0].average_price, 1001)
        current = MonthlyPrice(date(2024, 9, 1), 2000)
        history = self.seasonal_history()[:4] + [
            current, MonthlyPrice(date(2024, 10, 1), 9000),
            MonthlyPrice(date(2025, 9, 1), 1000), MonthlyPrice(date(2025, 10, 1), 5000)]
        self.assertIsNone(forecast_from_seasonality(history, current, adjusted=True))

    def test_damped_consistent_change_and_disagreement(self):
        current = MonthlyPrice(date(2026, 9, 1), 2000)
        for values, expected in [((1100, 1100, 1100), 2100), ((900, 900, 900), 1900),
                                 ((1100, 1200, 900), 2000), ((900, 1000, 900), 2000),
                                 ((1800, 1800, 1700), 2200)]:
            with self.subTest(values=values):
                result = forecast_from_seasonality(self.seasonal_history(values), current, adjusted=True)
                self.assertEqual(result.predicted_price, expected)

    def test_six_month_window_including_current_and_missing_month(self):
        current = MonthlyPrice(date(2026, 9, 1), 2000)
        window = [MonthlyPrice(date(2026, m, 1), 1520) for m in range(4, 9)]
        complete = self.seasonal_history() + window
        result = forecast_from_seasonality(complete, current, adjusted=True)
        # 1600 average: -100 from smoothing, +100 from past Septembers.
        self.assertEqual((result.predicted_price, result.direction), (2000, "stable"))
        incomplete = [p for p in complete if p.month != date(2026, 6, 1)]
        self.assertEqual(forecast_from_seasonality(incomplete, current, adjusted=True).predicted_price, 2100)

    def test_total_adjustment_is_capped(self):
        high = [MonthlyPrice(date(2026, m, 1), 5000) for m in range(4, 9)]
        result = forecast_from_seasonality(self.seasonal_history() + high,
                                           MonthlyPrice(date(2026, 9, 1), 1000), adjusted=True)
        self.assertEqual(result.predicted_price, 1200)

    def test_aggregates_multiple_inspections_per_month(self):
        result = aggregate_monthly([
            (date(2026, 7, 5), 1000),
            (date(2026, 7, 20), 1200),
            (date(2026, 8, 5), 1300),
        ])
        self.assertEqual([1100, 1300], [item.average_price for item in result])

    def test_predicts_from_three_consecutive_months(self):
        result = forecast_next_month([
            MonthlyPrice(date(2026, 7, 1), 1000),
            MonthlyPrice(date(2026, 8, 1), 1100),
            MonthlyPrice(date(2026, 9, 1), 1200),
        ])
        self.assertIsNotNone(result)
        assert result is not None
        self.assertEqual(1300, result.predicted_price)
        self.assertEqual("up", result.direction)
        self.assertEqual("low", result.confidence)
        self.assertEqual(date(2026, 10, 1), result.predicted_for)

    def test_refuses_to_predict_across_missing_months(self):
        result = forecast_next_month([
            MonthlyPrice(date(2024, 11, 1), 1000),
            MonthlyPrice(date(2024, 12, 1), 1100),
            MonthlyPrice(date(2026, 9, 1), 1200),
        ])
        self.assertIsNone(result)

    def test_uses_historical_seasonality_when_recent_months_are_missing(self):
        history = []
        for year, september, october in (
            (2020, 1000, 1100),
            (2021, 1200, 1320),
            (2022, 900, 990),
            (2023, 1500, 1650),
        ):
            history.extend([
                MonthlyPrice(date(year, 9, 1), september),
                MonthlyPrice(date(year, 10, 1), october),
            ])
        result = forecast_from_seasonality(
            history, MonthlyPrice(date(2026, 9, 1), 2000)
        )
        self.assertIsNotNone(result)
        assert result is not None
        self.assertEqual(2200, result.predicted_price)
        self.assertEqual("up", result.direction)
        self.assertEqual("medium", result.confidence)

    def test_requires_three_seasonal_transitions(self):
        history = [
            MonthlyPrice(date(2022, 9, 1), 1000),
            MonthlyPrice(date(2022, 10, 1), 1100),
            MonthlyPrice(date(2023, 9, 1), 1000),
            MonthlyPrice(date(2023, 10, 1), 1100),
        ]
        self.assertIsNone(
            forecast_from_seasonality(history, MonthlyPrice(date(2026, 9, 1), 2000))
        )


if __name__ == "__main__":
    unittest.main()
