"""Build and backtest aT daily retail averages offline. Never writes to Supabase."""
import argparse
import csv
import io
import json
import subprocess
import tempfile
import zipfile
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / 'data/produce_retail_2024_2025.csv'
FIELDS = ['item_code', 'variety_code', 'grade_code', 'unit', 'unit_size']
PERIODS = ['2024년 01월~06월', '2024년 07월~12월', '2025년 01월~08월']
WEEK = timedelta(days=7)


def aggregate(records):
    markets = defaultdict(dict)
    for r in records:
        if not r or r[13] != '소매':
            continue
        if not (r[8].startswith(('2', '4')) or r[8] in ('151', '152')):
            continue
        if not all((r[1], r[10], r[14], r[16], r[21], r[22])):
            continue
        price, size = int(r[16]), int(r[21])
        if price <= 0 or size <= 0:
            continue
        series = (r[8], r[10].zfill(2), r[14].zfill(2), r[22], str(size))
        group = markets[series, r[0]]
        if group.setdefault(r[1], price) != price:
            raise ValueError('Conflicting prices for the same market and day')

    for (series, day), group in markets.items():
        # One vote per reporting market, round half up to whole won.
        if len(day) == 8 and day.isdigit():  # The aT archive uses YYYYMMDD, including on Python 3.10.
            day = f"{day[:4]}-{day[4:6]}-{day[6:]}"
        yield series, date.fromisoformat(day), (sum(group.values()) + len(group) // 2) // len(group)


def rebuild(archive, output=SNAPSHOT):
    prices = defaultdict(dict)
    with zipfile.ZipFile(archive, metadata_encoding='cp949') as z:
        for period in PERIODS:
            with z.open(period + ' 농수축산물 일자별 도소매 가격.csv') as source:
                records = csv.reader(io.TextIOWrapper(source, encoding='cp949', newline=''))
                header = next(records)
                if header[16] != '품목가격' or header[21:23] != ['소매출하단위크기', '소매출하단위명']:
                    raise ValueError('Unexpected aT columns')
                for key, day, price in aggregate(records):
                    if day in prices[key]:
                        raise ValueError('Overlapping survey dates')
                    prices[key][day] = price
    days = sorted({day for values in prices.values() for day in values})
    if not days:
        raise ValueError('No retail observations')
    with output.open('w', encoding='utf-8', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow([*FIELDS, *days])
        for key, values in sorted(prices.items()):
            writer.writerow([*key, *(values.get(day) for day in days)])


def previous_month(day):
    end = day.replace(day=1) - timedelta(days=1)
    return end.replace(day=min(day.day, end.day))


def observations(path=SNAPSHOT):
    with path.open(encoding='utf-8', newline='') as f:
        reader = csv.reader(f)
        header = next(reader)
        n = len(FIELDS)
        days = [date.fromisoformat(s) for s in header[n:]]
        if header[:n] != FIELDS or not days or days != sorted(set(days)):
            raise ValueError('Invalid snapshot header')
        for row in reader:
            identity = dict(zip(FIELDS, row[:n], strict=True))
            prices = {d: int(s) for d, s in zip(days, row[n:], strict=True) if s}
            for day, price in prices.items():
                if price <= 0:
                    raise ValueError('Invalid retail price')
                yield {**identity, 'inspected_at': day.isoformat(), 'price': price,
                       'price_1w_ago': prices.get(day - WEEK),
                       'price_1m_ago': prices.get(previous_month(day))}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive', type=Path, help='Rebuild from the original aT ZIP first')
    args = parser.parse_args()
    if args.archive:
        rebuild(args.archive)
    rows = list(observations())
    print(f'{len(rows)} historical observations', flush=True)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'produce.json'
        path.write_text(json.dumps(rows, ensure_ascii=False), encoding='utf-8')
        subprocess.run(['node', str(ROOT / 'scripts/evaluate_produce.mjs'), str(path), '--annual'], check=True)


if __name__ == '__main__':
    main()
