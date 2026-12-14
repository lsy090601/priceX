import type { PurchaseAdvice } from "@/features/advice/purchase-advice";
import type { TrendData } from "./trend-service";

// 시점과 금액은 앱의 조사 자료로만 정한다. AI는 부가 팁 한 문장만 작성한다.
export function purchaseTiming(data: TrendData): PurchaseAdvice | null {
  const f = data.forecast;
  if (!f || !data.forecastChart || !Number.isFinite(f.predictedPrice) || f.predictedPrice <= 0) return null;
  const date = new Date(f.predictedFor);
  if (!Number.isFinite(date.getTime())) return null;

  const day = `${date.getUTCMonth() + 1}월` +
    (data.kind === "produce" ? ` ${date.getUTCDate()}일` : "");
  const expected = Math.round(f.predictedPrice).toLocaleString("ko-KR") + "원";
  const price = Math.round(data.price).toLocaleString("ko-KR") + "원";
  const low = f.confidence === "low";
  const title = low ? "가격을 다시 확인해 주세요" :
    f.direction === "down" ? day + " 무렵" : f.direction === "up" ? "지금 필요한 만큼" : "필요한 때";
  const summary = data.name + (data.unitLabel ? " (" + data.unitLabel + ")" : "") +
    "의 조사 평균은 " + price + ", " + day + " 예상가는 " + expected + "이에요. " +
    (low ? "예측 신뢰도가 낮아 구매 시점을 단정하기 어려워요." :
      f.direction === "down" ? "급하지 않다면 조금 기다려 보세요." :
      f.direction === "up" ? "가격이 오르기 전에 필요한 만큼만 구매해 보세요." :
      "큰 변동이 예상되지 않아 필요한 때 구매해도 좋아요.");
  const tip = data.kind === "produce"
    ? "같은 무게와 등급의 상품인지 확인하고 매장별 가격을 비교해 보세요."
    : "용량과 묶음 수량이 같은 상품끼리 비교하고 할인 조건도 확인하세요.";
  return { title, summary, actions: [tip], assessments: [], dataAsOf: data.inspectedAt };
}
