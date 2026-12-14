import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Colors, FontFamily, FontSize, MobilePage, Radius, Spacing } from "@/constants/theme";
import { searchAnchors } from "@/features/product/locations";
import { STORE_TYPES } from "@/features/product/store-type";
import type { CartItem } from "./cart-service";
import { pickItemsToAnalyze } from "./plan";
import { usePlanSession } from "./plan-session";
import { defaults, won, type Preferences } from "./strategies";

const areaImages = {
  panel: require("../../../assets/images/final/area-panel.svg"),
  arrow: require("../../../assets/images/final/area-dropdown.svg"),
  search: require("../../../assets/images/final/area-search.svg"),
};

export const disclosure = "AI 분석 시 품목명·수량·가격·조사일·예측, 예산과 구매 조건, 조합별 금액을 OpenAI에 보내요. 계정과 매장명은 보내지 않아요.";
const districts = ["서울", ..."강남 강동 강북 강서 관악 광진 구로 금천 노원 도봉 동대문 동작 마포 서대문 서초 성동 성북 송파 양천 영등포 용산 은평 종로 중 중랑".split(" ").map(d => d + "구")];
const priorities = [["balanced", "균형 추천"], ["price", "가격 우선"], ["simple", "방문 최소"]] as const;
const horizons = [["today", "오늘"], ["week", "이번 주"], ["flexible", "여유 있음"]] as const;
const limits = [[0, "제한 없음"], [1, "1곳"], [2, "2곳까지"]] as const;
const distances = [[1000, "1km"], [3000, "3km"], [5000, "5km"], [10000, "10km"]] as const;
const types = [["any", "전체"], ...STORE_TYPES.map(t => [t.key, t.label.replace(" ", "")] as const)] as const;

export function summary(pref: Preferences) {
  return [pref.district || "전국", pref.budget ? won(pref.budget) : "예산 미설정",
    priorities.find(v => v[0] === pref.priority)?.[1],
    pref.limit ? pref.limit + "곳까지" : null].filter(Boolean).join("  ·  ");
}

function Options<T extends string | number>({ label, value, choices, onPick, compact = false }: {
  label: string; value: T; choices: readonly (readonly [T, string])[]; onPick: (t: T) => void; compact?: boolean;
}) {
  return <View style={compact ? s.areaGroup : s.choiceGroup}>
    <Text style={s.label}>{label}</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={compact ? s.distances : s.choices}>
      {choices.map(([key, text]) => (
        <Pressable key={key} accessibilityRole="radio" aria-checked={value === key}
          onPress={() => onPick(key)} style={[s.chip, compact && s.distance, value === key && s.green]}>
          <Text style={[s.chipText, value === key && s.white]}>{text}</Text>
        </Pressable>
      ))}
    </View>
  </View>;
}

function Money({ label, value, onSet, placeholder }: {
  label: string; value: number | null; onSet: (value: number) => void; placeholder: string;
}) {
  return <View style={s.section}>
    <Text style={s.label}>{label}</Text>
    <View style={s.input}>
      <TextInput value={value ? value.toLocaleString("ko-KR") : ""} placeholder={placeholder}
        accessibilityLabel={label} inputMode="numeric" style={s.field} placeholderTextColor={Colors.textSubtle}
        returnKeyType="done" onChangeText={v => onSet(Number(v.replace(/\D/g, "").slice(0, 9)))} />
      <Text style={s.label}>원</Text>
    </View>
  </View>;
}

type DraftProps = { p: Preferences; set: (next: Preferences) => void };
type AreaProps = DraftProps & { query: string | null; setQuery: (text: string | null) => void };

// Figma 399:2021. 검색어와 선택한 매장을 분리해 입력만으로 거리 제한이 걸리지 않게 한다.
function SeoulArea({ p, set, query, setQuery }: AreaProps) {
  const [districtOpen, setDistrictOpen] = useState(false);
  const matches = query === null ? [] : searchAnchors(p.district, query);

  function select(district: string, anchor: string) {
    set({ ...p, district, anchor, store: district === p.district ? p.store : "" });
    setQuery(null);
    setDistrictOpen(false);
    Keyboard.dismiss();
  }

  return <>
    <View style={s.area}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={s.panelTop}>
          <Image source={areaImages.panel} contentFit="fill" style={s.panelImage} />
        </View>
        <View style={s.panelFill} />
      </View>
      <View style={s.areaGroup}>
        <Text style={s.label}>자치구 선택하기</Text>
        <Pressable accessibilityRole="button" aria-expanded={districtOpen}
          accessibilityLabel="자치구 선택하기" style={s.areaField}
          onPress={() => {
            Keyboard.dismiss();
            setDistrictOpen(!districtOpen);
            setQuery(null);
          }}>
          <Text style={[s.areaValue, s.flex]}>{p.district === "서울" ? "서울 전체" : p.district}</Text>
          <Image source={areaImages.arrow} style={[s.arrow, districtOpen && s.up]} contentFit="contain" />
        </Pressable>
        {districtOpen && <View style={s.districts} accessibilityRole="radiogroup" accessibilityLabel="서울 자치구">
          {districts.map(d => <Pressable key={d} accessibilityRole="radio"
            aria-checked={d === p.district} style={[s.district, d === p.district && s.green]}
            onPress={() => select(d, d === p.district ? p.anchor : "")}>
            <Text style={[s.areaValue, d === p.district && s.white]}>{d === "서울" ? "서울 전체" : d}</Text>
          </Pressable>)}
        </View>}
      </View>
      <View style={s.areaGroup}>
        <Text style={s.label}>매장 검색하기</Text>
        <View style={[s.areaField, s.search, query !== null && s.focused]}>
          <Image source={areaImages.search} style={s.searchIcon} contentFit="contain" />
          <TextInput style={[s.field, s.areaValue, s.areaInput]} placeholder="매장명을 입력해주세요"
            accessibilityLabel="기준 매장 검색" placeholderTextColor={Colors.optionText}
            value={query ?? p.anchor} selectTextOnFocus returnKeyType="search"
            onFocus={() => { setDistrictOpen(false); setQuery(query ?? p.anchor); }}
            onChangeText={setQuery}
            onSubmitEditing={() => { if (matches.length === 1) select(p.district, matches[0]); }}
          />
          {query !== null && <Pressable accessibilityRole="button" hitSlop={8}
            onPress={() => select(p.district, p.anchor)}><Text style={s.link}>취소</Text></Pressable>}
        </View>
        {query !== null && <View style={s.results}>
          {matches.slice(0, 8).map(name => <Pressable key={name} accessibilityRole="button"
            style={s.store} onPress={() => select(p.district, name)}>
            <Text style={s.areaValue}>{name}</Text>
          </Pressable>)}
          {!matches.length && <Text style={s.notice}>이름과 위치가 확인된 매장이 없어요.</Text>}
          {matches.length > 8 && <Text style={s.notice}>총 {matches.length}곳 중 8곳이에요. 매장명으로 좁혀 보세요.</Text>}
        </View>}
      </View>
      <Options label="기준 매장에서 직선거리" compact choices={distances} value={p.radius}
        onPick={radius => set({ ...p, radius })} />
      {p.anchor ? <Pressable accessibilityRole="button" style={s.clearStore} onPress={() => select(p.district, "")}>
        <Text style={s.link}>거리 제한 해제</Text>
      </Pressable> : <Text style={s.notice}>기준 매장을 선택한 경우에만 거리를 적용해요.</Text>}
    </View>
    <View style={s.areaNotes}>
      <Text style={s.hint}>위치가 확인된 매장만 비교해요. GPS는 사용하지 않아요.</Text>
      <Text style={s.hint}>서울시가 조사한 전통시장과 대형마트의 같은 규격만 비교해요. 조사에 없는 품목은 따로 표시해요.</Text>
    </View>
  </>;
}

function AreaStep({ p, set, query, setQuery }: AreaProps) {
  return <>
    <Money label="장보기 예산" value={p.budget} onSet={n => set({ ...p, budget: n || null })}
      placeholder="실제로 사용할 예산을 적어주세요" />
    <View style={s.comparison}>
      <Text style={s.label}>비교할 매장 가격</Text>
      <View style={s.switches} accessibilityRole="radiogroup" accessibilityLabel="비교할 매장 가격">
        {["전국 매장", "내 지역 매장"].map((name, i) => {
          const current = !!p.district === (i === 1);
          return <Pressable key={name} style={[s.toggle, current && s.green]} accessibilityRole="radio"
            aria-checked={current}
            onPress={() => {
              if (!current) {
                setQuery(null);
                set({ ...p, district: i ? "서울" : "", anchor: "", type: "any", store: "" });
              }
            }}>
            <Text style={[s.toggleText, current && s.activeToggle]}>{name}</Text>
          </Pressable>;
        })}
      </View>
    </View>
    {p.district ? <SeoulArea p={p} set={set} query={query} setQuery={setQuery} /> :
      <Text style={s.hint}>전국의 매장 가격과 신선식품 평균을 사용해요. 내 지역 매장 비교는 현재 서울에서 이용할 수 있어요.</Text>}
  </>;
}

// Figma 383:1558
function PriorityStep({ p, set }: DraftProps) {
  return <>
    <Options label="구매 우선순위" choices={priorities} value={p.priority} onPick={priority => set({ ...p, priority })} />
    <Options label="구매 시기" choices={horizons} value={p.horizon} onPick={horizon => set({ ...p, horizon })} />
    <Options label="방문할 매장 수" choices={limits} value={p.limit} onPick={limit => set({ ...p, limit })} />
    {p.priority === "balanced" && p.limit !== 1 && <View style={s.threshold}>
      <Money label="최소 절약액" placeholder="한 곳 더 들를 때 아끼고 싶은 금액" value={p.threshold}
        onSet={threshold => set({ ...p, threshold })} />
      <Text style={s.hint}>추가 방문의 가치를 직접 정할 수 있어요.{"\n"}이 금액은 상품 합계에 더하지 않아요.</Text>
    </View>}
  </>;
}

// Figma 383:1851
function StoreStep({ p, set }: DraftProps) {
  const choices = p.district ? types.filter(([key]) => ["any", "mart", "market"].includes(key)) : types;
  return <>
    <Options label="판매점 유형" choices={choices} value={p.type} onPick={type => set({ ...p, type })} />
    <View style={s.section}>
      <Text style={s.label}>방문 가능한 매장만 비교</Text>
      <View style={s.input}>
        <TextInput accessibilityLabel="매장명 또는 지점명" value={p.store} style={s.field}
          onChangeText={store => set({ ...p, store })} maxLength={80} placeholder="예) 양재점, 창동점"
          placeholderTextColor={Colors.textSubtle} returnKeyType="done" />
      </View>
      <Text style={s.hint}>매장명이나 지점명을 쉼표로 나눠 입력하세요. 비워두면 전체 매장을 비교해요.</Text>
    </View>
  </>;
}

export function Conditions({ initial, onClose, onApply, analyze = false, itemCount }: {
  initial: Preferences; onClose: () => void; onApply: (p: Preferences, ai: boolean) => void;
  analyze?: boolean; itemCount: number;
}) {
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const [query, setQuery] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const last = step === 2;
  const pendingStore = step === 0 && query !== null && query.trim() !== draft.anchor;

  const back = () => {
    Keyboard.dismiss();
    if (step === 0) onClose();
    else setStep(step - 1);
  };
  const advance = () => {
    if (pendingStore) return;
    Keyboard.dismiss();
    setQuery(null);
    if (last) onApply(draft, analyze);
    else setStep(step + 1);
  };

  return <Modal visible animationType="slide" onRequestClose={back}>
    <KeyboardAvoidingView style={[MobilePage, { paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScreenHeader title="조건 입력하기" onBack={back} />
      <ScrollView key={step} style={s.flex} keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {step === 0 && <AreaStep p={draft} set={setDraft} query={query} setQuery={setQuery} />}
        {step === 1 && <PriorityStep p={draft} set={setDraft} />}
        {last && <StoreStep p={draft} set={setDraft} />}
        {last && <Pressable accessibilityRole="button" hitSlop={8} style={s.reset}
          onPress={() => { setDraft(defaults); setStep(0); }}>
          <Text style={s.link}>기본 조건으로 초기화</Text>
        </Pressable>}
      </ScrollView>
      <View style={[s.actions, { paddingBottom: Math.max(insets.bottom + 4, 20) }]}>
        {last && <Text style={s.hint}>{analyze ? disclosure : "AI는 한 번에 최대 25개 품목을 분석해요. 지금은 가격만 비교할 수 있어요."}</Text>}
        {pendingStore && <Text accessibilityLiveRegion="polite" style={s.notice}>
          검색 결과에서 기준 매장을 선택하거나 검색을 취소해 주세요.
        </Text>}
        <PrimaryButton title={!last ? "다음으로" : analyze ? itemCount + "개 품목 AI 분석하기" : "가격만 비교"}
          disabled={pendingStore} onPress={advance} />
        {last && analyze && <Pressable accessibilityRole="button" hitSlop={6} style={s.priceOnly}
          onPress={() => onApply(draft, false)}>
          <Text style={s.link}>AI 없이 가격만 비교</Text>
        </Pressable>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function PlannerLaunch({ items, disabled }: { items: CartItem[]; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const { preferences, begin } = usePlanSession();
  const included = pickItemsToAnalyze(items);
  const start = (p: Preferences, ai: boolean) => {
    setOpen(false);
    begin(p, ai, included);
    router.push("/plan");
  };

  return <View style={s.launch}>
    <PrimaryButton title="선택하기" disabled={disabled || !included.length}
      accessibilityHint={included.length + "개 품목의 장보기 조건을 입력합니다."}
      onPress={() => setOpen(true)} />
    {open && <Conditions initial={preferences} itemCount={included.length} analyze={included.length <= 25}
      onApply={start} onClose={() => setOpen(false)} />}
  </View>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  launch: { paddingHorizontal: Spacing.lg, paddingTop: 12, paddingBottom: Spacing.lg },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: 40, paddingBottom: 32, gap: 40 },
  actions: { gap: 12, paddingHorizontal: Spacing.lg, paddingTop: 12, backgroundColor: Colors.white },
  section: { gap: 16 },
  threshold: { gap: 30 },
  label: { fontFamily: FontFamily.medium, fontSize: FontSize.body, lineHeight: 19, color: Colors.text },
  hint: { fontFamily: FontFamily.regular, color: Colors.optionHint, fontSize: 13, lineHeight: 19, letterSpacing: -0.195 },
  notice: { fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 19, color: Colors.optionText },
  link: { fontFamily: FontFamily.medium, color: Colors.primary, fontSize: FontSize.label },
  priceOnly: { alignSelf: "center", paddingVertical: 6 },
  reset: { alignSelf: "flex-start" },
  input: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: Spacing.lg,
    borderWidth: 1, borderColor: Colors.borderLight, borderRadius: Radius.inputSmall, minHeight: 61,
  },
  field: {
    flex: 1, minWidth: 0, minHeight: 48, fontFamily: FontFamily.regular, fontSize: FontSize.body,
    color: Colors.text, paddingVertical: 0, paddingHorizontal: 0,
  },
  choiceGroup: { gap: 20 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    alignItems: "center", justifyContent: "center", minHeight: 40, width: 99, maxWidth: "30.75%",
    borderWidth: 1, borderColor: Colors.optionText, borderRadius: Radius.pill, backgroundColor: Colors.white,
  },
  chipText: { fontFamily: FontFamily.regular, fontSize: 15, color: Colors.optionText },
  green: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  white: { color: Colors.white },
  comparison: { gap: 16, marginTop: -10 },
  switches: { flexDirection: "row", gap: 20 },
  toggle: { flex: 1, minHeight: 57, alignItems: "center", justifyContent: "center", borderRadius: Radius.inputSmall, backgroundColor: Colors.optionInactive },
  toggleText: { fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  activeToggle: { fontFamily: FontFamily.medium, color: Colors.white },
  area: { marginTop: -26, paddingTop: 55, paddingHorizontal: 20, paddingBottom: 24, gap: 30, minHeight: 422 },
  panelTop: { height: 24, overflow: "hidden" },
  panelImage: { height: 422, width: "100%" },
  panelFill: { flex: 1, backgroundColor: Colors.areaPanel, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  areaGroup: { gap: 10 },
  areaField: {
    flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, minHeight: 52,
    borderWidth: 1, borderColor: Colors.optionText, borderRadius: 8, backgroundColor: Colors.areaField,
  },
  areaValue: { fontFamily: FontFamily.medium, fontSize: 15, color: Colors.optionText },
  arrow: { width: 20, height: 20, transform: [{ rotate: "90deg" }] },
  up: { transform: [{ rotate: "-90deg" }] },
  districts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  district: { width: "31%", alignItems: "center", justifyContent: "center", minHeight: 40, borderRadius: 7, backgroundColor: Colors.white },
  search: { minHeight: 56, gap: 20 },
  areaInput: { outlineWidth: 0 },
  focused: { borderColor: Colors.primary },
  searchIcon: { width: 19, height: 19 },
  results: { backgroundColor: Colors.white, borderRadius: Radius.inputSmall, paddingHorizontal: 10, paddingVertical: 6 },
  store: { minHeight: 40, justifyContent: "center" },
  distances: { flexDirection: "row", gap: 6 },
  distance: { flex: 1, width: "auto" },
  clearStore: { alignSelf: "flex-start", paddingVertical: 2 },
  areaNotes: { gap: 10 },
});
