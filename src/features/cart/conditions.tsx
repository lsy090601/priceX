import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Colors } from "@/constants/theme";
import { STORE_TYPES } from "@/features/product/store-type";
import { anchors } from "@/features/product/locations";
import { pickItemsToAnalyze } from "./plan";
import { defaults, won, type Preferences } from "./strategies";
import type { CartItem } from "./cart-service";
import { usePlanSession } from "./plan-session";

export const disclosure = "AI 분석 시 품목명·수량·가격·조사일·예측, 예산과 구매 조건, 조합별 금액을 OpenAI에 보내요. 계정과 매장명은 보내지 않아요.";
const districts = "강남 강동 강북 강서 관악 광진 구로 금천 노원 도봉 동대문 동작 마포 서대문 서초 성동 성북 송파 양천 영등포 용산 은평 종로 중 중랑".split(" ").map(d => d + "구");
const priorities = [["balanced", "균형 추천"], ["price", "가격 우선"], ["simple", "방문 최소"]] as const;
const horizons = [["today", "오늘"], ["week", "이번 주"], ["flexible", "여유 있음"]] as const;
const limits = [[0, "제한 없음"], [1, "1곳"], [2, "2곳까지"]] as const;
const types = [["any", "전체"], ...STORE_TYPES.map(t => [t.key, t.label] as const)] as const;

export function summary(pref: Preferences) {
  return [pref.district || "전국", pref.budget ? won(pref.budget) : "예산 미설정",
    priorities.find(v => v[0] === pref.priority)?.[1],
    pref.limit ? pref.limit + "곳까지" : null].filter(Boolean).join("  ·  ");
}

function Options<T extends string | number>({ label, value, choices, onPick }: {
  label: string; value: T; choices: readonly (readonly [T, string])[]; onPick: (t: T) => void;
}) {
  return <View style={s.section}>
    <Text style={s.label}>{label}</Text>
    <View style={s.wrap}>
      {choices.map(([key, text]) => <Pressable key={key} accessibilityRole="radio"
        accessibilityState={{ selected: value === key }} onPress={() => onPick(key)}
        style={[s.chip, value === key && s.green]}>
        <Text style={[s.chipText, value === key && s.white]}>{text}</Text>
      </Pressable>)}
    </View>
  </View>;
}

function Money({ label, value, onSet, placeholder }: {
  label: string; value: number | null; onSet: (value: number) => void; placeholder: string;
}) {
  return <View style={s.section}>
    <Text style={s.label}>{label}</Text>
    <View style={[s.input, s.row]}>
      <TextInput value={value ? value.toLocaleString("ko-KR") : ""} placeholder={placeholder}
        accessibilityLabel={label} inputMode="numeric" style={s.money}
        onChangeText={v => onSet(Number(v.replace(/\D/g, "").slice(0, 9)))} />
      <Text>원</Text>
    </View>
  </View>;
}

export function Conditions({ initial, onClose, onApply, analyze = false }: {
  initial: Preferences; onClose: () => void; onApply: (p: Preferences, ai: boolean) => void; analyze?: boolean;
}) {
  const [p, set] = useState(initial);
  const [chooseArea, setChooseArea] = useState(false);
  const [origin, setOrigin] = useState("");
  const [choosing, setChoosing] = useState(false);
  const available = anchors.filter(a => (p.district === "서울" || a.startsWith(p.district + " ")) &&
    a.replace(/\s/g, "").includes(origin.trim().replace(/\s/g, "")));
  const insets = useSafeAreaInsets();
  return <Modal transparent animationType="fade" visible onRequestClose={onClose}>
    <View style={[s.overlay, { paddingTop: insets.top + 16 }]}>
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={[s.row, s.header]}>
          <Text style={s.title}>장보기 조건</Text>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onClose}><Text style={s.link}>닫기</Text></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
          <Money label="장보기 예산" value={p.budget} onSet={n => set({ ...p, budget: n || null })} placeholder="선택 사항" />
          <Options label="비교할 가격" choices={[["", "전국 조사"], ["서울", "서울 매장"]]}
            value={p.district ? "서울" : ""}
            onPick={district => set({ ...p, anchor: "", district, type: "any", store: "" })} />
          {!!p.district && <>
            <Pressable accessibilityRole="button" style={[s.row, s.input]} onPress={() => setChooseArea(!chooseArea)}>
              <Text style={s.label}>{p.district === "서울" ? "서울 전체" : p.district}</Text>
              <Text style={s.link}>자치구 선택 {chooseArea ? "⌃" : "⌄"}</Text>
            </Pressable>
            {chooseArea && <Options label="방문할 지역" value={p.district}
              choices={[["서울", "서울 전체"], ...districts.map(d => [d, d] as const)]}
              onPick={district => { set({ ...p, district, anchor: "" }); setChooseArea(false); }} />}
            <Pressable accessibilityRole="button" onPress={() => setChoosing(!choosing)} style={[s.row, s.input]}>
              <Text style={[s.label, s.flex]}>{p.anchor || "거리 제한 없음"}</Text>
              <Text style={s.link}>기준 매장 {choosing ? "⌃" : "⌄"}</Text>
            </Pressable>
            {choosing && <View style={s.section}>
              <TextInput style={s.input} value={origin} onChangeText={setOrigin} placeholder="자치구나 기준 매장 검색" accessibilityLabel="기준 매장 검색" />
              <Pressable onPress={() => { set({ ...p, anchor: "" }); setChoosing(false); }}>
                <Text style={s.link}>거리 제한 해제</Text>
              </Pressable>
              {!available.length && <Text style={s.hint}>이름과 위치가 확인된 매장이 없어요.</Text>}
              {available.slice(0, 8).map(a => <Pressable accessibilityRole="button" key={a} style={s.chip}
                onPress={() => { set({ ...p, anchor: a }); setChoosing(false); setOrigin(""); }}>
                <Text style={s.chipText}>{a}</Text>
              </Pressable>)}
              {available.length > 8 && <Text style={s.hint}>총 {available.length}곳 중 8곳이에요. 매장 이름으로 좁혀 보세요.</Text>}
            </View>}
            {!!p.anchor && <>
              <Options label="기준 매장에서 직선거리" value={p.radius}
                choices={[[1000, "1km"], [3000, "3km"], [5000, "5km"], [10000, "10km"]]}
                onPick={radius => set({ ...p, radius })} />
              <Text style={s.hint}>위치가 확인된 매장만 비교해요. GPS는 사용하지 않아요.</Text>
            </>}
          </>}
          <Text style={s.hint}>{p.district ? "서울시가 조사한 전통시장과 대형마트의 같은 규격만 비교해요. 조사에 없는 품목은 따로 표시해요." : "전국의 매장 가격과 신선식품 평균을 사용해요. 서울시 전용 상품은 서울 조사 가격으로 표시해요."}</Text>
          <Options label="구매 우선순위" choices={priorities} value={p.priority} onPick={priority => set({ ...p, priority })} />
          <Options label="구매 시기" choices={horizons} value={p.horizon} onPick={horizon => set({ ...p, horizon })} />
          <Options label="방문할 매장 수" choices={limits} value={p.limit} onPick={limit => set({ ...p, limit })} />
          {p.priority === "balanced" && p.limit !== 1 && <>
            <Money label="한 곳 더 들를 때 원하는 최소 절약액" placeholder="0" value={p.threshold}
              onSet={threshold => set({ ...p, threshold })} />
            <Text style={s.hint}>추가 방문의 가치를 직접 정할 수 있어요. 이 금액은 상품 합계에 더하지 않아요.</Text>
          </>}
          <Options label="판매점 유형" choices={types.filter(([key]) => !p.district || ["any", "mart", "market"].includes(key))}
            value={p.type} onPick={type => set({ ...p, type })} />
          <View style={s.section}>
            <Text style={s.label}>방문 가능한 매장만 비교</Text>
            <TextInput accessibilityLabel="매장명 또는 지점명" value={p.store} style={s.input}
              onChangeText={store => set({ ...p, store })} maxLength={80} placeholder="예) 양재점, 창동점" />
            <Text style={s.hint}>매장명이나 지점명 일부를 쉼표로 나눠 입력하세요. 비워두면 전체 매장을 비교해요.</Text>
          </View>
          <Pressable onPress={() => set(defaults)}><Text style={s.link}>기본 조건으로 초기화</Text></Pressable>
        </ScrollView>
        <View style={s.actions}>
          {analyze && <Text style={s.hint}>{disclosure}</Text>}
          <Pressable accessibilityRole="button" style={s.button} onPress={() => onApply(p, analyze)}>
            <Text style={s.buttonText}>{analyze ? "이 조건으로 AI 분석하기" : "조건 적용하기"}</Text>
          </Pressable>
          {analyze && <Pressable accessibilityRole="button" onPress={() => onApply(p, false)}>
            <Text style={s.link}>AI 없이 가격만 비교</Text>
          </Pressable>}
        </View>
      </View>
    </View>
  </Modal>;
}

export function PlannerLaunch({ items, disabled }: { items: CartItem[]; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const { preferences: p, setPreferences, begin } = usePlanSession();
  const included = pickItemsToAnalyze(items);
  const tooMany = included.length > 25;
  function start(ai: boolean) {
    begin(p, ai, included);
    router.push("/plan");
  }
  return <View style={s.launch}>
    <Pressable accessibilityRole="button" accessibilityLabel="장보기 조건" onPress={() => setOpen(true)} style={s.row}>
      <Text style={[s.label, s.flex]}>{summary(p)}</Text><Text style={s.link}>조건 설정  ›</Text>
    </Pressable>
    <Text style={s.hint}>{tooMany ? "AI는 한 번에 최대 25개 품목을 분석해요. 품목을 줄이거나 전체 가격을 비교하세요." : disclosure}</Text>
    <View style={s.row}>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={() => start(false)} style={[s.secondary, tooMany && s.flex]}>
        <Text style={s.link}>가격만 비교</Text></Pressable>
      {!tooMany && <Pressable accessibilityRole="button" disabled={disabled} onPress={() => start(true)} style={[s.button, s.flex]}>
        <Text style={s.buttonText}>{included.length}개 품목 AI 분석하기</Text>
      </Pressable>}
    </View>
    {open && <Conditions initial={p} onApply={next => { setPreferences(next); setOpen(false); }} onClose={() => setOpen(false)} />}
  </View>;
}

const s = StyleSheet.create({
  launch: { width: "100%", maxWidth: 680, alignSelf: "center", paddingHorizontal: 18, gap: 10, paddingVertical: 12, borderTopColor: "#e5eae7", borderTopWidth: 1 },
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  overlay: { flex: 1, backgroundColor: "#071f1777", justifyContent: "flex-end", alignItems: "center" },
  sheet: { backgroundColor: "white", width: "100%", maxWidth: 620, maxHeight: "96%", borderTopLeftRadius: 24, borderTopRightRadius: 24, flexShrink: 1 },
  header: { padding: 20, borderBottomColor: "#edf0ee", borderBottomWidth: 1 },
  scroll: { padding: 20, gap: 18 },
  title: { fontSize: 20, color: "#14251b", fontWeight: "700" },
  actions: { gap: 12, paddingHorizontal: 20, paddingTop: 12, alignItems: "center", borderTopWidth: 1, borderTopColor: "#edf0ee" },
  section: { gap: 9 },
  label: { color: "#20372a", fontSize: 14, fontWeight: "600" },
  hint: { color: "#58685e", fontSize: 12, lineHeight: 18 },
  link: { color: Colors.primary, fontSize: 14, fontWeight: "600" },
  input: { borderColor: "#d5ded8", borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 15 },
  money: { flex: 1, fontSize: 18, fontWeight: "600", minHeight: 44 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: "#f1f4f2", paddingHorizontal: 14, paddingVertical: 11, borderRadius: 24 },
  green: { backgroundColor: Colors.primary },
  white: { color: "white" },
  chipText: { color: "#35433a", fontSize: 14, fontWeight: "500" },
  button: { backgroundColor: Colors.primary, borderRadius: 13, width: "100%", alignItems: "center", justifyContent: "center", minHeight: 54, padding: 10 },
  buttonText: { color: "white", fontSize: 16, fontWeight: "700" },
  secondary: { alignItems: "center", borderRadius: 13, minHeight: 54, paddingHorizontal: 16, backgroundColor: Colors.successBackground, justifyContent: "center" },
});
