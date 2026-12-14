import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { getProductPhoto } from "@/features/product/product-images";
import type { ProductKind } from "@/features/product/product-service";

const noPhoto = require("../../assets/images/home/nav-cart.png");

/** 품목 사진. 사진이 아직 없는 품목은 연한 배경에 기본 아이콘을 보여줍니다. */
export function ProductThumb({
  name,
  kind,
  size,
  radius = 5,
}: {
  name: string;
  kind: ProductKind;
  size: number;
  radius?: number;
}) {
  const photo = getProductPhoto(name, kind);
  const [failed, setFailed] = useState<string>();
  const id = kind + ":" + name;
  const box = { width: size, height: size, borderRadius: radius };

  if (photo && failed !== id) {
    return (
      <Image
        key={id}
        cachePolicy="memory-disk"
        onError={() => setFailed(id)}
        source={photo.source}
        recyclingKey={id}
        accessibilityLabel={photo.attribution && "file" in photo.attribution ? name + " 대표 이미지" : name}
        style={[box, photo.attribution && styles.photoFrame]}
        contentFit={photo.attribution ? "contain" : "cover"}
      />
    );
  }
  return (
    <View style={[styles.empty, box]}>
      <Image
        source={noPhoto}
        style={{ width: size * 0.35, height: size * 0.35 }}
        contentFit="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  photoFrame: { backgroundColor: "#f5f5f5" },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f5f5f5",
  },
});
