import { Link, router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProductThumb } from "@/components/product-thumb";
import { ScreenHeader } from "@/components/screen-header";
import { Colors } from "@/constants/theme";
import { PlanAdvice } from "@/features/advice/plan-advice";
import { Conditions, summary } from "@/features/cart/conditions";
import { FieldEditor } from "@/features/cart/field-editor";
import { loadBasket } from "@/features/cart/planner-data";
import type { PlanLine } from "@/features/cart/plan";
import { usePlanSession, type PlanRequest } from "@/features/cart/plan-session";
import { budgetFocus, localKey, recommend, timing, won, type BasketSource,
  type FieldPrices, type Preferences, type Strategy } from "@/features/cart/strategies";
import { saveChecklistFromPlan } from "@/features/checklist/checklist-service";
import { distanceLabel } from "@/features/product/locations";
import { seoulSource } from "@/features/product/seoul";
import { koreanDate, produceSurveyAge } from "@/features/forecast/produce-forecast";

export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const { pendingRef, preferences } = usePlanSession();
  const [fallback] = useState(preferences);
  const request = useRef<PlanRequest | null>(null);
  const [initial, setInitial] = useState<PlanRequest | null>(null);
  const [sources, setSources] = useState<BasketSource[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!request.current) {
      request.current = pendingRef.current ?? { preferences: fallback, ai: false };
      pendingRef.current = null;
    }
    const selected = request.current;
    let cancelled = false;
    loadBasket(selected.items).then(value => {
      if (!cancelled) {
        setInitial(selected);
        setSources(value);
      }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [attempt, pendingRef, fallback]);

  return <View style={[s.root, { paddingTop: insets.top }]}>
    <ScreenHeader title="AI 장보기 추천" />
    {sources?.length && initial ? <Analysis sources={sources} initial={initial} /> : failed || sources ? (
      <View style={s.empty}>
        <Text style={s.title}>{failed ? "분석 자료를 불러오지 못했어요" : "장바구니에 상품을 담아주세요"}</Text>
        <Pressable style={s.primary} accessibilityRole="button" onPress={() => {
          if (failed) { setFailed(false); setAttempt(a => a + 1); }
          else router.replace("/search");
        }}><Text style={s.primaryText}>{failed ? "다시 불러오기" : "상품 검색"}</Text></Pressable>
      </View>
    ) : <View style={s.empty}><ActivityIndicator color={Colors.primary} /><Text style={s.body}>매장별 가격과 가격 추이를 비교하고 있어요</Text></View>}
  </View>;
}

function Analysis({ sources, initial }: { sources: BasketSource[]; initial: PlanRequest }) {
  const { setPreferences, reading, setReading } = usePlanSession();
  const [pref, setPref] = useState(initial.preferences);
  const [analysis, setAnalysis] = useState({ ai: initial.ai, revision: 0 });
  const scroll = useRef<ScrollView>(null);
  function showTotal() {
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
  }
  const insets = useSafeAreaInsets();
  const [selection, select] = useState<Strategy | null>(null);
  const [fields, setFields] = useState<FieldPrices>({});
  const [settings, configure] = useState(false);
  const [active, edit] = useState<PlanLine | null>(null);
  const [localOnly, setLocalOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const result = useMemo(() => recommend(sources, pref, fields), [sources, pref, fields]);
  const { options, best, checked, missing, compared, unassigned } = result;
  const plan = selection && options.includes(selection) ? selection : best;
  const localCount = sources.filter(r => r.local).length;
  const hasSeoul = pref.district || sources.some(r => r.detail?.region);
  const focus = plan ? budgetFocus(plan, pref.budget) : null;
  const scanned = reading && plan?.lines.find(l => l.key === reading.key);
  const editing = scanned || active;
  const dismiss = () => { edit(null); setReading(null); };
  const change = (next: Preferences, ai: boolean) => {
    setPreferences(next);
    setPref(next);
    setAnalysis(prev => ({ ai, revision: prev.revision + 1 }));
    showTotal();
    configure(false);
    select(null);
    setLocalOnly(false);
    setError("");
    setConfirm(false);
  };
  const decide = async () => {
    if (!plan || !checked || saving) return;
    if (!confirm) { setConfirm(true); return; }
    setSaving(true);
    try {
      await saveChecklistFromPlan(plan.lines);
      router.push("/plan-done");
    } catch { setError("리스트에 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요."); }
    finally { setSaving(false); setConfirm(false); }
  };

  return <>
    <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Pressable accessibilityRole="button" accessibilityLabel="장보기 조건 변경" style={s.row} onPress={() => configure(true)}>
        <Text style={[s.sub, s.flex]}>{summary(pref)}</Text>
        <Text style={s.link}>조건 변경  ›</Text>
      </Pressable>
      {!!pref.anchor && <Text style={s.sub}>{pref.anchor} 기준 · 직선 {pref.radius / 1000}km 이내</Text>}
      {!!pref.store && <Text style={s.sub}>매장명 필터 · {pref.store}</Text>}
      {plan && checked > 0 ? <>
        <Total plan={plan} budget={pref.budget} missing={missing} unassigned={unassigned} />
        <PlanAdvice key={analysis.revision} plan={best!} options={options} selected={plan}
          pref={pref} ai={analysis.ai && !localOnly} />
        {focus && (focus.line.unitLabel || focus.line.kind === "packaged") && <Pressable accessibilityRole="button" style={s.callout}
          onPress={() => edit(focus.line)}>
          <Text style={[s.link, s.flex]}>{focus.line.productName} 현장 가격 확인하기</Text><Text style={s.link}>→</Text>
        </Pressable>}
      </> : <View style={s.notice}>
        <Text style={s.title}>{checked && !best ? "방문 조건을 만족하는 조합이 없어요" : "이 조건에서 확인한 가격이 없어요"}</Text>
        <Text style={s.body}>{checked && !best ? "모든 비교 품목을 살 수 있도록 방문 매장 수를 늘리거나 매장 조건을 바꿔 주세요." :
          "지역과 매장 필터를 바꾸거나 품목별 현장 가격을 확인해 주세요."}</Text>
        <Pressable style={s.soft} accessibilityRole="button" onPress={() => configure(true)}><Text style={s.link}>조건 다시 선택</Text></Pressable>
      </View>}

      {!pref.district && localCount > 0 && <Pressable style={s.switch} accessibilityRole="button"
        onPress={() => change({ ...pref, anchor: "", type: "any", store: "", district: "서울" }, false)}>
        <View style={s.flex}><Text style={s.link}>서울 매장 가격으로 비교</Text>
          <Text style={s.sub}>전통시장·대형마트 조사 · {localCount}/{sources.length}개 품목 일치</Text></View>
        <Text style={s.link}>→</Text>
      </Pressable>}
      {pref.district !== "" && <Pressable accessibilityRole="button" style={s.row}
        onPress={() => change({ ...pref, anchor: "", district: "", store: "", type: "any" }, false)}>
        <Text style={s.link}>전국 조사로 돌아가기</Text>
        <Text style={s.sub}>지역·매장 필터 해제</Text>
      </Pressable>}
      {!!plan && <>
        {options.length > 1 && <View style={s.section}>
          <Text style={s.title}>구매 방법 비교</Text>
          <View style={s.stack}>
            {options.map(o => {
              const label = o === best ? "맞춤 추천" : o === options[0] ? "방문 최소" : o === options[options.length - 1] ? "최저가" : "나눠 사기";
              return <Pressable key={o.visits} accessibilityRole="radio" accessibilityState={{ selected: o === plan }}
                onPress={() => { select(o); setConfirm(false); showTotal(); }} style={[s.option, o === plan && s.selected]}>
                <View style={[s.dot, o === plan && s.activeDot]} />
                <View style={s.flex}><Text style={s.name}>{label} · {o.visits}곳</Text>
                  <Text style={s.sub} numberOfLines={2}>{o.stores.join(" · ")}</Text></View>
                <Text style={s.cost}>{won(o.total)}</Text>
              </Pressable>;
            })}
          </View>
          <Text style={s.sub}>{pref.priority === "balanced" ? "추가 매장당 " + won(pref.threshold) + " 절약 기준 · " : ""}
            같은 {checked}개 품목 비교 · 이동비 제외</Text>
        </View>}
        <View style={s.section}>
          <Text style={s.title}>구매처별 장보기</Text>
          <Text style={s.sub}>매장 비교 {compared}개 · 구매처 미지정 {unassigned}개 · 가격 미확인 {missing}개</Text>
          {unassigned > 0 && <Text style={s.sub}>조사 평균과 현장 입력가는 합계에 포함하고, 방문 매장 수에서는 제외했어요.</Text>}
          {plan.visits > 0 && <Text style={s.sub}>조사일의 가격이에요. 실제 경로와 재고는 방문 전에 확인하세요.</Text>}
          <Groups plan={plan} pref={pref} edit={edit} />
        </View>
      </>}
      <View style={s.info}>
        <Text style={s.label}>가격을 계산한 기준</Text>
        <Text style={s.sub}>{pref.district ? "서울시 조사 매장의 상품별 평균과 비교했어요. 낱개 가격은 표시한 수량으로 환산해요. 산지·등급과 판매 조건은 매장에서 확인하세요." :
          "전국 가공식품은 한국소비자원 참가격, 신선식품은 aT 조사 평균을 사용해요. 서울 전용 품목에는 서울시 가격을 적용해요."}</Text>
        {!!hasSeoul && <Link href={seoulSource} style={s.link}>서울 열린데이터광장 · 조사 자료 보기 ↗</Link>}
        <Text style={s.sub}>예상가는 합계에 포함하지 않아요. 신선식품은 조사 7일 후, 가공식품은 다음 달 기준이며 자료가 부족하면 예측을 생략해요.</Text>
      </View>
    </ScrollView>
    <View style={[s.footer, { paddingBottom: Math.max(13, insets.bottom) }]}>
      {!!error && <Text style={s.warn}>{error}</Text>}
      {confirm && <Text style={s.body}>기존 체크리스트를 {checked}개 품목으로 교체할까요?{missing ? " 가격이 없는 " + missing + "개는 빠져요." : ""}</Text>}
      <View style={s.row}>
        <Pressable accessibilityRole="button" disabled={saving} style={s.soft}
          onPress={() => confirm ? setConfirm(false) : configure(true)}>
          <Text style={s.link}>{confirm ? "취소" : "조건 변경"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={saving || !plan || !checked}
          style={[s.primary, s.flex, (saving || !plan || !checked) && s.disabled]} onPress={decide}>
          <Text style={s.primaryText}>{saving ? "저장 중…" : confirm ? "교체하고 저장" : "리스트에 저장"}</Text>
        </Pressable>
      </View>
    </View>
    {settings && <Conditions initial={pref} analyze={sources.length <= 25} onClose={() => configure(false)} onApply={change} />}
    {!!editing && <FieldEditor key={editing.key} line={editing} tag={scanned ? reading?.tag : undefined}
      onClose={dismiss} onCamera={dismiss} onApply={value => {
        const next = { ...fields };
        const key = localKey(editing);
        if (value === null) delete next[key];
        else next[key] = value;
        setLocalOnly(true);
        setFields(next);
        showTotal();
        select(null);
        setConfirm(false);
        dismiss();
      }} />}
  </>;
}

function Total({ plan, budget, missing, unassigned }: { plan: Strategy; budget: number | null; missing: number; unassigned: number }) {
  const delta = plan.baseline - plan.total;
  const comparable = plan.lines.every(l => l.unitPrice === null || l.averagePrice !== null);
  const over = budget !== null && plan.total > budget;
  return <View style={s.hero}>
    <View style={s.row}>
      <Text style={[s.heroSmall, s.flex]}>{missing ? "가격 확인 품목 소계" : "예상 지출 금액"}</Text>
      <Text style={s.pill}>{plan.visits ? "구매처 " + plan.visits + "곳" + (unassigned ? " · 미지정 " + unassigned + "품목" : "") : "구매처 미지정"}</Text>
    </View>
    <Text accessibilityLiveRegion="polite" style={s.amount}>{won(plan.total)}</Text>
    {comparable ? <View style={s.wrap}>
      <Text style={s.heroSmall}>평균가 합계 {won(plan.baseline)}</Text>
      <Text style={s.delta}>{delta === 0 ? "평균과 같아요" : won(Math.abs(delta)) +
        (delta > 0 ? " 낮음" : " 높음") + " (" + (100 * Math.abs(delta) / plan.baseline).toFixed(1) + "%)"}</Text>
    </View> : <Text style={s.heroSmall}>조사 평균이 없는 현장가는 합계에만 반영해요.</Text>}
    {!!budget && <>
      <View style={s.track}><View style={[s.fill, over && s.over, { width: (Math.min(plan.total / budget, 1) * 100) + "%" as `${number}%` }]} /></View>
      <View style={s.wrap}>
        <Text style={s.heroSmall}>예산 {won(budget)}</Text>
        <Text style={s.delta}>{missing ? "미확인 품목 제외" : over ? won(plan.total - budget) + " 초과" : won(budget - plan.total) + " 남아요"}</Text>
      </View>
    </>}
  </View>;
}

function Groups({ plan, pref, edit }: { plan: Strategy; pref: Preferences; edit: (line: PlanLine) => void }) {
  const groups = new Map<string | null, PlanLine[]>();
  for (const line of plan.lines) {
    const key = line.unitPrice === null ? "" : line.storeName;
    const list = groups.get(key) ?? [];
    list.push(line);
    groups.set(key, list);
  }
  return <>{[...groups].sort(([a],[b]) => Number(!a) - Number(!b)).map(([store, items]) => {
    const subtotal = items.reduce((sum, l) => sum + (l.unitPrice ?? 0) * l.quantity, 0);
    return <View key={store ?? "unknown"} style={s.group}>
      <View style={s.groupTop}>
        <View style={s.row}>
          <Text style={[s.name, s.flex]}>{store === null ? "구매처 미지정" : store || "가격 미확인"}</Text>
          {subtotal > 0 && <Text style={s.cost}>{won(subtotal)}</Text>}
        </View>
        {!!store && !!pref.anchor && <Text style={s.sub}>{distanceLabel(pref.anchor, store)}</Text>}
        {!!store && <Pressable accessibilityRole="button" onPress={() => router.push({
          pathname: "/store-guide", params: { store, items: items.map(l => l.productName).join(", ") },
        })}><Text style={s.link}>지도에서 매장 찾기  ↗</Text></Pressable>}
      </View>
      {items.map(line => {
        const age = line.inspectedAt ? produceSurveyAge(line.inspectedAt, koreanDate()) : null;
        const f = line.outlook;
        return <View key={line.key} style={s.item}>
          <ProductThumb name={line.productName} kind={line.kind} size={56} radius={10} />
          <View style={[s.flex, s.details]}>
            <Text style={s.name}>{line.productName}{line.unitLabel ? " · " + line.unitLabel : ""}{line.quantity > 1 ? " × " + line.quantity : ""}</Text>
            {line.unitPrice !== null && <Text style={s.cost}>{won(line.unitPrice * line.quantity)}</Text>}
            <Text style={s.tag}>{timing(line, pref.horizon)}</Text>
            {line.status === "no-store" && <Text style={s.warn}>선택한 매장에 조사 가격이 없어요.</Text>}
            {line.status === "no-price" && <Text style={s.warn}>이 조건에서 쓸 수 있는 최근 가격이 없어요.</Text>}
            {line.status !== "field" && line.inspectedAt && <Text style={s.sub}>{line.region ? "서울시 · " : ""}{line.inspectedAt} 조사{age !== null && age >= (line.kind === "produce" ? 7 : 31) ? " · 가격 재확인" : ""}</Text>}
            {!!line.description && <Text style={s.sub}>{line.description}</Text>}
            {f && line.unitPrice !== null && <Text style={s.sub}>{f.predictedFor} 평균 예상가 {won(f.predictedPrice)} · 신뢰도 {f.confidence === "low" ? "낮음" : f.confidence === "medium" ? "보통" : "높음"}</Text>}
            <View style={s.wrap}>
              {(line.unitLabel || line.kind === "packaged") && <Pressable accessibilityRole="button"
                accessibilityLabel={line.productName + " 현장 가격"} hitSlop={6} onPress={() => edit(line)}>
                <Text style={s.link}>{line.status === "field" ? "현장가 변경" : "현장가 입력"}</Text>
              </Pressable>}
              {!line.region && line.status !== "no-price" && line.status !== "field" && <Pressable accessibilityRole="button" hitSlop={6}
                onPress={() => router.push({ pathname: "/trend", params: { name: line.productName, kind: line.kind } })}>
                <Text style={s.link}>가격 추이  ›</Text>
              </Pressable>}
            </View>
          </View>
        </View>;
      })}
    </View>;
  })}</>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "white" },
  scroll: { flex: 1 },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: 22, gap: 20 },
  content: { alignSelf: "center", width: "100%", maxWidth: 690, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28, gap: 14 },
  flex: { flex: 1 },
  stack: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 11 },
  wrap: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 18, rowGap: 6, marginTop: 4 },
  title: { color: "#14281e", fontSize: 19, fontWeight: "700", lineHeight: 26 },
  body: { color: "#34443d", fontSize: 14, lineHeight: 21 },
  name: { fontSize: 15, lineHeight: 21, color: "#18241e", fontWeight: "600" },
  label: { fontSize: 14, lineHeight: 19, fontWeight: "600", color: "#294334" },
  sub: { color: "#596860", fontSize: 13, lineHeight: 19 },
  tag: { color: "#146441", fontSize: 13, lineHeight: 19, fontWeight: "600" },
  warn: { color: "#994707", fontSize: 13, lineHeight: 19 },
  link: { color: Colors.primary, fontWeight: "600", fontSize: 14, lineHeight: 21 },
  hero: { backgroundColor: "#075638", borderRadius: 20, padding: 21, gap: 7 },
  heroSmall: { color: "#e0f2e8", fontSize: 14, lineHeight: 21 },
  pill: { backgroundColor: "#ffffff20", color: "#fff", borderRadius: 18, paddingHorizontal: 11, paddingVertical: 5, fontSize: 12, fontWeight: "600" },
  amount: { color: "white", fontSize: 34, lineHeight: 44, fontWeight: "700", fontVariant: ["tabular-nums"], letterSpacing: -0.8 },
  delta: { color: "#d3ffa3", fontSize: 14, fontWeight: "700" },
  track: { backgroundColor: "#ffffff30", height: 7, borderRadius: 5, marginTop: 9, overflow: "hidden" },
  fill: { height: 7, borderRadius: 5, backgroundColor: "#c4f787" },
  over: { backgroundColor: "#ffce8a" },
  section: { gap: 10, marginTop: 12 },
  group: { borderWidth: 1, borderColor: "#dce6df", borderRadius: 16, overflow: "hidden" },
  groupTop: { paddingHorizontal: 17, paddingVertical: 14, gap: 5, backgroundColor: "#f4f7f5" },
  item: { flexDirection: "row", gap: 13, padding: 16, borderTopWidth: 1, borderTopColor: "#edf0ee" },
  details: { gap: 5 },
  cost: { fontSize: 17, lineHeight: 23, color: "#17251d", fontWeight: "700" },
  notice: { backgroundColor: "#fff6e8", padding: 18, borderRadius: 16, gap: 10 },
  info: { backgroundColor: "#f5f7f6", padding: 17, borderRadius: 16, gap: 6 },
  callout: { backgroundColor: "#f0f9e8", borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: "row", alignItems: "center" },
  switch: { borderColor: "#b6dbc3", borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: "row", alignItems: "center" },
  option: { flexDirection: "row", gap: 10, alignItems: "center", padding: 15, borderWidth: 1.5, borderColor: "#e5eae6", borderRadius: 15 },
  selected: { backgroundColor: "#f3fbf5", borderColor: Colors.primary },
  dot: { height: 17, width: 17, borderRadius: 10, borderWidth: 1, borderColor: "#adb8b1", backgroundColor: "white" },
  activeDot: { borderWidth: 5, borderColor: Colors.primary },
  footer: { alignSelf: "center", width: "100%", maxWidth: 690, gap: 10, borderTopWidth: 1, borderTopColor: "#e6ece7", paddingHorizontal: 18, paddingTop: 12 },
  primary: { borderRadius: 13, paddingHorizontal: 15, minHeight: 54, alignItems: "center", justifyContent: "center", backgroundColor: Colors.primary },
  soft: { borderRadius: 13, paddingHorizontal: 19, minHeight: 54, alignItems: "center", justifyContent: "center", backgroundColor: Colors.successBackground },
  primaryText: { color: "white", fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.4 },
});
