import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Colors, FontFamily } from "@/constants/theme";
import type { Plan } from "@/features/cart/plan";
import { explainAdvice, type AiPurchaseAdvice } from "./ai-advice-service";
import type { PurchaseAdvice } from "./purchase-advice";

function describePlan(plan: Plan): PurchaseAdvice {
  const included = plan.lines.filter(line => line.unitPrice !== null);
  const excluded = plan.lines.length - included.length;
  const stores = new Set(included.map(line => line.storeName).filter(Boolean));
  const dates = included.flatMap(line => line.inspectedAt ? [line.inspectedAt] : []).sort();
  const actions = ["구매 전 매장 가격과 할인 조건을 확인하세요."];
  if (stores.size > 1) actions.push(`${stores.size}곳을 방문할 때 드는 시간과 교통비도 고려하세요.`);
  if (included.some(line => line.status === "average")) actions.push("신선식품은 평균가를 적용했어요.");
  if (excluded) actions.push(`가격이 없는 ${excluded}개 품목은 제외했어요.`);
  const delta = plan.baseline - plan.total;
  const comparison = delta === 0 ? "평균과 같아요." :
    `평균보다 ${Math.abs(delta).toLocaleString("ko-KR")}원 ${delta > 0 ? "낮아요" : "높아요"}.`;
  return {
    title: "장보기 조언",
    summary: `${included.length}개 품목의 합계는 ${plan.total.toLocaleString("ko-KR")}원으로 ${comparison}`,
    actions, assessments: [], dataAsOf: dates[0] ?? null,
  };
}

export function PlanAdvice({ plan }: { plan: Plan }) {
  const [result, setResult] = useState<AiPurchaseAdvice | null>(null);
  const [loading, setLoading] = useState(false);
  const request = async () => {
    if (loading) return;
    setLoading(true);
    try {
      setResult(await explainAdvice(describePlan(plan)));
    } finally {
      setLoading(false);
    }
  };
  return (
    <View style={styles.card}>
      {result && <>
        <Text style={styles.title}>{result.source === "openai" ? "AI 장보기 조언" : "계산 기준 안내 · AI 연결 불가"}</Text>
        <Text style={styles.body}>{result.summary}</Text>
        {result.actions.map((action, i) => (
          <Text key={i} style={styles.body}>{result.source === "openai" && i === 0 ? "AI 팁 · " : "• "}{action}</Text>
        ))}
      </>}
      {result?.source !== "openai" && <>
        <Pressable accessibilityRole="button" onPress={request} disabled={loading}>
          <Text style={styles.title}>{loading ? "조언을 작성하고 있어요…" : result ? "다시 시도하기" : "AI 장보기 조언 받기  →"}</Text>
        </Pressable>
        <Text style={styles.body}>조언을 요청하면 합계, 평균가 비교, 조사일과 구매 조건을 OpenAI에 보내요.</Text>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 18, padding: 16, borderRadius: 14, backgroundColor: "#f0f8f1", gap: 8 },
  title: { fontFamily: FontFamily.medium, fontSize: 16, color: "#146342", paddingVertical: 6 },
  body: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 21, color: Colors.text },
});
