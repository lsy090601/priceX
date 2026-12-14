import { Image } from "expo-image";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppAlert } from "@/components/ui/app-alert";

import { loadSeoul, seoulDetail, seoulSource } from "@/features/product/seoul";
import { ProductThumb } from "@/components/product-thumb";
import { ScreenHeader } from "@/components/screen-header";
import { Colors, FontFamily, MobilePage } from "@/constants/theme";
import { usePlanSession } from "@/features/cart/plan-session";
import { addToCart } from "@/features/cart/cart-service";
import { getProductPhoto } from "@/features/product/product-images";
import {
  fetchProductDetail,
  isProductKind,
  type ProductDetail,
  type ProductKind,
} from "@/features/product/product-service";
import {
  displayStoreName,
  STORE_TYPES,
  type StoreType,
} from "@/features/product/store-type";

const icons = {
  arrowUp: require("../../../assets/images/final/up.svg"),
  arrowDown: require("../../../assets/images/product/arrow-down.svg"),
  trend: require("../../../assets/images/product/trend-card.png"),
};

const MAX_OFFERS = 20;
const STALE_DAYS = 14;

const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;

function formatDate(inspectedAt: string) {
  const [, month, day] = inspectedAt.split("-");
  return `${Number(month)}월 ${Number(day)}일`;
}

function isStale(inspectedAt: string) {
  return (Date.now() - new Date(inspectedAt).getTime()) / 86_400_000 > STALE_DAYS;
}

/**
 * Figma 359:600 — 가격 추이 (상품 상세)
 * 검색 결과 / 홈 카드에서 ?kind=produce|packaged&name=상품이름 으로 들어옵니다.
 */
export default function ProductScreen() {
  const showAlert = useAppAlert();
  const insets = useSafeAreaInsets();
  const { preferences, setPreferences } = usePlanSession();
  const params = useLocalSearchParams<{ kind?: string; name?: string }>();
  const kind = isProductKind(params.kind) ? params.kind : null;
  const name = typeof params.name === "string" ? params.name : "";
  const key = `${kind}:${name}`;

  const [result, setResult] = useState<{
    key: string;
    detail: ProductDetail | null;
  } | null>(null);
  const [storeType, setStoreType] = useState<StoreType>("mart");
  const [local, setLocal] = useState<ProductDetail | null>(null);
  const [showSeoul, setShowSeoul] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!kind || !name) return;
    let cancelled = false;
    void loadSeoul().then(round => {
      if (!cancelled) setLocal(seoulDetail(round, kind, name));
    });
    fetchProductDetail(kind, name)
      .then((detail) => {
        if (cancelled) return;
        setResult({ key, detail });
        setStoreType(detail.offers[0]?.storeType ?? "mart");
        setShowSeoul(false);
      })
      .catch(() => !cancelled && setResult({ key, detail: null }));
    return () => {
      cancelled = true;
    };
  }, [kind, name, key]);

  const loading = !!kind && !!name && result?.key !== key;
  const original = result?.key === key ? result.detail : null;
  const matching = original && local?.name === name && local.kind === kind && original.unitLabel === local.unitLabel ? local : null;
  const detail = showSeoul && matching ? matching : original;

  const handleAdd = async () => {
    if (!detail || adding) return;
    setAdding(true);
    try {
      await addToCart(detail.kind, detail.name);
      if (showSeoul && detail.region && !preferences.district) {
        setPreferences({ ...preferences, district: "서울", type: "any", store: "", anchor: "" });
      }
      router.push("/cart");
    } catch {
      showAlert("장바구니", "장바구니에 담지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenHeader title="가격 추이" />

      {loading && (
        <ActivityIndicator color={Colors.primary} style={styles.status} />
      )}
      {!loading && !detail && (
        <Text style={styles.statusText}>가격 정보를 불러오지 못했어요</Text>
      )}

      {detail && (
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <HeroImage name={detail.name} kind={detail.kind} />

          <View style={styles.info}>
            <View style={styles.infoTop}>
              <Text style={styles.name}>{detail.name}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.price}>{won(detail.price)}</Text>
                {detail.unitLabel && (
                  <Text style={styles.unit}>{detail.unitLabel} 평균</Text>
                )}
                <Change pct={detail.changePct} />
              </View>
            </View>
            <Text style={styles.notice}>
              {detail.region ? "서울시 조사 · " + detail.description + " · 실제 가격과 재고는 방문 전에 확인하세요." : "표시된 가격은 조사 평균이며 실제 매장 가격과 다를 수 있어요."}
            </Text>
            <Text style={styles.date}>
              {formatDate(detail.inspectedAt)} 기준
              {isStale(detail.inspectedAt) ? " (오래된 정보예요)" : ""}
            </Text>
          </View>

          <Pressable
            style={[styles.addButton, adding && styles.addButtonBusy]}
            onPress={handleAdd}
            disabled={adding}
            accessibilityRole="button"
          >
            <Text style={styles.addButtonText}>장바구니</Text>
          </Pressable>

          {detail.region ? <Link style={[styles.regionText, styles.source]} href={seoulSource}>서울 열린데이터광장 · 조사 출처 ↗</Link> : <Pressable
            style={styles.trendCard}
            onPress={() =>
              router.push({
                pathname: "/trend",
                params: { kind: detail.kind, name: detail.name },
              })
            }
          >
            <View style={styles.trendIconBox}>
              <View style={styles.trendIconClip}>
                <Image source={icons.trend} style={styles.trendIcon} />
              </View>
            </View>
            <View style={styles.trendText}>
              <Text style={styles.trendSmall}>똑똑한 소비를 위해</Text>
              <Text style={styles.trendBig}>
                <Text style={styles.trendGreen}>평균 가격 추이</Text>를 확인해보세요!
              </Text>
            </View>
          </Pressable>}

          {original && !original.region && !!matching?.offers.length && (
            <Pressable style={styles.regionSwitch} accessibilityRole="button" onPress={() => {
              setShowSeoul(v => !v);
              setStoreType((showSeoul ? original : matching).offers[0]?.storeType ?? "mart");
            }}>
              <Text style={styles.regionText}>{showSeoul ? "전국 조사 가격 보기" : "서울 매장 " + matching.offers.length + "곳 가격 비교"}  →</Text>
            </Pressable>
          )}

          {detail.offers.length ? (
            <Offers
              detail={detail}
              storeType={storeType}
              onChangeType={setStoreType}
            />
          ) : (
            <Text style={styles.noOffers}>
              {matching ? "전국 조사는 평균가만 제공해요." : "이 규격은 매장별 조사가 없어요. 장보기 분석에서 현장 가격을 반영해 보세요."}
            </Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function HeroImage({ name, kind }: { name: string; kind: ProductKind }) {
  const photo = getProductPhoto(name, kind);
  const [failed, setFailed] = useState<string>();
  const id = kind + ":" + name;
  if (!photo || failed === id) {
    return <View style={styles.hero}><Text>상품 사진 없음</Text></View>;
  }
  const isApple = kind === "produce" && name.trim() === "사과";
  return (
    <>
      <View style={styles.hero}>
        <Image
          key={id}
          cachePolicy="memory-disk"
          onError={() => setFailed(id)}
          source={isApple ? require("../../../assets/images/final/apple-wide.png") : photo.source}
          style={isApple ? styles.apple : styles.heroImage}
          contentFit={isApple ? "cover" : "contain"}
          accessibilityLabel={photo.attribution && "file" in photo.attribution ? name + " 대표 이미지" : name}
          accessible
        />
      </View>
      {photo.attribution && ("manufacturer" in photo.attribution ? (
        <View style={styles.photoCredits}>
          <Link href={photo.attribution.page} style={styles.creditLink}>
            상품 사진 · {photo.attribution.manufacturer}
          </Link>
        </View>
      ) : "catalog" in photo.attribution ? (
        <View style={styles.photoCredits}>
          <Link href="https://www.price.go.kr/tprice/portal/pricenewsandtpriceintro/iteminfo/getItemList.do" style={styles.creditLink}>
            상품 사진 · 한국소비자원 참가격
          </Link>
        </View>
      ) : "file" in photo.attribution ? (
        <View style={styles.photoCredits}>
          <Link
            href={photo.attribution.file}
            style={styles.creditLink}
          >
            {photo.attribution.label} 대표 사진 · {photo.attribution.contributor} / Wikimedia Commons
          </Link>
          <Link
            href={photo.attribution.licenseUrl}
            style={styles.creditLink}
          >
            {photo.attribution.license}
          </Link>
        </View>
      ) : (
        <View style={styles.photoCredits}>
          <Link
            href={`https://world.openfoodfacts.org/product/${photo.attribution.barcode}`}
            style={styles.creditLink}
          >
            사진 · {photo.attribution.contributor} / Open Food Facts
          </Link>
          <Link
            href="https://creativecommons.org/licenses/by-sa/3.0/"
            style={styles.creditLink}
          >
            CC BY-SA 3.0
          </Link>
        </View>
      ))}
    </>
  );
}

function Change({ pct }: { pct: number | null }) {
  if (pct === null || pct === 0) return null;
  const up = pct > 0;
  return (
    <View style={styles.changeRow}>
      <Image
        source={up ? icons.arrowUp : icons.arrowDown}
        style={styles.arrow}
        contentFit="contain"
      />
      <Text style={[styles.changeText, !up && styles.changeDown]}>
        {Math.abs(pct)}% {up ? "올라갔어요" : "내려갔어요"}
      </Text>
    </View>
  );
}

function Offers({
  detail,
  storeType,
  onChangeType,
}: {
  detail: ProductDetail;
  storeType: StoreType;
  onChangeType: (type: StoreType) => void;
}) {
  const [count, setCount] = useState(MAX_OFFERS);
  const list = detail.offers.filter(o => o.storeType === storeType);
  const offers = list.slice(0, count);

  return (
    <View style={styles.offers}>
      <View style={styles.chips}>
        {STORE_TYPES.filter(t => !detail.region || t.key === "market" || t.key === "mart").map((type) => {
          const selected = type.key === storeType;
          return (
            <Pressable
              key={type.key}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => { setCount(MAX_OFFERS); onChangeType(type.key); }}
              accessibilityState={{ selected }}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {type.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {offers.length === 0 && (
        <Text style={styles.noOffers}>
          이 종류의 판매점 가격 정보가 아직 없어요.
        </Text>
      )}
      {offers.map((offer) => {
        const diff = detail.price - offer.price;
        const cheaper = diff > 0;
        const same = diff === 0;
        return (
          <Pressable key={offer.storeName} style={styles.offerRow}
            accessibilityRole="button" accessibilityLabel={displayStoreName(offer.storeName) + " " + won(offer.price) + " 구매처 안내"}
            onPress={() => router.push({ pathname: "/store-guide", params: { store: offer.storeName, items: detail.name } })}>
            <ProductThumb name={detail.name} kind={detail.kind} size={80} radius={8} />
            <View style={styles.offerText}>
              <View style={styles.offerHead}>
                <Text style={styles.storeName} numberOfLines={1}>
                  {displayStoreName(offer.storeName)}
                </Text>
                <Text style={styles.offerPrice}>
                  {won(offer.price)}
                  {offer.isOnePlusOne ? " · 1+1" : offer.isDiscounted ? " · 할인" : ""}
                </Text>
              </View>
              {offer.inspectedAt && <Text style={styles.stale}>{offer.inspectedAt} 조사</Text>}
              {same ? (
                <Text style={styles.stale}>평균과 같아요</Text>
              ) : (
                <View style={styles.changeRow}>
                  <Image
                    source={cheaper ? icons.arrowDown : icons.arrowUp}
                    style={styles.arrow}
                    contentFit="contain"
                  />
                  <Text style={[styles.diffText, !cheaper && styles.diffUp]}>
                    평균보다 {won(Math.abs(diff))} {cheaper ? "저렴해요" : "비싸요"}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        );
      })}
      {list.length > count && <Pressable style={styles.regionSwitch} accessibilityRole="button"
        onPress={() => setCount(n => n + MAX_OFFERS)}>
        <Text style={styles.regionText}>판매점 더 보기 · {count}/{list.length}곳</Text>
      </Pressable>}
    </View>
  );
}

const BORDER = Colors.divider;

const styles = StyleSheet.create({
  source: { marginTop: 14 },
  regionSwitch: { marginTop: 18, backgroundColor: Colors.successBackground, padding: 14, borderRadius: 10 },
  regionText: { color: Colors.primary, fontSize: 14, fontFamily: FontFamily.semiBold, textAlign: "center" },
  root: MobilePage,
  status: { marginTop: 40 },
  statusText: {
    marginTop: 40,
    textAlign: "center",
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textMuted,
  },

  body: { paddingTop: 30, paddingHorizontal: 20, paddingBottom: 50 },
  hero: {
    width: "100%",
    height: 200,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 5,
    backgroundColor: "#f5f5f5",
    overflow: "hidden",
  },
  apple: { width: "103.68%", height: 206, position: "absolute", right: 0, bottom: 0 },
  heroImage: { width: "100%", height: "100%" },
  photoCredits: {
    paddingTop: 6,
    paddingHorizontal: 20,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  creditLink: { fontSize: 11, color: "#555", textDecorationLine: "underline" },

  info: { marginTop: 16, paddingHorizontal: 20, gap: 12 },
  infoTop: { gap: 10 },
  name: {
    fontFamily: FontFamily.medium,
    fontSize: 20,
    fontWeight: "500",
    color: Colors.black,
  },
  priceRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 8 },
  price: {
    fontFamily: FontFamily.semiBold,
    fontSize: 20,
    fontWeight: "600",
    color: Colors.black,
  },
  unit: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    paddingBottom: 2,
  },
  changeRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  arrow: { width: 16, height: 16 },
  changeText: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    fontWeight: "500",
    color: Colors.rising,
  },
  changeDown: { color: Colors.falling },
  notice: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    maxWidth: 229,
  },
  date: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },

  addButton: {
    marginTop: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  addButtonBusy: { opacity: 0.6 },
  addButtonText: {
    fontFamily: FontFamily.medium,
    fontSize: 16,
    fontWeight: "500",
    color: Colors.white,
  },

  trendCard: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 27,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    backgroundColor: Colors.white,
  },
  trendIconBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#f0fff3",
  },
  // 피그마에서 이미지의 일부분만 잘라 쓴 아이콘 (37x37 안에 확대해서 배치)
  trendIconClip: { width: 37, height: 37, overflow: "hidden" },
  trendIcon: {
    position: "absolute",
    width: 72,
    height: 72,
    left: -18.8,
    top: -20.5,
  },
  trendText: { flex: 1, gap: 6 },
  trendSmall: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    fontWeight: "500",
    color: Colors.black,
  },
  trendBig: {
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
    fontWeight: "600",
    color: Colors.black,
  },
  trendGreen: { color: Colors.primary },

  offers: { marginTop: 40 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 20 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 1000,
    backgroundColor: "#f5f5f5",
  },
  chipSelected: { borderColor: Colors.primary, backgroundColor: Colors.primary },
  chipText: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.black,
  },
  chipTextSelected: {
    fontFamily: FontFamily.semiBold,
    fontWeight: "600",
    color: Colors.white,
  },
  noOffers: {
    marginTop: 20,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 20,
    color: Colors.textMuted,
  },

  offerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
    paddingVertical: 12,
  },
  offerText: { flex: 1, gap: 12 },
  offerHead: { gap: 8 },
  storeName: {
    fontFamily: FontFamily.medium,
    fontSize: 14,
    fontWeight: "500",
    color: Colors.black,
  },
  offerPrice: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    fontWeight: "600",
    color: Colors.black,
  },
  diffText: {
    flexShrink: 1,
    fontFamily: FontFamily.medium,
    fontSize: 13,
    fontWeight: "500",
    color: Colors.falling,
  },
  diffUp: { color: Colors.rising },
  stale: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },
});
