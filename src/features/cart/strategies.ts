import type { PriceTagReading } from "@/features/field-price/price-tag-service";
import { distance } from "@/features/product/locations";
import { displayStoreName } from "@/features/product/store-type";
import type { ProductDetail, StoreOffer } from "@/features/product/product-service";
import { koreanDate, produceSurveyAge } from "@/features/forecast/produce-forecast";
import { sumPlan, type Plan, type PlanLine, type PlanSource, type PlanStoreType } from "./plan";

export type BasketSource = PlanSource & { local: ProductDetail | null };
export type Preferences = {
  budget: number | null;
  priority: "balanced" | "price" | "simple";
  horizon: "today" | "week" | "flexible";
  limit: 0 | 1 | 2;
  type: PlanStoreType;
  district: string; // "" = national survey, "서울" = city, otherwise a selected district
  store: string;
  threshold: number;
  anchor: string;
  radius: number;
};
export const defaults: Preferences = {
  budget: null, priority: "balanced", horizon: "week", limit: 0,
  type: "any", district: "", store: "", threshold: 2000, anchor: "", radius: 3000,
};
export type FieldPrices = Record<string, number>;
export type Strategy = Plan & { visits: number; stores: string[] };
export const won = (n: number) => n.toLocaleString("ko-KR") + "원";
export const localKey = (line: PlanLine) => [line.key, line.productName, line.unitLabel, line.region, line.region ? line.description : ""].join("|");

export function matchesPriceTag(line: PlanLine, tag: PriceTagReading) {
  if (!tag.name || !tag.amount || !tag.unit) return false;
  const compact = (text: string) => text.toLowerCase().replace(/\s/g, "");
  const product = compact(line.productName);
  const name = compact(tag.name);
  const pack = compact(String(tag.amount) + tag.unit);
  if (name !== product && name !== product.replace(/\([^()]*\)$/, "")) return false;
  if (line.unitLabel) return compact(line.unitLabel) === pack;
  // A single numeric substring must never match a larger pack (5g vs 15g) or a multi-pack.
  const declared = product.match(/\((\d+(?:\.\d+)?(?:kg|g|ml|l|개))입?\)$/)?.[1];
  return declared === pack;
}

export function recentSurvey(detail: ProductDetail, today = koreanDate()) {
  const age = produceSurveyAge(detail.inspectedAt, today);
  return age !== null && age <= (detail.region ? 20 : detail.kind === "produce" ? 30 : 62);
}

type OfferRow = { line: PlanLine; offers: StoreOffer[] };
function candidate({ item, detail, local }: BasketSource, pref: Preferences, fields: FieldPrices, today: string): OfferRow {
  const source = pref.district ? local : detail;
  const base = source ?? detail;
  const current = source && source.price > 0 && recentSurvey(source, today);
  const line: PlanLine = {
    key: String(item.id), productName: item.productName, kind: item.kind, quantity: item.quantity,
    unitLabel: base?.unitLabel ?? null, storeName: null, inspectedAt: source?.inspectedAt ?? null,
    unitPrice: null, averagePrice: source?.price ?? null, status: "no-price",
    region: source?.region, description: source?.description, outlook: source?.outlook,
  };
  const field = fields[localKey(line)];
  if ((base || item.kind === "packaged") && Number.isInteger(field) && field > 0 && field <= 10_000_000) {
    return { line: { ...line, unitPrice: field, averagePrice: current ? source.price : null,
      status: "field", inspectedAt: today, outlook: null }, offers: [] };
  }
  if (!source || !(source.price > 0)) return { line, offers: [] };
  if (!current) {
    return { line: { ...line, averagePrice: null, outlook: null }, offers: [] };
  }
  if (item.kind === "produce" && !source.region) {
    return { line: { ...line, status: "average", unitPrice: source.price }, offers: [] };
  }
  const keywords = pref.store.trim().toLowerCase().split(/[,，]/).map(k => k.replace(/\s/g, "")).filter(Boolean);
  const offers = source.offers.filter(o =>
    o.price > 0 && (!pref.district || pref.district === "서울" || o.district === pref.district) &&
    (!pref.district || !pref.anchor || (distance(pref.anchor, o.storeName) ?? Infinity) <= pref.radius) &&
    (pref.type === "any" || o.storeType === pref.type) &&
    (!keywords.length || keywords.some(k => displayStoreName(o.storeName).toLowerCase().replace(/\s/g, "").includes(k)))
  );
  return { line: { ...line, status: offers.length ? "store" : "no-store" }, offers };
}

// Each column represents the same product and quantity in every strategy.
// Identical price vectors are interchangeable when optimizing visits.
function combinations(rows: OfferRow[], limit: Preferences["limit"]) {
  const width = rows.length;
  if (!width) return [[]];
  const matrix = new Map<string, (StoreOffer | undefined)[]>();
  for (const [i, row] of rows.entries()) {
    for (const offer of row.offers) {
      const key = displayStoreName(offer.storeName);
      let vector = matrix.get(key);
      if (!vector) {
        vector = Array.from({ length: width });
        matrix.set(key, vector);
      }
      if ((vector[i]?.price ?? Infinity) > offer.price) vector[i] = offer;
    }
  }
  const unique = new Map<string, (StoreOffer | undefined)[]>();
  for (const vector of matrix.values()) {
    const signature = vector.map(o => o?.price ?? "").join(",");
    if (!unique.has(signature)) unique.set(signature, vector);
  }
  const stores = [...unique.values()];
  const weights = rows.map(row => row.line.quantity);
  const price = stores.map(s => s.map((o, i) => o ? o.price * weights[i] : Infinity));
  const chosen: StoreOffer[][] = [];
  let best = Infinity;
  let single = -1;
  for (let i = 0; i < stores.length; i++) {
    const sum = price[i].reduce((a, b) => a + b, 0);
    if (sum < best) { best = sum; single = i; }
  }
  if (single >= 0) chosen.push(stores[single] as StoreOffer[]);
  if (limit === 1) return chosen;
  const minima = rows.map((_, k) => Math.min(...price.map(v => v[k])));
  const floor = minima.reduce((a, b) => a + b, 0);
  if (best === floor) return chosen;
  let pair: [number, number] | null = null;
  // Exact minimum across all pairs. Stop as soon as the global lower bound is met.
  outer: for (let i = 0; i < stores.length; i++) {
    for (let j = i + 1; j < stores.length; j++) {
      let sum = 0;
      for (let k = 0; k < width && sum < best; k++) sum += Math.min(price[i][k], price[j][k]);
      if (sum < best) { best = sum; pair = [i, j]; }
      if (best === floor) break outer;
    }
  }
  if (pair) {
    const [a, b] = pair;
    chosen.push(rows.map((_, k) => stores[price[a][k] <= price[b][k] ? a : b][k]!));
  }
  if (limit === 2 || best === floor) return chosen;
  // Above two stops, group tied minima greedily without changing the lowest total.
  function cover(onlyCheapest: boolean) {
    const selected = new Set<number>();
    const uncovered = new Set(rows.map((_, i) => i));
    while (uncovered.size) {
      let next = -1, count = 0, cost = Infinity;
      for (const [i, prices] of price.entries()) {
        let hits = 0, sum = 0;
        for (const k of uncovered) {
          if (onlyCheapest ? prices[k] === minima[k] : Number.isFinite(prices[k])) {
            hits++; sum += prices[k];
          }
        }
        if (hits > count || (hits === count && sum < cost)) { next = i; count = hits; cost = sum; }
      }
      selected.add(next);
      for (const k of uncovered) {
        if (onlyCheapest ? price[next][k] === minima[k] : Number.isFinite(price[next][k])) uncovered.delete(k);
      }
    }
    return rows.map((_, k) => {
      const index = [...selected].reduce((a, b) => price[a][k] <= price[b][k] ? a : b);
      return stores[index][k]!;
    });
  }
  if (!chosen.length) chosen.push(cover(false));
  chosen.push(cover(true));
  return chosen;
}

export function recommend(sources: BasketSource[], pref: Preferences, fields: FieldPrices = {}, today = koreanDate()) {
  const rows = sources.map(s => candidate(s, pref, fields, today));
  const compared = rows.filter(r => r.offers.length);
  const missing = rows.filter(r => r.line.status === "no-store" || r.line.status === "no-price").length;
  const checked = rows.length - missing;
  const unassigned = rows.filter(r => ["average", "field"].includes(r.line.status)).length;
  const plans: Strategy[] = [];
  for (const selected of combinations(compared, pref.limit)) {
    let cursor = 0;
    const lines = rows.map(({ line, offers }): PlanLine => {
      if (!offers.length) return line;
      const o = selected[cursor++];
      return { ...line, storeName: displayStoreName(o.storeName), unitPrice: o.price, weekAgo: o.weekAgo,
        inspectedAt: o.inspectedAt ?? line.inspectedAt,
        promotion: o.isOnePlusOne ? "1+1 조건 확인" : o.isDiscounted ? "할인 조건 확인" : undefined };
    });
    const stores = [...new Set(lines.flatMap(l => l.storeName ? [l.storeName] : []))];
    const plan = { ...sumPlan(lines), stores, visits: stores.length };
    if (!plans.some(p => p.total === plan.total && p.visits === plan.visits)) plans.push(plan);
  }
  const options = plans.filter(p => !plans.some(q => q.visits <= p.visits && q.total <= p.total && q !== p))
    .sort((a, b) => a.visits - b.visits);
  const eligible = !missing && pref.budget ? options.filter(o => o.total <= pref.budget!) : [];
  const pool = eligible.length ? eligible : options;
  const over = !missing && pref.budget && !eligible.length;
  const score = (o: Strategy) => over || pref.priority === "price" ? o.total :
    pref.priority === "simple" ? o.visits : o.total + Math.max(0, o.visits - 1) * pref.threshold;
  const best = pool.reduce<Strategy | null>((prev, option) =>
    !prev || score(option) < score(prev) ? option : prev, null);
  return { options, best, missing, checked, unassigned, compared: compared.length };
}

export function budgetFocus(plan: Strategy, budget: number | null) {
  if (!budget || plan.total <= budget || plan.lines.some(l => l.unitPrice === null)) return null;
  const left = plan.total - budget;
  const line = [...plan.lines].sort((a, b) => b.unitPrice! * b.quantity - a.unitPrice! * a.quantity)[0];
  const amount = line.unitPrice! * line.quantity;
  const limit = Math.floor((amount - left) / line.quantity);
  return { line, share: Math.round(amount * 100 / plan.total), limit: limit > 0 ? limit : null };
}

export function timing(line: PlanLine, horizon: Preferences["horizon"]) {
  if (line.unitPrice === null) return "가격 확인 필요";
  if (line.status === "field") return "직접 확인한 가격";
  if (line.promotion) return line.promotion;
  const f = line.outlook;
  if (line.weekAgo && !f) {
    const diff = Math.round((line.unitPrice / line.weekAgo - 1) * 1000) / 10;
    if (diff === 0) return "같은 매장 · 조사 7일 전과 같아요";
    return "조사 7일 전보다 " + Math.abs(diff) + "% " + (diff < 0 ? "낮아요" : "높아요") +
      (diff >= 10 && horizon !== "today" ? " · 다른 매장도 확인" : "");
  }
  if (!f) return line.status === "average" ? "조사 평균 · 매장 가격 확인" : "방문 전 가격 확인";
  if (f.confidence === "low") return "가격 추이 참고 · 신뢰도 낮음";
  if (horizon === "today") return "오늘 필요한 만큼 구매";
  if (f.direction === "stable") return "보합 예상 · 필요할 때 구매";
  if (f.direction === "down" && (horizon === "flexible" || line.kind === "produce")) return "급하지 않다면 가격 재확인";
  if (f.direction === "up") return "상승 예상 · 필요한 양만 미리 확인";
  return "하락 예상 · 구매 일정 우선";
}
