import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { Colors, FontFamily, MobilePage } from "@/constants/theme";
import { explainAdvice, type AiPurchaseAdvice } from "@/features/advice/ai-advice-service";
import { purchaseTiming } from "./purchase-timing";
import type { TrendData } from "./trend-service";

function Loading() {
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const spin = Animated.loop(Animated.timing(turn, {
      toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: Platform.OS !== "web",
    }));
    spin.start();
    return () => spin.stop();
  }, [turn]);
  return (
    <View style={styles.loading} accessibilityLiveRegion="polite">
      <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
        <Image source={require("../../../assets/images/final/loading.svg")} style={styles.spinner} />
      </Animated.View>
      <Text style={styles.loadingText}>AI가 장보기 팁을 준비하고 있어요</Text>
    </View>
  );
}

// Figma 359:919, 359:514. 요청은 명시적으로 누른 경우에만 하고, 탭을 다시 열 때 결과를 재사용한다.
export function Insight({ data }: { data: TrendData }) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [answer, setAnswer] = useState<AiPurchaseAdvice | null>(null);
  const pending = useRef(false);
  const facts = purchaseTiming(data);
  if (!facts) return null;

  const open = async () => {
    setVisible(true);
    if (answer || pending.current) return;
    pending.current = true;
    try {
      setAnswer(await explainAdvice(facts));
    } finally {
      pending.current = false;
    }
  };
  const close = () => setVisible(false);
  const ai = answer?.source === "openai";
  return (
    <View style={styles.launch}>
      <Pressable onPress={open} accessibilityRole="button" hitSlop={6}>
        <Text style={styles.link}>구매 시점과 AI 인사이트 보기  ›</Text>
      </Pressable>
      <Text style={styles.disclosure}>요청하면 상품명, 조사일, 가격과 예측 요약을 OpenAI에 보내 팁을 받아요.</Text>
      <Modal visible={visible} onRequestClose={close} animationType="slide">
        <View style={[styles.root, { paddingTop: insets.top }]}>
          <ScreenHeader title={answer && !ai ? "구매 인사이트" : "AI 인사이트"} onBack={close} />
          {!answer ? <Loading /> : (
            <ScrollView contentContainerStyle={styles.body}>
              <Text style={styles.title}>
                {data.forecast?.confidence === "low" ? "구매 전 " : "추천 구매 시점  "}
                <Text style={styles.accent}>{answer.title}</Text>
              </Text>
              <Text style={styles.summary}>{answer.summary}</Text>
              <Image source={require("../../../assets/images/final/insight.png")} style={styles.picture} contentFit="contain" />
              <View style={styles.tip}>
                <View style={styles.row}>
                  <Image source={require("../../../assets/images/final/star.svg")} style={styles.star} contentFit="contain" />
                  <Text style={styles.tipTitle}>{ai ? "추가 TIP!" : "가격 비교 팁"}</Text>
                </View>
                <Text style={styles.tipCopy}>{answer.actions[0]}</Text>
              </View>
              {!ai && <Text style={styles.disclosure}>AI에 연결하지 못해 앱의 기본 팁을 표시했어요.</Text>}
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: MobilePage,
  launch: { marginTop: 18, gap: 7 },
  link: { fontSize: 14, fontFamily: FontFamily.semiBold, color: Colors.primary },
  disclosure: { fontFamily: FontFamily.regular, color: Colors.caption, fontSize: 12, lineHeight: 18 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 24, paddingBottom: 70 },
  spinner: { width: 32, height: 32 },
  loadingText: { fontSize: 14, color: Colors.black, fontFamily: FontFamily.regular },
  body: { alignItems: "center", paddingTop: 70, paddingHorizontal: 20, paddingBottom: 52 },
  title: { fontFamily: FontFamily.medium, fontSize: 18, textAlign: "center", color: Colors.black },
  accent: { color: Colors.primary },
  summary: { marginTop: 22, maxWidth: 284, fontFamily: FontFamily.medium, fontSize: 13, textAlign: "center", lineHeight: 20, color: Colors.caption },
  picture: { width: "100%", maxWidth: 331, height: 221, marginVertical: 30 },
  tip: { padding: 20, width: "100%", gap: 10, borderWidth: 1, borderRadius: 10, borderColor: Colors.divider, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  star: { width: 17.73, height: 16.96 },
  tipTitle: { fontFamily: FontFamily.semiBold, fontSize: 14, color: Colors.black },
  tipCopy: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.black, maxWidth: 256, lineHeight: 20, marginLeft: 28 },
});
