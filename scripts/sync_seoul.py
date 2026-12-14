"""Seoul Open Data OA-1170. Keep the latest weekly round, never mix survey sizes."""
import argparse
import csv
from datetime import date, datetime, timedelta, timezone
import html
import io
import json
import os
from pathlib import Path
import urllib.parse
import urllib.request

from sync_produce_prices import load_local_env

ROOT = Path(__file__).resolve().parents[1]
CATALOG = json.loads((ROOT / "data/seoul_catalog.json").read_text(encoding="utf-8"))
SOURCE = "https://data.seoul.go.kr/dataList/OA-1170/S/1/datasetView.do"
CSV = "https://datafile.seoul.go.kr/bigfile/iot/sheet/csv/download.do"
KST = timezone(timedelta(hours=9))


def download(month):
    args = dict(srvType="S", infId="OA-1170", serviceKind="1", pageNo="1",
                filterCol="CHCK_YMD", txtFilter=month)
    req = urllib.request.Request(CSV, data=urllib.parse.urlencode(args).encode(),
                                 headers={"Referer": SOURCE, "User-Agent": "PriceX/1.0 (Seoul open data)"})
    with urllib.request.urlopen(req, timeout=100) as res:
        raw = res.read(16_000_001)
        if len(raw) > 16_000_000:
            raise ValueError("Seoul server did not return a bounded month")
        return raw


def parse(raw):
    text = raw.decode("utf-8-sig" if raw.startswith(b"\xef\xbb\xbf") else "cp949")
    reader = csv.DictReader(io.StringIO(text))
    required = {"점검일자", "자치구 이름", "시장/마트 이름", "품목 번호", "가격(원)", "비고", "실판매규격",
                "품목 이름", "단위", "품종", "시장유형 구분(시장/마트) 이름"}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError("Unexpected Seoul CSV header")
    return list(reader)


def normalize(rows, today):
    valid = []
    for row in rows:
        code = row["품목 번호"]
        spec = CATALOG.get(code)
        if not spec or row["비고"].strip() or row["실판매규격"].strip():
            continue  # Ambiguous pack, sale, card or bundle conditions.
        if (row["품목 이름"].strip(), row["품종"].strip(), row["단위"].strip()) != (
                spec["label"], spec["variety"], spec["unit"]):
            continue
        district, store = row["자치구 이름"].strip(), html.unescape(row["시장/마트 이름"].strip())
        store_type = {"전통시장": "market", "대형마트": "mart"}.get(row["시장유형 구분(시장/마트) 이름"])
        try:
            at = date.fromisoformat(row["점검일자"])
            price = int(row["가격(원)"])
        except (ValueError, TypeError):
            continue
        if not (0 < price <= 1_000_000 and 0 <= (today - at).days <= 27 and
                district.endswith("구") and store and store_type):
            continue
        valid.append((at, code, (district, store, store_type), price))
    if not valid:
        raise ValueError("No recent, comparable observations")
    latest = max(v[0] for v in valid)
    if (today - latest).days > 20:
        raise ValueError("Survey expired")
    # Group the observations in Tuesday through Monday windows.
    start = latest - timedelta(days=(latest.weekday() - 1) % 7)
    picked, previous = {}, {}
    for at, code, store, price in sorted(valid):
        key = code, store
        if at < start:
            previous[key, at] = price if previous.get((key, at), price) == price else None
            continue
        prior = picked.get(key)
        picked[key] = (at, None if prior and prior[0] == at and prior[1] != price else price)
    stores = sorted({s for (_, s), (_, price) in picked.items() if price})
    indexes = {store: i for i, store in enumerate(stores)}
    products = {}
    for (code, store), (at, price) in sorted(picked.items()):
        if price:
            last = previous.get(((code, store), at - timedelta(days=7)))
            products.setdefault(code, []).append([indexes[store], price, (latest - at).days, last or 0])
    return dict(through=latest.isoformat(), stores=stores, products=products)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", type=Path, nargs="+")
    parser.add_argument("--snapshot", type=Path)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    today = datetime.now(KST).date()
    if args.csv:
        rows = [record for path in args.csv for record in parse(path.read_bytes())]
    else:
        rows = parse(download(today.strftime("%Y-%m")))
        if today.day <= 22:
            previous = today.replace(day=1) - timedelta(days=1)
            if not rows or max(r["점검일자"] for r in rows) < today.replace(day=14).isoformat():
                rows += parse(download(previous.strftime("%Y-%m")))
    result = normalize(rows, today)
    n = sum(len(offers) for offers in result["products"].values())
    districts = len({s[0] for s in result["stores"]})
    print(f'Seoul {result["through"]}: {districts} districts, {len(result["stores"])} markets, '
          f'{len(result["products"])} products, {n} prices')
    if n < 1500 or districts < 20 or len(result["products"]) < 35:
        raise ValueError("Incomplete survey, retaining last known snapshot")
    payload = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if args.snapshot:
        args.snapshot.write_bytes(payload + b"\n")
    if args.publish:
        load_local_env()
        target = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/seoul_retail_surveys?on_conflict=through"
        req = urllib.request.Request(target, data=payload, headers={
            "apikey": os.environ["SUPABASE_SECRET_KEY"], "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal"})
        with urllib.request.urlopen(req, timeout=40) as res:
            print("Seoul public snapshot HTTP", res.status)


if __name__ == "__main__":
    main()
