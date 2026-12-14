import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProductThumb } from "@/components/product-thumb";
import { PriceMascot } from "@/components/price-mascot";
import { Colors, FontFamily, MobilePage } from "@/constants/theme";
import { searchSeoul } from "@/features/product/seoul";
import { requireSupabase } from "@/lib/supabase/client";

import { useAuth } from "@/features/auth/auth-provider";
import { authStorage } from "@/lib/supabase/storage";

const icons = {
  back: require("../../../assets/images/search/back.svg"),
  search: require("../../../assets/images/final/search-gray.svg"),
  up: require("../../../assets/images/final/up.svg"),
  down: require("../../../assets/images/product/arrow-down.svg"),
};

type ProduceRow = {
  marketCount?: number;
  item_name: string;
  variety_name: string;
  grade_name: string;
  unit: string;
  unit_size: number;
  inspected_at: string;
  price: number;
  change_pct_1w: number | null;
};

// 참가격 가공식품: 판매점별 가격이 있다.
type PackagedRow = {
  marketCount?: number;
  product_name: string;
  inspected_at: string;
  store_count: number;
  min_price: number;
  average_price: number;
};

type SearchResult =
  | ({ kind: "produce" } & ProduceRow)
  | ({ kind: "packaged" } & PackagedRow);

const resultKey = (item: SearchResult) =>
  item.kind === "produce"
    ? `produce-${item.item_name}`
    : `packaged-${item.product_name}`;

// 조사일이 이보다 오래된 품목(제철이 아닌 과일 등)은 날짜를 같이 보여줍니다.
const STALE_DAYS = 14;

function isStale(inspectedAt: string) {
  const days = (Date.now() - new Date(inspectedAt).getTime()) / 86_400_000;
  return days > STALE_DAYS;
}

function formatDate(inspectedAt: string) {
  const [, month, day] = inspectedAt.split("-");
  return `${Number(month)}월 ${Number(day)}일`;
}

const MAX_RECENT = 5;

function loadRecent(key: string) {
  try {
    const stored: unknown = JSON.parse(authStorage?.getItem(key) ?? "[]");
    if (Array.isArray(stored)) return stored.filter((s): s is string => typeof s === "string").slice(0, MAX_RECENT);
  } catch { /* 저장소 사용 불가 시 이번 화면에서만 유지 */ }
  return [];
}
export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<TextInput>(null);
  const [attempt, setAttempt] = useState(0);
  const { user } = useAuth();
  const recentKey = `pricex:recent:${user?.id}`;
  const [recent, setRecent] = useState<string[]>(() => loadRecent(recentKey));
  const updateRecent = (words: string[]) => {
    setRecent(words);
    try {
      if (words.length) authStorage?.setItem(recentKey, JSON.stringify(words));
      else authStorage?.removeItem(recentKey);
    } catch { /* 이번 화면에서는 검색을 계속할 수 있어요. */ }
  };
  // 마지막으로 검색이 끝난 검색어와 그 결과 (입력 중이면 keyword 와 달라서 로딩으로 취급)
  const [done, setDone] = useState<{
    keyword: string;
    results: SearchResult[];
    failed: boolean;
  } | null>(null);

  const keyword = query.trim();
  const settled = keyword !== "" && done?.keyword === keyword ? done : null;
  const loading = keyword !== "" && !settled;
  const results = settled?.results ?? [];
  const error = settled?.failed
    ? "검색 중 문제가 생겼어요. 잠시 후 다시 시도해주세요."
    : null;

  // 입력이 멈춘 뒤 검색합니다.
  useEffect(() => {
    if (!keyword) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const supabase = requireSupabase();
      // 신선식품과 가공식품을 같이 찾는다. 한쪽만 실패해도 나머지는 보여준다.
      const [produce, packaged, local] = await Promise.allSettled([
        supabase.rpc("search_produce_prices", {
          search_query: keyword,
          result_limit: 20,
        }),
        supabase.rpc("search_price_products", {
          search_query: keyword,
          result_limit: 20,
        }),
        searchSeoul(keyword),
      ]);
      const ok = <T,>(
        r: PromiseSettledResult<{ data: T | null; error: unknown }>,
      ) =>
        r.status === "fulfilled" && !r.value.error
          ? (r.value.data ?? [])
          : null;
      const produceRows = ok<ProduceRow[]>(produce);
      const packagedRows = ok<PackagedRow[]>(packaged);
      const extra: SearchResult[] = [];
      if (local.status === "fulfilled") for (const d of local.value) {
        if (d.kind === "produce" && !produceRows?.some(p => p.item_name === d.name)) {
          const [, amount, unit] = /^(\d+(?:\.\d+)?)(.+)$/.exec(d.unitLabel ?? "") ?? [];
          extra.push({ kind: d.kind, item_name: d.name, price: d.price, unit, unit_size: Number(amount),
            change_pct_1w: null, inspected_at: d.inspectedAt, grade_name: "", variety_name: "",
            marketCount: d.offers.length });
        } else if (d.kind === "packaged" && !packagedRows?.some(p => p.product_name === d.name)) {
          extra.push({ kind: d.kind, product_name: d.name, store_count: d.offers.length, average_price: d.price,
            min_price: d.offers[0].price, inspected_at: d.inspectedAt, marketCount: d.offers.length });
        }
      }
      const failed = produceRows === null && packagedRows === null && !extra.length;
      const rows: SearchResult[] = [
        ...(produceRows ?? []).map((r) => ({ kind: "produce" as const, ...r })),
        ...extra,
        ...(packagedRows ?? []).map((r) => ({
          kind: "packaged" as const,
          ...r,
        })),
      ];
      if (!cancelled) setDone({ keyword, results: rows, failed });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [keyword, attempt]);

  // 검색 결과를 누르면 상품 상세(가격 추이)로 이동합니다.
  const openProduct = (kind: "produce" | "packaged", name: string) => {
    saveRecent(kind === "packaged" ? keyword : name);
    router.push({ pathname: "/product", params: { kind, name } });
  };

  const saveRecent = (word: string) => {
    if (!word) return;
    updateRecent([word, ...recent.filter(w => w !== word)].slice(0, MAX_RECENT));
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Pressable
        style={styles.back}
        accessibilityRole="button"
        onPress={() => router.canGoBack() ? router.back() : router.replace("/")}
        accessibilityLabel="뒤로 가기"
        hitSlop={8}
      >
        <Image
          source={icons.back}
          style={styles.backIcon}
          contentFit="contain"
        />
      </Pressable>

      <View style={[styles.searchBar, focused && styles.focused]}>
        <Image
          source={icons.search}
          style={styles.searchIcon}
          contentFit="contain"
        />
        <TextInput
          ref={input}
          style={styles.input}
          accessibilityLabel="식자재 검색"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => saveRecent(keyword)}
          placeholder="식자재 검색하기"
          placeholderTextColor={Colors.textMuted}
          returnKeyType="search"
          autoFocus
          autoCorrect={false}
        />
        {!!query && <Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" hitSlop={8}
          onPress={() => { setQuery(""); input.current?.focus(); }}>
          <Text style={styles.clear}>×</Text>
        </Pressable>}
      </View>

      {recent.length > 0 && (
        <View style={styles.recent}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={styles.recentLabel}>최근 검색어</Text>
            <Pressable onPress={() => updateRecent([])} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.avg}>전체 삭제</Text>
            </Pressable>
          </View>
          <View style={styles.chips}>
            {recent.map((word) => (
              <Pressable
                key={word}
                style={styles.chip}
                onPress={() => setQuery(word)}
              >
                <Text style={styles.chipText}>{word}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {loading && (
        <ActivityIndicator color={Colors.primary} style={styles.status} />
      )}

      <FlatList
        data={results}
        keyExtractor={resultKey}
        contentContainerStyle={results.length ? styles.list : styles.emptyList}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={settled && (
          <View style={styles.empty}>
            <PriceMascot size={{ width: 68.211, height: 72.899 }} />
            <Text style={styles.emptyTitle} accessibilityLiveRegion="polite">
              {error ? "검색 결과를 불러오지 못했어요" : "검색 결과가 없어요"}
            </Text>
            <Text style={styles.statusText}>{error ?? "띄어쓰기를 확인하거나\n‘사과’처럼 짧은 단어로 검색해 보세요."}</Text>
            <Pressable accessibilityRole="button" style={styles.edit} onPress={() => {
              if (error) { setDone(null); setAttempt(n => n + 1); }
              else input.current?.focus();
            }}>
              <Text style={styles.editText}>{error ? "다시 검색하기" : "검색어 수정하기"}</Text>
            </Pressable>
          </View>
        )}
        renderItem={({ item }) => {
          if (item.kind === "packaged") {
            return (
              <Pressable
                style={styles.card}
                onPress={() => openProduct("packaged", item.product_name)}
              >
                <ProductThumb kind="packaged" name={item.product_name} size={80} />
                <View style={styles.info}>
                  <View style={styles.nameBlock}>
                    <Text style={styles.name} numberOfLines={2}>
                      {item.product_name}
                    </Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.price}>
                        {item.average_price.toLocaleString("ko-KR")}원
                      </Text>
                      <Text style={styles.avg}>평균</Text>
                    </View>
                  </View>
                  <Text style={styles.stale}>
                    {item.marketCount ? "서울시 · " : ""}최저 {item.min_price.toLocaleString("ko-KR")}원 · 판매점{" "}
                    {item.store_count}곳
                  </Text>
                  <Text style={styles.stale}>
                    {formatDate(item.inspected_at)} 기준
                  </Text>
                </View>
              </Pressable>
            );
          }

          const change = item.change_pct_1w;
          const up = change !== null && change > 0;
          const down = change !== null && change < 0;
          return (
            <Pressable
              style={styles.card}
              onPress={() => openProduct("produce", item.item_name)}
            >
              <ProductThumb kind="produce" name={item.item_name} size={80} />
              <View style={styles.info}>
                <View style={styles.nameBlock}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.item_name}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.price}>
                      {item.price.toLocaleString("ko-KR")}원
                    </Text>
                    <Text style={styles.avg}>
                      {item.unit_size}
                      {item.unit} 평균
                    </Text>
                  </View>
                </View>
                {!!item.marketCount && <Text style={styles.stale}>서울시 · 판매점 {item.marketCount}곳</Text>}
                {(up || down) && (
                  <View style={styles.changeRow}>
                    <Image source={up ? icons.up : icons.down} style={styles.arrow} contentFit="contain" />
                    <Text style={[styles.change, down && styles.changeDown]}>
                      {Math.abs(change)}% {up ? "올라갔어요" : "내려갔어요"}
                    </Text>
                  </View>
                )}
                <Text style={styles.stale}>
                  {formatDate(item.inspected_at)} 기준{isStale(item.inspected_at) ? " · 오래된 정보" : ""}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const BORDER = Colors.divider;

const styles = StyleSheet.create({
  root: MobilePage,

  back: { marginTop: 20, marginLeft: 20, width: 30, height: 30 },
  backIcon: {
    width: 30,
    height: 30,
    transform: [{ rotate: "180deg" }],
  },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    marginTop: 20,
    marginHorizontal: 20,
    paddingHorizontal: 20,
    paddingVertical: 17,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 100,
    backgroundColor: "#f7f7f7",
  },
  focused: { borderColor: Colors.primary },
  clear: { color: Colors.resultBody, fontSize: 22, lineHeight: 22 },
  searchIcon: { width: 20, height: 20 },
  input: {
    flex: 1,
    minWidth: 0,
    outlineWidth: 0,
    outlineColor: "transparent",
    padding: 0,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    color: Colors.black,
  },

  recent: { marginTop: 20, paddingHorizontal: 35, gap: 10 },
  recentLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.black,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    minWidth: 55,
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#e3e3e3",
    borderRadius: 10000,
    backgroundColor: "#f5f5f5",
  },
  chipText: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.black,
  },

  status: { marginTop: 30 },
  emptyList: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingTop: 22, paddingBottom: 110 },
  empty: { gap: 13, alignItems: "center" },
  emptyTitle: { fontFamily: FontFamily.semiBold, color: Colors.resultTitle, fontSize: 21, lineHeight: 31, letterSpacing: -0.315 },
  statusText: {
    textAlign: "center",
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.resultBody,
    lineHeight: 22,
    letterSpacing: -0.21,
  },
  edit: { marginTop: 19, width: 192, minHeight: 48, backgroundColor: Colors.successBackground, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  editText: { color: Colors.primary, fontSize: 15, fontFamily: FontFamily.semiBold },

  list: { paddingTop: 30, paddingHorizontal: 20, paddingBottom: 40, gap: 20 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    backgroundColor: Colors.white,
  },
  info: { flex: 1, gap: 8 },
  nameBlock: { gap: 8 },
  name: {
    fontFamily: FontFamily.medium,
    fontSize: 16,
    fontWeight: "500",
    color: Colors.black,
  },
  priceRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 10 },
  price: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    fontWeight: "600",
    color: Colors.black,
  },
  avg: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  changeRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  arrow: { width: 16, height: 16 },
  change: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    fontWeight: "500",
    color: Colors.rising,
  },
  changeDown: { color: Colors.falling },
  stale: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },
});
