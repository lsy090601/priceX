"""Check both Supabase credentials without modifying prices or exposing keys."""
import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from chamgage import load_local_env
from pricex.chamgage_client import discover_endpoint


def request(base, path, key, body=None):
    payload = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + "/rest/v1/" + path, data=payload,
                                 headers={"apikey": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            return json.load(response)
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Database check failed: {path.split('?')[0]} "
                         f"({getattr(exc, 'code', type(exc).__name__)})") from None


def main():
    load_local_env()
    cfg = json.loads((Path(__file__).resolve().parents[1] / "eas.json").read_text(encoding="utf-8"))
    app = cfg["build"]["production"]["env"]
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    server = os.environ.get("SUPABASE_SECRET_KEY", "")
    public = app["EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]
    if not url or url != app["EXPO_PUBLIC_SUPABASE_URL"] or not server:
        raise SystemExit("Check server settings and app project URL")
    for table in ("price_observations", "produce_prices", "product_price_history", "price_forecasts"):
        column = "predicted_for" if table == "price_forecasts" else "inspected_at"
        rows = request(url, f"{table}?select={column}&order={column}.desc&limit=1", server)
        print(f"{table}: {rows[0][column] if rows else 'empty'}")
    for name in ("search_price_products", "search_produce_prices", "search_price_forecasts"):
        rows = request(url, "rpc/" + name, public, {"search_query": "사과", "result_limit": 1})
        if not isinstance(rows, list):
            raise SystemExit(f"Unexpected response from {name}")
        print(f"{name}: OK")
    print("Supabase collector and app checks passed.")
    if not os.environ.get("CHAMGAGE_API_URL"):
        print("Latest catalog endpoint:", discover_endpoint(25))


if __name__ == "__main__":
    main()
