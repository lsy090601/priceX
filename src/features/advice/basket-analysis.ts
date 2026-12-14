import { requireSupabase } from "@/lib/supabase/client";
import { budgetFocus, timing, won, type Preferences, type Strategy } from "@/features/cart/strategies";

export function describeBasket(plan: Strategy, options: Strategy[], pref: Preferences) {
  const { budget, horizon, priority } = pref;
  const { lines, total, baseline, visits } = plan;
  const missing = lines.filter(l => l.unitPrice === null);
  const unassigned = lines.filter(l => l.status === "field" || l.status === "average").length;
  const focus = budgetFocus(plan, budget);
  const [simple] = options;
  const cheapest = options[options.length - 1];
  const ranked = lines.filter(l => l.unitPrice !== null)
    .sort((a,b) => b.unitPrice! * b.quantity - a.unitPrice! * a.quantity);
  const lead = ranked[0];
  const actions: string[] = [];
  let title = "현장에서 가격을 확인해 보세요";
  if (missing.length) {
    title = "가격을 더 확인해야 해요";
    actions.push(missing.length + "개 품목이 빠진 소계예요. 조건을 넓히거나 직접 가격을 입력해 보세요.");
  } else if (focus && cheapest.total <= budget!) {
    title = "예산에 맞는 다른 조합이 있어요";
    actions.push(cheapest.visits + "곳 조합은 " + won(cheapest.total) + (cheapest.total === budget ? "으로 예산에 딱 맞아요." : "으로 예산보다 " + won(budget! - cheapest.total) + " 적게 들어요."));
  } else if (focus) {
    title = "예산을 " + won(total - budget!) + " 초과해요";
    const unit = focus.line.unitLabel ?? "1개";
    actions.push(focus.line.productName + " 비용이 전체의 " + focus.share + "%예요. " +
      (focus.limit ? "다른 가격이 같다면 " + unit + "당 " + won(focus.limit) + " 이하여야 예산에 맞아요."
        : "한 품목의 가격만 바꿔서는 예산에 맞추기 어려워요. 수량도 확인해 보세요."));
  } else if (lead) {
    const assigned = lines.length - unassigned;
    title = !visits ? "가장 큰 지출부터 확인해 보세요"
      : unassigned ? assigned + "개 품목의 구매처를 찾았어요"
      : visits === 1 ? "한 곳에서 구매해 보세요" : visits + "곳으로 나눠 구매해 보세요";
    const next = options.find(o => o.visits > visits);
    const previous = options[options.indexOf(plan) - 1];
    if (visits > 0 && simple.total > total) {
      const extra = next ? next.visits + "곳으로 늘려도 " + won(total - next.total) + "만 더 줄어요."
        : previous && previous !== simple ? previous.visits + "곳과의 차이는 " + won(previous.total - total) + "이에요."
        : "추가 이동 비용과 비교해 보세요.";
      actions.push(simple.visits + "곳보다 " + won(simple.total - total) + " 낮아요. " + extra);
    } else if (next) {
      const reason = priority === "balanced" && pref.threshold && total - next.total <= (next.visits - visits) * pref.threshold
        ? "추가 방문 기준은 한 곳당 " + won(pref.threshold) + "이에요." : "이동 시간과 비용을 함께 고려하세요.";
      actions.push(next.visits + "곳으로 나누면 " + won(total - next.total) + " 줄어요. " + reason);
    } else if (lead.unitPrice! * lead.quantity > 0)
      actions.push(lead.productName + "에 " + won(lead.unitPrice! * lead.quantity) + "이 들어요. 이 품목이 전체의 " +
        Math.round(lead.unitPrice! * lead.quantity * 100 / total) + "%예요.");
  }
  if (unassigned) actions.push("매장 수에는 구매처 미지정 " + unassigned + "개 품목이 포함되지 않아요.");
  if (budget && !missing.length && total > budget && cheapest.total <= budget)
    actions.push("최저가 조합으로 바꾸면 예산 안에 들어와요.");
  if (!missing.length && total > 0 && visits > 0 && options.length === 1 && pref.limit === 0)
    actions.push("현재 조건에서는 매장을 더 나눠도 상품 합계가 낮아지지 않아요.");
  if (cheapest.total < total && !missing.length)
    actions.push("최저가 조합은 지금 선택보다 " + won(total - cheapest.total) + " 낮아요.");
  const fixed = actions[0] ?? "예산과 매장 조건을 확인해 보세요.";
  for (const l of ranked) {
    if (l.weekAgo) actions.push(l.productName + " · " + timing(l, horizon) + " (동일 매장·규격 기준)");
    if (l.promotion) actions.push(l.productName + "의 " + l.promotion + "이 필요해요.");
    if (l.outlook) actions.push(l.productName + " · " + timing(l, horizon) + " (" +
      l.outlook.predictedFor + " 기준 예상 " + won(l.outlook.predictedPrice) + ")");
    if (l.status === "average") actions.push(l.productName + " 가격은 조사 평균이에요. 매장에서 같은 규격의 가격을 확인해 보세요.");
    if (l.status === "field") actions.push(l.productName + "에 현장 확인가를 적용했어요. 구매할 수량과 묶음 조건을 확인하세요.");
    if (l.status === "store" && l.averagePrice! > l.unitPrice!)
      actions.push(l.productName + "의 조사 가격은 수량을 반영하면 평균보다 " + won((l.averagePrice! - l.unitPrice!) * l.quantity) + " 낮아요.");
  }
  const facts = {
    budget, priority, horizon, visitLimit: pref.limit, extraStop: pref.threshold,
    total, baseline, visits, missing: missing.length, unassigned,
    options: options.map(o => ({ visits: o.visits, total: o.total })),
    items: ranked.map(l => ({
      name: l.productName.slice(0, 100), quantity: l.quantity, unit: l.unitLabel,
      price: l.unitPrice, average: l.averagePrice, surveyed: l.inspectedAt,
      source: l.status, action: timing(l, horizon),
      forecast: l.outlook ? l.outlook.direction + "/" + l.outlook.confidence + "/" + l.outlook.predictedFor : null,
    })),
    actions: [...new Set(actions)].slice(0, 16),
  };
  return { title, fixed, facts };
}

export type BasketFacts = ReturnType<typeof describeBasket>["facts"];
export type Reasoning = { guidance: string; action: string };

export async function analyzeBasket(facts: BasketFacts, signal: AbortSignal): Promise<Reasoning | null> {
  if (facts.missing || !facts.items.length || facts.items.length > 25 || facts.items.some(l => l.average === null)) return null;
  try {
    const { data, error } = await requireSupabase().functions.invoke("purchase-advice", {
      body: { provider: "openai", basket: facts }, signal,
    });
    const result = data?.strategy;
    if (error || data?.provider !== "openai" || typeof result?.guidance !== "string" ||
        !Number.isInteger(result.index) || !facts.actions[result.index]) return null;
    return { guidance: result.guidance, action: facts.actions[result.index] };
  } catch { return null; }
}
