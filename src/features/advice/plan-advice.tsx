import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/theme";
import type { Preferences, Strategy } from "@/features/cart/strategies";
import { analyzeBasket, describeBasket, type Reasoning } from "./basket-analysis";

export function PlanAdvice({ plan, options, pref, ai, selected }: {
  plan: Strategy; options: Strategy[]; pref: Preferences; ai: boolean; selected: Strategy;
}) {
  const advice = useMemo(() => describeBasket(plan, options, pref), [plan, options, pref]);
  const [answer, setAnswer] = useState<{ for: typeof advice; result: Reasoning | null } | null>(null);
  const large = plan.lines.length > 25;
  const comparable = !plan.lines.some(l => l.averagePrice === null);
  const enabled = ai && !large && !advice.facts.missing && comparable;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let disposed = false;
    const timeout = setTimeout(() => controller.abort(), 20_000);
    void analyzeBasket(advice.facts, controller.signal).then(result => {
      clearTimeout(timeout);
      if (!disposed) setAnswer({ for: advice, result });
    });
    return () => {
      disposed = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [advice, enabled]);

  const active = selected === plan;
  const done = answer?.for === advice;
  const result = active && done && enabled ? answer.result : null;
  const facts = active ? advice : describeBasket(selected, options, pref);
  const label = !active ? "선택한 조합" : !ai ? "가격 분석" : large ? "가격 분석 · AI는 최대 25품목" :
    advice.facts.missing ? "가격 분석 · 일부 품목 미확인" : !comparable ? "가격 분석 · 비교 평균 미확인" : !done ? "AI가 분석하고 있어요…" :
    result ? "AI 장보기 분석" : "가격 분석 · AI 연결 불가";

  return (
    <View style={s.card}>
      <View style={s.top}>
        <Image source={require("../../../assets/images/home/ai-mascot.png")} style={s.icon} contentFit="contain" />
        <View style={s.copy}>
          <Text style={s.label} accessibilityLiveRegion="polite">{label}</Text>
          <Text style={s.head}>{facts.title}</Text>
        </View>
      </View>
      <Text style={s.body}>{facts.fixed}</Text>
      {result && <>
        {result.action !== facts.fixed && <Text style={s.body}>{result.action}</Text>}
        <Text style={s.body}>{result.guidance}</Text>
      </>}
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: "#eaf7ed", borderRadius: 18, gap: 9, padding: 17 },
  top: { flexDirection: "row", gap: 10, alignItems: "center" },
  icon: { width: 44, height: 44 },
  copy: { flex: 1, gap: 3 },
  label: { color: Colors.primary, fontSize: 12, fontWeight: "700" },
  head: { color: "#103e25", fontSize: 17, lineHeight: 24, fontWeight: "700" },
  body: { color: "#264c37", fontSize: 14, lineHeight: 21 },
});
