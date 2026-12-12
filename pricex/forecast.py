"""Transparent baseline price forecasting for monthly product averages."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from fractions import Fraction
from statistics import mean, median


@dataclass(frozen=True)
class MonthlyPrice:
    month: date
    average_price: int


@dataclass(frozen=True)
class PriceForecast:
    predicted_for: date
    predicted_price: int
    direction: str
    confidence: str
    observation_count: int
    training_start: date
    training_end: date


def _next_month(value: date) -> date:
    if value.month == 12:
        return date(value.year + 1, 1, 1)
    return date(value.year, value.month + 1, 1)


def aggregate_monthly(observations: list[tuple[date, int]]) -> list[MonthlyPrice]:
    grouped: dict[date, list[int]] = {}
    for inspected_at, price in observations:
        month = inspected_at.replace(day=1)
        grouped.setdefault(month, []).append(price)
    return [
        MonthlyPrice(month, (2 * sum(prices) + len(prices)) // (2 * len(prices)))
        for month, prices in sorted(grouped.items())
    ]


def forecast_next_month(series: list[MonthlyPrice]) -> PriceForecast | None:
    if len(series) < 3:
        return None
    recent = sorted(series, key=lambda item: item.month)[-12:]
    for previous, current in zip(recent[-3:], recent[-2:]):
        if _next_month(previous.month) != current.month:
            return None

    window = recent[-3:]
    changes = [
        window[index].average_price - window[index - 1].average_price
        for index in range(1, len(window))
    ]
    average_change = mean(changes)
    latest = window[-1].average_price
    raw_prediction = latest + average_change
    lower, upper = latest * 0.8, latest * 1.2
    predicted = round(min(max(raw_prediction, lower), upper))
    change_rate = (predicted - latest) / latest
    direction = "up" if change_rate > 0.02 else "down" if change_rate < -0.02 else "stable"
    confidence = "high" if len(recent) >= 12 else "medium" if len(recent) >= 6 else "low"
    return PriceForecast(
        predicted_for=_next_month(window[-1].month),
        predicted_price=predicted,
        direction=direction,
        confidence=confidence,
        observation_count=len(recent),
        training_start=recent[0].month,
        training_end=recent[-1].month,
    )


def forecast_from_seasonality(
    history: list[MonthlyPrice], current: MonthlyPrice, *, adjusted: bool = False
) -> PriceForecast | None:
    """Use only prior seasonal transitions. The original model is kept for comparison."""
    if current.average_price <= 0:
        return None
    monthly = {item.month: item.average_price for item in history
               if item.month < current.month and item.average_price > 0}
    changes: list[tuple[date, date, Fraction]] = []
    for month, price in sorted(monthly.items()):
        if month.month != current.month.month or price <= 0:
            continue
        following = _next_month(month)
        if following in monthly:
            changes.append((month, following, Fraction(monthly[following] - price, price)))
    if len(changes) < 3:
        return None

    rates = [change[2] for change in changes]
    limit = Fraction(1, 5)
    rate = min(max(median(rates), -limit), limit)
    if adjusted:
        # Only repeated rises or repeated falls provide a directional signal.
        rate = rate / 2 if min(rates) > 0 or max(rates) < 0 else Fraction(0)
        recent = sorted(monthly.items())[-5:] + [(current.month, current.average_price)]
        if len(recent) == 6 and all(_next_month(a[0]) == b[0] for a, b in zip(recent, recent[1:])):
            average = Fraction(sum(price for _, price in recent), 6)
            rate += (average / current.average_price - 1) / 4
        rate = min(max(rate, -limit), limit)
    predicted = max(1, int(current.average_price * (1 + rate) + Fraction(1, 2)))
    delta = Fraction(predicted - current.average_price, current.average_price) if adjusted else rate
    direction = "up" if delta > Fraction(1, 50) else "down" if delta < -Fraction(1, 50) else "stable"
    return PriceForecast(
        predicted_for=_next_month(current.month),
        predicted_price=predicted,
        direction=direction,
        confidence="medium" if len(changes) >= 4 else "low",
        observation_count=len(changes),
        training_start=changes[0][0],
        training_end=changes[-1][1],
    )
