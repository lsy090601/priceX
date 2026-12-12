"""Check both Supabase credentials without modifying prices or exposing keys."""
import json
import os
import subprocess
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from chamgage import load_local_env
from pricex.chamgage_client import discover_endpoint
from sync_produce_prices import KST, report_survey
from datetime import datetime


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


def verify_app_prices(url, server, public):
    """Select real sample names server-side, then validate only through public RPCs."""
    def rpc(name, **params):
        return request(url, "rpc/" + name, public, params)

    def sample(table, column, query):
        rows = request(url, f"{table}?select={column}&{query}&limit=1", server)
        return rows[0][column] if rows else None

    def require(ok, label):
        if not ok:
            raise SystemExit("Price consistency check failed: " + label)

    produce = sample("produce_prices", "item_name", "price=gt.0&order=inspected_at.desc")
    if produce:
        matches = rpc("search_produce_prices", search_query=produce, result_limit=50)
        require(any(p["item_name"] == produce and p["price"] > 0 for p in matches), "produce")
        print("Retail produce lookup passed.")

    predicted = sample("price_forecasts", "product_name", "order=predicted_for.desc,product_name.asc")
    product = predicted or sample("price_observations", "product_name", "order=inspected_at.desc")
    if not product:
        print("Skipping store comparison on empty database.")
        return
    matches = rpc("search_price_products", search_query=product, result_limit=50)
    summary = next((p for p in matches if p["product_name"] == product), None)
    require(summary, "product lookup")
    stores = rpc("compare_product_prices", target_product=product)
    require(stores and stores[0]["price"] == summary["min_price"]
            and stores[0]["inspected_at"] == summary["inspected_at"], "store comparison")
    plan = rpc("recommend_purchase_plan", purchase_items=[{"product_name": product, "quantity": 2}])
    require(plan.get("is_complete") and plan.get("multi_store_total") == 2 * summary["min_price"],
            "basket total")
    print(f"Store comparison and basket total passed ({len(stores)} offers).")
    if predicted:
        history = rpc("get_product_price_history", target_product=product, result_limit=6)
        forecast = rpc("get_latest_price_forecast", target_product=product)
        require(history and forecast and forecast[0]["predicted_price"] > 0
                and forecast[0]["observation_count"] >= 3, "history and forecast")
        print("History and forecast lookup passed for", forecast[0]["predicted_for"])
        forecast_results = rpc("search_price_forecasts", search_query=product, result_limit=50)
        latest = next((row for row in forecast_results if row["product_name"] == product), None)
        require(latest, "forecast search")
        if latest.get("method") not in {"seasonal_blend_v2", "seasonal_damped_v2"}:
            print("::warning::The sampled packaged forecast uses an older method. "
                  "Check the forecast migration and refresh forecasts.")
    else:
        print("Skipping prediction lookup: no forecasts yet.")


def evaluate_recent_produce(url, server):
    """Use the app's own formula. Only aggregated results are logged."""
    columns = "item_code,variety_code,grade_code,unit,unit_size,inspected_at,price,price_1w_ago,price_1m_ago"
    rows = []
    # Bound the check to the 10,000 most recent observations.
    while len(rows) < 10000:
        batch = request(url, f"produce_prices?select={columns}&order=inspected_at.desc,id.desc"
                             f"&limit=500&offset={len(rows)}", server)
        if not batch:
            break
        rows.extend(batch)
    dates = sorted({r["inspected_at"] for r in rows})
    print(f"Produce sample: {len(rows)} rows, {len(dates)} survey days")
    if not dates:
        return
    report_survey(dates[-1], datetime.now(KST).date())
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "observations.json"
        path.write_text(json.dumps(rows), encoding="utf-8")
        subprocess.run(["node", "--experimental-strip-types",
                        str(Path(__file__).with_name("evaluate_produce.mjs")), str(path)],
                       env={k: os.environ[k] for k in ("PATH", "SYSTEMROOT", "TEMP", "TMP")
                            if k in os.environ}, check=True)


def check_public_services(url, public):
    """Check availability only. No user account, emails, photos or AI requests."""
    for path in ["auth/v1/settings", "functions/v1/purchase-advice", "functions/v1/read-price-tag"]:
        auth = path.startswith("auth/")
        req = urllib.request.Request(url + "/" + path, headers={"apikey": public},
                                     method="GET" if auth else "OPTIONS")
        try:
            with urllib.request.urlopen(req, timeout=20) as response:
                status = response.status
                if auth:
                    print("Email provider enabled:", json.load(response).get("external", {}).get("email"))
        except urllib.error.HTTPError as exc:
            status = exc.code
        except (OSError, ValueError):
            status = "unavailable"
        print(f"{path}: {status}")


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
    verify_app_prices(url, server, public)
    print("Supabase collector and app checks passed.")
    evaluate_recent_produce(url, server)
    check_public_services(url, public)
    if not os.environ.get("CHAMGAGE_API_URL"):
        print("Latest catalog endpoint:", discover_endpoint(25))


if __name__ == "__main__":
    main()
