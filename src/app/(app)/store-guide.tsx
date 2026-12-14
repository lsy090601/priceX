import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppAlert } from "@/components/ui/app-alert";

import { displayStoreName } from "@/features/product/store-type";
import { address } from "@/features/product/locations";
import { ScreenHeader } from "@/components/screen-header";
import { Colors, FontFamily, MobilePage } from "@/constants/theme";

const icons = {
  bubble: require("../../../assets/images/final/bubble.svg"),
  store: require("../../../assets/images/cart/store.svg"),
};

export default function StoreGuideScreen() {
  const showAlert = useAppAlert();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ store?: string; items?: string }>();
  const store = typeof params.store === "string" ? params.store : "";
  const items = typeof params.items === "string" ? params.items : "";

  const name = displayStoreName(store);
  const location = String(address(store) ?? "");
  // 서울 자료에는 도로명 주소 뒤에 매장명이 한 번 더 들어가는 경우가 있다.
  const storeLabel = name.replace(/^\S+구\s+/, "");
  const street = storeLabel && location.endsWith(" " + storeLabel)
    ? location.slice(0, -storeLabel.length).trim()
    : location;
  const query = street || name;
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenHeader title="구매처 안내" />

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <Image
            source={icons.store}
            style={styles.storeIcon}
            contentFit="contain"
          />
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>{name || "구매처 미지정"}</Text>
            {!!items && <Text style={styles.cardItems}>{items}</Text>}
          </View>
        </View>

        {query ? (
          <>
            <Pressable
              style={styles.map}
              accessibilityRole="link"
              accessibilityLabel={name + " 네이버 지도에서 찾기"}
              onPress={() => Linking.openURL("https://map.naver.com/p/search/" + encodeURIComponent(query))
                .catch(() => showAlert("지도를 열 수 없어요", "네이버 지도에서 매장 이름을 검색해 주세요."))}
            >
              <Text style={styles.mapText}>네이버 지도에서 매장 찾기  ↗</Text>
            </Pressable>
            <View style={styles.details}>
              <Image source={icons.bubble} style={StyleSheet.absoluteFill} contentFit="fill" />
              <Image source={icons.store} style={styles.storeIcon} contentFit="contain" />
              <View style={styles.cardText}>
                <Text style={styles.storeName}>{name}</Text>
                <Text style={styles.address}>
                  {street || "등록 주소가 없어요. 지도에서 지점과 위치를 확인해 주세요."}
                </Text>
              </View>
            </View>
          </>
        ) : (
          <Text style={styles.address}>매장을 선택한 뒤 위치를 확인할 수 있어요.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: MobilePage,
  body: { paddingTop: 30, paddingHorizontal: 20, paddingBottom: 40 },

  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 33,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    borderRadius: 10,
    backgroundColor: Colors.white,
  },
  storeIcon: { width: 30, height: 30 },
  cardText: { flex: 1, gap: 10 },
  cardTitle: {
    fontFamily: FontFamily.medium,
    fontSize: 18,
    fontWeight: "500",
    color: Colors.black,
  },
  cardItems: { fontFamily: FontFamily.regular, fontSize: 14, color: "#7e7e7e" },

  map: {
    marginTop: 20,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  mapText: { fontFamily: FontFamily.regular, fontSize: 14, color: Colors.white },

  details: {
    position: "relative", minHeight: 138, marginTop: 18, paddingHorizontal: 20,
    paddingTop: 38, paddingBottom: 20, gap: 20, flexDirection: "row", alignItems: "center",
  },
  storeName: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 18 },
  address: { lineHeight: 20, fontFamily: FontFamily.medium, fontSize: 14, color: "#7e7e7e" },
});
