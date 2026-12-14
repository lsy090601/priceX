import catalog from "../../../data/seoul_catalog.json";
import bundled from "../../../data/seoul_retail.json";
import { requireSupabase } from "@/lib/supabase/client";
import { koreanDate, produceSurveyAge } from "@/features/forecast/produce-forecast";
import type { ProductDetail, ProductKind, StoreOffer } from "./product-service";

type Round = typeof bundled;
type Spec = (typeof catalog)[keyof typeof catalog];
const entries = Object.entries(catalog);
const match = (kind: ProductKind, name: string) =>
  entries.find(([, spec]) => spec.kind === kind && spec.name === name);
export const isLocalProduct = (kind: ProductKind, name: string) => !!match(kind, name)?.[1].localOnly;
export const seoulSource = "https://data.seoul.go.kr/dataList/OA-1170/S/1/datasetView.do";

let current = bundled;
let refresh: Promise<Round> | undefined;
let checked = 0;

// Use only a complete survey round. The bundled copy also expires.
export async function loadSeoul() {
  if (refresh) return refresh;
  if (Date.now() - checked < 10 * 60_000) return current;
  refresh = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const { data } = await requireSupabase().from("seoul_retail_surveys")
        .select("through,stores,products").order("through", { ascending: false }).limit(1)
        .abortSignal(controller.signal);
      const next = data?.[0];
      if (next && next.through >= current.through && next.through <= koreanDate()
        && Array.isArray(next.stores) && next.products && typeof next.products === "object") {
        current = next as Round;
      }
    } catch { /* Continue with the last verified public survey. */ }
    finally { clearTimeout(timeout); }
    return current;
  })();
  try { return await refresh; } finally {
    checked = Date.now();
    refresh = undefined;
  }
}

function regional(round: Round, id: string, spec: Spec, today: string): ProductDetail | null {
  const rows = (round.products as Record<string, number[][]>)[id];
  const age = produceSurveyAge(round.through, today);
  if (!Array.isArray(rows) || age === null || age > 20) return null;
  const offers: StoreOffer[] = [];
  for (const [index, price, offset, previous] of rows) {
    const [district, name, type] = round.stores[index] ?? [];
    if (!name || !district || (type !== "mart" && type !== "market") ||
      !Number.isInteger(price) || price < 1 || !Number.isInteger(offset) || offset < 0 ||
      offset > 6 || age + offset > 20) continue;
    offers.push({
      district, storeName: district + " " + name, storeType: type,
      weekAgo: previous > 0 ? previous * spec.multiplier : null,
      price: price * spec.multiplier, isOnePlusOne: false, isDiscounted: false,
      inspectedAt: new Date(Date.parse(round.through) - offset * 86_400_000).toISOString().slice(0, 10),
    });
  }
  if (!offers.length) return null;
  offers.sort((a, b) => a.price - b.price || a.storeName.localeCompare(b.storeName));
  const inspectedAt = offers.reduce((last, o) => o.inspectedAt! > last ? o.inspectedAt! : last, "");
  const description = spec.label + (spec.multiplier > 1 ? " × " + spec.multiplier : "");
  return {
    kind: spec.kind as ProductKind, name: spec.name, unitLabel: spec.cartUnit,
    changePct: null, inspectedAt, offers, region: "seoul", description,
    price: Math.round(offers.reduce((sum, o) => sum + o.price, 0) / offers.length),
  };
}

export function seoulDetail(round: Round, kind: ProductKind, name: string, today = koreanDate()) {
  const selected = match(kind, name);
  return selected ? regional(round, selected[0], selected[1], today) : null;
}

export async function searchSeoul(keyword: string) {
  const normalized = keyword.replace(/\s/g, "").replace("달걀", "계란").replace("쇠고기", "소고기");
  const round = await loadSeoul();
  const results: ProductDetail[] = [];
  for (const [id, spec] of entries) {
    if (!spec.localOnly || ![spec.name, spec.label, spec.variety].some(v => v.replace(/\s/g, "").includes(normalized))) continue;
    const detail = regional(round, id, spec, koreanDate());
    if (detail) results.push(detail);
  }
  return results;
}
