"""Scheduled entry point. Only refresh forecasts after a complete import."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.error
import urllib.request

from chamgage import load_local_env

REQUIRED = ("DATA_GO_KR_SERVICE_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY")


def validate_settings(env):
    missing = [name for name in REQUIRED if not env.get(name, "").strip()]
    if missing:
        raise SystemExit("Missing server settings: " + ", ".join(missing))
    if not env["SUPABASE_URL"].startswith("https://"):
        raise SystemExit("Invalid SUPABASE_URL")


def refresh_forecasts():
    url = os.environ["SUPABASE_URL"].rstrip("/")
    request = urllib.request.Request(
        url + "/rest/v1/rpc/generate_seasonal_price_forecasts",
        data=b"{}", headers={"apikey": os.environ["SUPABASE_SECRET_KEY"],
                            "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            count = json.load(response)
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise SystemExit(f"Forecast refresh failed: {getattr(exc, 'code', type(exc).__name__)}") from None
    if not isinstance(count, int) or count < 1:
        raise SystemExit("No forecasts generated. Check product history and survey dates.")
    print(f"Updated {count} packaged forecasts.")


def run(source):
    validate_settings(os.environ)
    script = "sync_produce_prices.py" if source == "produce" else "sync_prices.py"
    subprocess.run([sys.executable, str(Path(__file__).with_name(script))], check=True)
    if source == "packaged":
        refresh_forecasts()


if __name__ == "__main__":
    load_local_env()
    parser = argparse.ArgumentParser()
    parser.add_argument("source", choices=["produce", "packaged"])
    run(parser.parse_args().source)
