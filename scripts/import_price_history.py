"""Import the official Chamgage product-average history CSV into Supabase."""

from __future__ import annotations

import argparse
import csv
import json
import os
import time
from datetime import date
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


def load_local_env() -> None:
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def read_rows(path: Path) -> list[dict[str, object]]:
    with path.open("r", encoding="cp949", newline="") as handle:
        reader = csv.DictReader(handle)
        required = {"조사일", "상품명", "평균판매가격"}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError(f"필수 열이 없습니다: {', '.join(sorted(required))}")
        rows = []
        for line_number, row in enumerate(reader, start=2):
            try:
                price = int(str(row["평균판매가격"]).replace(",", ""))
            except ValueError as exc:
                raise ValueError(f"{line_number}행 평균판매가격이 숫자가 아닙니다.") from exc
            rows.append({
                "product_name": row["상품명"].strip(),
                "inspected_at": row["조사일"].strip(),
                "average_price": price,
                "source": "chamgage_product_statistics",
            })
    return rows


SNAPSHOT = Path(__file__).resolve().parents[1] / "data" / "chamgage_2020_2024.csv"


def read_snapshot(path: Path = SNAPSHOT) -> list[dict[str, object]]:
    """Expand the KCA survey matrix. Blank cells mean no observation."""
    rows = []
    products = set()
    with path.open(encoding="utf-8", newline="") as handle:
        reader = csv.reader(handle)
        name, *dates = next(reader)
        if name != "product_name" or sorted(set(dates)) != dates or len(dates) != 174:
            raise ValueError("Invalid survey columns")
        if any(not 2020 <= date.fromisoformat(day).year <= 2024 for day in dates):
            raise ValueError("Unexpected survey date")
        for product, *values in reader:
            if not product.strip() or product in products or len(values) != len(dates):
                raise ValueError("Invalid or duplicate product")
            products.add(product)
            for day, value in zip(dates, values):
                if not value:
                    continue
                if int(value) <= 0:
                    raise ValueError("Invalid price")
                rows.append({"product_name": product, "inspected_at": day,
                             "average_price": int(value), "source": "chamgage_product_statistics"})
    if len(rows) != 42066 or len(products) != 495:
        raise ValueError("Incomplete survey snapshot")
    return rows


def upsert(rows: list[dict[str, object]], batch_size: int) -> None:
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SECRET_KEY"]
    endpoint = (
        f"{url}/rest/v1/product_price_history?"
        + urllib.parse.urlencode({"on_conflict": "product_name,inspected_at,source"})
    )
    headers = {
        "apikey": key,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    for offset in range(0, len(rows), batch_size):
        batch = rows[offset:offset + batch_size]
        request = urllib.request.Request(
            endpoint,
            data=json.dumps(batch, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        for attempt in range(3):
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    if response.status not in (200, 201, 204):
                        raise RuntimeError(f"Supabase HTTP {response.status}")
                break
            except OSError as exc:
                code = getattr(exc, "code", None)
                if attempt == 2 or code not in (None, 429, 500, 502, 503, 504):
                    raise RuntimeError(f"History upload failed at row {offset + 1}: "
                                       f"{code or type(exc).__name__}") from None
                time.sleep(2 ** attempt)
        print(f"Saved {min(offset + batch_size, len(rows))}/{len(rows)}", flush=True)


def main() -> None:
    load_local_env()
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("csv_path", type=Path, nargs="?")
    source.add_argument("--snapshot", action="store_true")
    parser.add_argument("--batch-size", type=int, default=500)
    args = parser.parse_args()
    if args.batch_size <= 0:
        parser.error("--batch-size must be positive")
    rows = read_snapshot() if args.snapshot else read_rows(args.csv_path)
    print(f"Validated {len(rows)} rows")
    upsert(rows, args.batch_size)


if __name__ == "__main__":
    main()
