import type { PurchaseItem } from '@/features/shopping/recommendation-service';
import { requireSupabase } from '@/lib/supabase/client';

import {
  createShoppingAdvice,
  type PriceToAssess,
  type PurchaseAdvice,
} from './purchase-advice';

const AI_ADVICE_TIMEOUT_MS = 20_000;

export type AiPurchaseAdvice = PurchaseAdvice & {
  source: 'gemini' | 'rules';
};

type AiAdviceText = {
  title: string;
  summary: string;
  actions: string[];
};

function isAiAdviceText(value: unknown): value is AiAdviceText {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AiAdviceText>;
  return (
    typeof candidate.title === 'string' &&
    typeof candidate.summary === 'string' &&
    Array.isArray(candidate.actions) &&
    candidate.actions.every((action) => typeof action === 'string')
  );
}

export async function createAiShoppingAdvice({
  purchaseItems,
  prices = [],
}: {
  purchaseItems: PurchaseItem[];
  prices?: PriceToAssess[];
}): Promise<{
  recommendation: Awaited<ReturnType<typeof createShoppingAdvice>>['recommendation'];
  advice: AiPurchaseAdvice;
}> {
  const base = await createShoppingAdvice({ purchaseItems, prices });
  return { recommendation: base.recommendation, advice: await explainAdvice(base.advice) };
}

export async function explainAdvice(facts: PurchaseAdvice): Promise<AiPurchaseAdvice> {
  const fallback: AiPurchaseAdvice = { ...facts, source: 'rules' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_ADVICE_TIMEOUT_MS);
  try {
    const { data, error } = await requireSupabase().functions.invoke('purchase-advice', {
      body: {
        facts: {
          title: facts.title, summary: facts.summary,
          actions: facts.actions, dataAsOf: facts.dataAsOf,
        },
      },
      signal: controller.signal,
    });
    if (error || !isAiAdviceText(data?.advice) || !data.advice.summary.trim()) return fallback;
    const { title, summary, actions } = data.advice;
    return { ...facts, title, summary, actions, source: 'gemini' };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
