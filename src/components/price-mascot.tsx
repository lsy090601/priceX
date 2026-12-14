import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

const character = require("../../assets/images/final/character.png");

// 최종 시안의 image 16은 한 장의 원본에 캐릭터가 여럿 있어 오른쪽 위만 좌우 반전해 쓴다.
export function PriceMascot({ small = false, size }: { small?: boolean; size?: { width: number; height: number } }) {
  return (
    <View style={[styles.frame, size ?? (small ? styles.home : styles.trend)]} accessible={false}>
      <Image source={character} style={styles.sprite} contentFit="fill" />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", transform: [{ scaleX: -1 }] },
  home: { width: 54, height: 57 },
  trend: { width: 66, height: 71 },
  sprite: { position: "absolute", width: "527.84%", height: "329.26%", left: "-427.84%", top: "-16.08%" },
});
