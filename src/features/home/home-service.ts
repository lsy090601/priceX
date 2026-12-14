import { listCart } from "@/features/cart/cart-service";
import {
  computePlan,
  loadPlanSources,
  pickItemsToAnalyze,
} from "@/features/cart/plan";
import { recentSurvey } from "@/features/cart/strategies";
import { requireSupabase } from "@/lib/supabase/client";

export type TodayPrice = {
  inspectedAt: string;
  name: string;
  price: number;
  unitLabel: string;
  /** 1주 전 대비 변동률(%) */
  changePct: number | null;
};

// 사진이 있는 품목을 최종 시안의 채소부터 보여줍니다. (가격 데이터에 없거나 오래된 품목은 건너뜁니다)
const CANDIDATES = [
  "방울토마토",
  "애호박",
  "파프리카",
  "사과",
  "배",
  "감귤",
  "단감",
  "포도",
  "바나나",
  "키위",
  "레몬",
  "망고",
  "파인애플",
  "아보카도",
  "블루베리",
  "감자",
  "브로콜리",
  "상추",
  "깻잎",
];
const MAX_ITEMS = 10;
const STALE_DAYS = 14;

type ProduceRow = {
  item_name: string;
  unit: string;
  unit_size: number;
  inspected_at: string;
  price: number;
  change_pct_1w: number | null;
};

/** 홈의 "Today's PRICE!" 카드에 쓸 실제 가격 */
export async function fetchTodayPrices(): Promise<TodayPrice[]> {
  const supabase = requireSupabase();
  const results = await Promise.all(
    CANDIDATES.map(async (name): Promise<TodayPrice | null> => {
      const { data, error } = await supabase.rpc("search_produce_prices", {
        search_query: name,
        result_limit: 20,
      });
      if (error) return null;
      const row = ((data ?? []) as ProduceRow[]).find((r) => r.item_name === name);
      if (!row || row.price <= 0) return null;
      const ageDays = (Date.now() - new Date(row.inspected_at).getTime()) / 86_400_000;
      if (!Number.isFinite(ageDays) || ageDays > STALE_DAYS) return null;
      return {
        inspectedAt: row.inspected_at,
        name,
        price: row.price,
        unitLabel: `${row.unit_size}${row.unit}`,
        changePct: row.change_pct_1w,
      };
    }),
  );
  return results.filter((r): r is TodayPrice => r !== null).slice(0, MAX_ITEMS);
}

export type CartSummary = {
  excluded: number;
  itemCount: number;
  total: number;
  savings: number;
};

/** 홈의 "AI 장보기 추천" 카드: 장바구니를 가장 싼 판매점 기준으로 계산합니다. */
export async function fetchCartSummary(): Promise<CartSummary> {
  const items = pickItemsToAnalyze(await listCart());
  if (items.length === 0) return { itemCount: 0, excluded: 0, total: 0, savings: 0 };
  const sources = await loadPlanSources(items);
  const plan = computePlan(sources.map(source => {
    const { detail } = source;
    if (!detail) return source;
    if (!recentSurvey(detail)) return { ...source, detail: null };
    return source;
  }), "any");
  const excluded = plan.lines.filter(line => line.unitPrice === null).length;
  return { itemCount: items.length, excluded, total: plan.total, savings: plan.savings };
}
