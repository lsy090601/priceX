"""공공데이터포털 ODCloud 기반 한국소비자원 생필품 가격 API 클라이언트."""

from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

CATALOG_URL = "https://infuser.odcloud.kr/oas/docs?namespace=15083256/v1"
BASE_URL = "https://api.odcloud.kr/api"
PRICE_PATH = re.compile(r"/15083256/v1/uddi:[a-fA-F0-9-]+")


class ChamgageError(RuntimeError):
    """참가격 호출 또는 응답 처리 실패."""


def latest_endpoint(paths):
    candidates = []
    for path, methods in paths.items():
        if not PRICE_PATH.fullmatch(path) or "get" not in methods:
            continue
        info = methods["get"]
        for field in ("summary", "operationId", "description"):
            dates = re.findall(r"(?<!\d)(20\d{2})[.년/ _-]?(0[1-9]|1[0-2])(?:[.월/ _-]?([0-3]\d))?(?!\d)",
                               str(info.get(field, "")))
            if dates:
                candidates.append((max(dates), path))
                break
    if not candidates:
        raise ChamgageError("월별 자료를 찾지 못했습니다. CHAMGAGE_API_URL을 지정하세요.")
    return BASE_URL + max(candidates)[1]


def discover_endpoint(timeout):
    try:
        with urllib.request.urlopen(CATALOG_URL, timeout=timeout) as response:
            return latest_endpoint(json.load(response)["paths"])
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise ChamgageError("참가격 목록 조회 실패. CHAMGAGE_API_URL을 확인하세요.") from exc


def _normalize(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "product_name": row.get("상품명"),
        "inspected_at": row.get("조사일"),
        "price": row.get("판매가격"),
        "store_name": row.get("판매업소"),
        "manufacturer": row.get("제조사"),
        "is_discounted": row.get("세일여부") == "Y",
        "is_one_plus_one": row.get("원플러스원") == "Y",
    }


class ChamgageClient:
    """참가격 ODCloud 응답을 앱과 DB용 snake_case 구조로 변환한다."""

    def __init__(self, service_key: str | None = None, api_url: str | None = None,
                 timeout: float = 15, retries: int = 3) -> None:
        self.service_key = service_key or os.getenv("DATA_GO_KR_SERVICE_KEY", "")
        self.api_url = api_url or os.getenv("CHAMGAGE_API_URL", "").strip()
        self.timeout = timeout
        self.retries = retries
        if not self.service_key:
            raise ChamgageError(
                "DATA_GO_KR_SERVICE_KEY가 없습니다. .env.example을 참고해 설정하세요."
            )

    def _request(self, params: dict[str, str | int]) -> dict[str, Any]:
        if not self.api_url:
            self.api_url = discover_endpoint(self.timeout)
        if not self.api_url.startswith(BASE_URL) or not PRICE_PATH.fullmatch(self.api_url[len(BASE_URL):]):
            raise ChamgageError("참가격 API 주소가 올바르지 않습니다.")
        query = urllib.parse.urlencode(
            {**params, "serviceKey": urllib.parse.unquote(self.service_key)}
        )
        url = f"{self.api_url}?{query}"
        last_error: Exception | None = None
        for attempt in range(self.retries):
            try:
                request = urllib.request.Request(url, headers={"Accept": "application/json"})
                with urllib.request.urlopen(request, timeout=self.timeout) as response:
                    payload = json.loads(response.read().decode("utf-8"))
                if "data" not in payload:
                    message = payload.get("msg") or payload.get("message") or str(payload)
                    raise ChamgageError(f"참가격 API 오류: {message}")
                return payload
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
                last_error = exc
                if attempt + 1 < self.retries:
                    time.sleep(2**attempt)
        raise ChamgageError(f"참가격 API 호출 실패: {last_error}") from last_error

    def prices(self, *, product_name: str | None = None,
               inspect_day: str | None = None, store_name: str | None = None,
               page: int = 1, per_page: int = 100) -> dict[str, Any]:
        if page < 1 or not 1 <= per_page <= 1000:
            raise ValueError("page는 1 이상, per_page는 1~1000이어야 합니다.")
        params: dict[str, str | int] = {"page": page, "perPage": per_page}
        if product_name:
            params["cond[상품명::LIKE]"] = product_name.strip()
        if inspect_day:
            params["cond[조사일::EQ]"] = inspect_day.strip()
        if store_name:
            params["cond[판매업소::LIKE]"] = store_name.strip()
        payload = self._request(params)
        return {
            "page": payload.get("page", page),
            "per_page": payload.get("perPage", per_page),
            "current_count": payload.get("currentCount", 0),
            "match_count": payload.get("matchCount", 0),
            "total_count": payload.get("totalCount", 0),
            "prices": [_normalize(row) for row in payload.get("data", [])],
        }

    def search_products(self, query: str, per_page: int = 100) -> dict[str, Any]:
        if not query.strip():
            return {"page": 1, "per_page": per_page, "current_count": 0,
                    "match_count": 0, "total_count": 0, "prices": []}
        return self.prices(product_name=query, per_page=per_page)

