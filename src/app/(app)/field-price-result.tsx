import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProductThumb } from "@/components/product-thumb";
import { ScreenHeader } from "@/components/screen-header";
import { Colors, FontFamily, MobilePage, Spacing } from "@/constants/theme";
import {
  analyzeFieldPrice,
  fieldPriceProblem,
  type FieldPriceAnalysis,
} from "@/features/field-price/field-price-service";
import { unitPriceSummary } from "@/features/field-price/units";

const won = (value: number) => Math.round(value).toLocaleString("ko-KR") + "원";

function PriceRow({ label, value }: { label: string; value: number }) {
  return <View style={s.row}>
    <Text style={s.label}>{label}</Text>
    <Text style={s.price}>{won(value)}</Text>
  </View>;
}

function Comparison({ analysis }: { analysis: FieldPriceAnalysis }) {
  const { reference, comparison, amountLabel, price } = analysis;
  if (!comparison || !reference) {
    return <View style={s.card}>
      <Text style={s.heading}>{reference ? "상품 규격을 확인해 주세요" : "비교할 평균가가 없어요"}</Text>
      <PriceRow label="내가 본 가격" value={price} />
      <Text style={s.detail}>
        {reference
          ? `${reference.name}${reference.unitLabel ? " " + reference.unitLabel : ""}의 조사 평균은 ${won(reference.price)}이에요. 단위나 용량이 같은지 확인할 수 없어 가격 차이는 표시하지 않았어요.`
          : "같은 상품의 조사 가격을 찾지 못했어요. 상품명과 규격을 확인해 주세요."}
      </Text>
    </View>;
  }
  const { diffPct, perLabel, inputPer, referencePer, referenceTotal } = comparison;
  const converted = reference.unitLabel !== amountLabel;
  return <View style={s.card}>
    <Text style={[s.heading, diffPct > 0 && s.higher, diffPct < 0 && s.lower]}>
      {diffPct === 0 ? "평균 가격과 같아요" : `평균보다 ${Math.abs(diffPct)}% ${diffPct > 0 ? "비싸요" : "저렴해요"}`}
    </Text>
    <PriceRow label="내가 본 가격" value={price} />
    <PriceRow label={converted ? "평균 가격 (입력량 기준)" : "평균 가격"} value={referenceTotal} />
    <View style={s.divider} />
    <Text style={s.detail}>{reference.name} {unitPriceSummary(perLabel, inputPer, referencePer)}</Text>
  </View>;
}

/** Figma 375:1053. 저장 후에는 비교 자료만 다시 조회한다. */
export default function FieldPriceResultScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ name?: string; price?: string; amount?: string; unit?: string }>();
  const name = typeof params.name === "string" ? params.name.trim() : "";
  const price = Number(params.price);
  const amount = Number(params.amount);
  const unit = typeof params.unit === "string" ? params.unit : "";
  const problem = fieldPriceProblem({ productName: name, price, amount, unit });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([name, price, amount, unit, attempt]);
  const [result, setResult] = useState<{ key: string; analysis: FieldPriceAnalysis | null } | null>(null);

  useEffect(() => {
    if (problem) return;
    let cancelled = false;
    analyzeFieldPrice({ productName: name, price, amount, unit })
      .then(analysis => !cancelled && setResult({ key, analysis }))
      .catch(() => !cancelled && setResult({ key, analysis: null }));
    return () => { cancelled = true; };
  }, [name, price, amount, unit, key, problem]);

  const analysis = result?.key === key ? result.analysis : null;
  const reference = analysis?.reference;
  return (
    <View style={[MobilePage, { paddingTop: insets.top }]}>
      <ScreenHeader title="분석 결과" />
      <ScrollView style={s.scroll} contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {problem ? <Text style={s.detail} accessibilityRole="alert">가격 정보를 확인할 수 없어요. 다시 입력해 주세요.</Text> : <>
          <View style={s.photo}>
            <ProductThumb name={reference?.unitLabel ? reference.name : name}
              kind={reference && !reference.unitLabel ? "packaged" : "produce"} size={96} />
          </View>
          <Text style={s.title}>입력하신 가격을 저장했어요!</Text>
          <Text style={s.product}>{name}  ·  {amount}{unit}</Text>
          {result?.key !== key ? <ActivityIndicator color={Colors.primary} accessibilityLabel="평균 가격 조회 중" />
            : analysis ? <Comparison analysis={analysis} />
            : <View style={s.card}>
              <PriceRow label="내가 본 가격" value={price} />
              <Text style={s.detail} accessibilityRole="alert">평균 가격을 불러오지 못했어요.</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAttempt(n => n + 1)}>
                <Text style={s.secondaryText}>다시 비교하기</Text>
              </Pressable>
            </View>}
          {reference && <View style={s.source}>
            <Text style={s.sourceText}>
              비교 기준　{[reference.unitLabel ? "전국 평균" : reference.name, reference.specification,
                reference.unitLabel && reference.unitLabel !== analysis?.amountLabel && reference.unitLabel + " 기준",
              ].filter(Boolean).join("  ·  ")}
            </Text>
            <Text style={s.sourceText}>·  {reference.inspectedAt} 조사</Text>
          </View>}
        </>}
      </ScrollView>
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom + 10, 20) }]}>
        <Pressable style={[s.button, s.secondary]} accessibilityRole="button" onPress={() => router.replace("/field-price-manual")}>
          <Text style={s.secondaryText}>하나 더 입력</Text>
        </Pressable>
        <Pressable style={s.button} accessibilityRole="button" onPress={() => router.dismissTo("/")}>
          <Text style={s.buttonText}>확인</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1 },
  body: { alignItems: "center", paddingTop: 34, paddingHorizontal: Spacing.lg, paddingBottom: 20, gap: 9 },
  photo: { width: 96, height: 96, alignItems: "center", justifyContent: "center" },
  title: { color: Colors.resultTitle, fontFamily: FontFamily.semiBold, fontSize: 21, lineHeight: 31, letterSpacing: -0.315, textAlign: "center" },
  product: { color: Colors.resultBody, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 22, textAlign: "center" },
  card: { width: "100%", marginTop: 18, padding: Spacing.lg, gap: 13, borderRadius: 18, backgroundColor: Colors.resultCard },
  heading: { color: Colors.resultTitle, fontFamily: FontFamily.semiBold, fontSize: 22, lineHeight: 33, letterSpacing: -0.33 },
  higher: { color: Colors.error },
  lower: { color: Colors.primary },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", columnGap: 8 },
  label: { color: Colors.resultBody, fontFamily: FontFamily.medium, fontSize: 15, lineHeight: 22 },
  price: { color: Colors.resultTitle, fontFamily: FontFamily.semiBold, fontSize: 15, lineHeight: 22 },
  divider: { height: 1, backgroundColor: Colors.resultDivider },
  detail: { fontFamily: FontFamily.regular, color: Colors.resultBody, fontSize: 14, lineHeight: 21, letterSpacing: -0.21 },
  source: { marginTop: 13, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 8 },
  sourceText: { fontFamily: FontFamily.regular, color: Colors.resultBody, fontSize: 13, lineHeight: 19, textAlign: "center", maxWidth: "100%" },
  footer: { flexDirection: "row", gap: 12, paddingHorizontal: Spacing.lg, paddingTop: 12 },
  button: { flex: 1, minHeight: 54, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: Colors.primary },
  secondary: { borderRadius: 13, backgroundColor: Colors.successBackground },
  secondaryText: { fontFamily: FontFamily.semiBold, fontSize: 15, color: Colors.primary },
  buttonText: { fontFamily: FontFamily.semiBold, fontSize: 16, color: Colors.white },
});
