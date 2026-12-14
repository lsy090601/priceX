import { requireSupabase } from "@/lib/supabase/client";
import { koreanDate } from "@/features/forecast/produce-forecast";
import { loadSeoul, seoulDetail } from "@/features/product/seoul";
import { listCart, type CartItem } from "./cart-service";
import { loadPlanSources, pickItemsToAnalyze } from "./plan";
import type { BasketSource } from "./strategies";

// Forecast failures should never hide a surveyed price.
export async function loadBasket(selection?: CartItem[]): Promise<BasketSource[]> {
  const items = selection ?? pickItemsToAnalyze(await listCart());
  const [sources, round] = await Promise.all([loadPlanSources(items), loadSeoul()]);
  const today = koreanDate();
  return Promise.all(sources.map(async ({ item, detail }) => {
    const regional = seoulDetail(round, item.kind, item.productName, today);
    const local = !detail || detail.unitLabel === regional?.unitLabel ? regional : null;
    if (detail && !detail.region && item.kind === "packaged") {
      try {
        const { data } = await requireSupabase().rpc("get_latest_price_forecast", { target_product: item.productName });
        const f = data?.[0];
        if (f && f.predicted_for.slice(0, 7) >= today.slice(0, 7) && f.predicted_for > detail.inspectedAt &&
            f.predicted_price > 0 && ["up", "stable", "down"].includes(f.direction)) {
          detail.outlook = {
            predictedFor: f.predicted_for, predictedPrice: Number(f.predicted_price),
            confidence: f.confidence, direction: f.direction,
          };
        }
      } catch { /* Survey-only recommendation */ }
    }
    return { item, detail, local };
  }));
}
