import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { address } from "@/features/product/locations";
import { ScreenHeader } from "@/components/screen-header";
import { Colors, FontFamily } from "@/constants/theme";

const icons = {
  store: require("../../../assets/images/cart/store.svg"),
};


export default function StoreGuideScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ store?: string; items?: string }>();
  const store = typeof params.store === "string" ? params.store : "";
  const items = typeof params.items === "string" ? params.items : "";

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
            <Text style={styles.cardTitle}>{store} 추천!</Text>
            <Text style={styles.cardItems}>{items}</Text>
          </View>
        </View>

        <Pressable
          style={styles.map}
          disabled={!store}
          accessibilityRole="link"
          onPress={() => Linking.openURL("https://map.naver.com/p/search/" + encodeURIComponent(store))
            .catch(() => Alert.alert("지도를 열 수 없어요", "네이버 지도에서 매장 이름을 검색해 주세요."))}
        >
          <Text style={styles.mapText}>네이버 지도에서 매장 찾기  ↗</Text>
        </Pressable>
        {!!address(store) && <Text style={styles.address}>서울시 등록 주소 · {address(store)}</Text>}
        <Text style={styles.address}>매장명으로 검색해요. 지도에서 지점과 주소, 영업시간을 확인해 주세요.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.white },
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

  address: { marginTop: 14, lineHeight: 20, fontFamily: FontFamily.medium, fontSize: 13, color: "#7e7e7e" },
});
