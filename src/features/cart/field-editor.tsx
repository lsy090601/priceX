import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Colors } from "@/constants/theme";
import type { PriceTagReading } from "@/features/field-price/price-tag-service";
import type { PlanLine } from "./plan";
import { matchesPriceTag, won } from "./strategies";

export function FieldEditor({ line, tag, onClose, onApply, onCamera }: {
  line: PlanLine; tag?: PriceTagReading; onClose: () => void;
  onApply: (amount: number | null) => void; onCamera: () => void;
}) {
  const scanned = tag?.amount && tag.unit ? String(tag.amount) + tag.unit : "";
  const mismatch = !!tag && !matchesPriceTag(line, tag);
  const [value, setValue] = useState(tag?.price && !mismatch ? String(tag.price) : "");
  const price = Number(value);
  const valid = Number.isInteger(price) && price > 0 && price <= 10_000_000;
  const unit = line.unitLabel || "상품 1개";
  const difference = line.unitPrice === null ? null : (price - line.unitPrice) * line.quantity;
  return <Modal transparent animationType="fade" visible onRequestClose={onClose}>
    <View style={s.backdrop}>
      <View style={s.sheet}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <Text style={s.caption}>이번 장보기의 현장 가격</Text>
          <Text style={s.title}>{line.productName} · {unit}</Text>
          {line.description && <Text style={s.body}>{line.description}</Text>}
          {tag && <View style={s.info}>
            <Text style={s.label}>사진에서 읽은 내용</Text>
            <Text style={s.body}>{[tag.name, scanned, tag.price && won(tag.price)].filter(Boolean).join(" · ")}</Text>
            {mismatch && <Text style={s.warn}>상품과 규격이 같은지 확인할 수 없어 자동 입력하지 않았어요. 동일한 규격의 가격만 입력해 주세요.</Text>}
          </View>}
          <Text style={s.body}>위 규격 하나의 가격을 입력하세요. 수량 {line.quantity}개는 자동으로 반영해요. 원래 조사 가격은 유지돼요.</Text>
          <View style={s.row}>
            <TextInput style={s.input} value={value} accessibilityLabel="현장 가격" inputMode="numeric"
              placeholder="가격 입력" onChangeText={text => setValue(text.replace(/\D/g, "").slice(0, 8))} />
            <Text style={s.label}>원</Text>
          </View>
          {valid && <Text style={s.caption}>합계 {won(price * line.quantity)}{difference !== null && difference !== 0 ?
            " · 이전보다 " + won(Math.abs(difference)) + (difference < 0 ? " 낮아요" : " 높아요") : ""}</Text>}
          {!!value && !valid && <Text style={s.warn}>1원부터 10,000,000원까지 입력하세요.</Text>}
          <Pressable style={s.secondary} accessibilityRole="button" onPress={() => {
            onCamera();
            router.push({ pathname: "/field-price-camera", params: { basketItem: line.key } });
          }}>
            <Text style={s.caption}>가격표 촬영하기</Text>
          </Pressable>
          <Pressable style={[s.button, !valid && s.disabled]} accessibilityRole="button" disabled={!valid}
            onPress={() => onApply(price)}>
            <Text style={s.buttonText}>같은 규격 확인하고 합계에 반영</Text>
          </Pressable>
          {line.status === "field" && <Pressable accessibilityRole="button" onPress={() => onApply(null)}>
            <Text style={s.link}>현장 가격 취소하고 원래 가격으로</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" onPress={onClose}><Text style={s.link}>닫기</Text></Pressable>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#06190f80", padding: 18 },
  sheet: { width: "100%", maxWidth: 440, maxHeight: "92%", borderRadius: 22, backgroundColor: "white", overflow: "hidden" },
  content: { padding: 21, gap: 13 },
  caption: { color: Colors.primary, fontSize: 14, fontWeight: "700" },
  label: { color: "#233c2b", fontSize: 15, fontWeight: "600" },
  title: { color: "#112d1c", fontSize: 20, fontWeight: "700" },
  body: { color: "#47574f", lineHeight: 20, fontSize: 14 },
  warn: { color: "#a5440b", lineHeight: 20, fontSize: 13 },
  info: { borderRadius: 12, gap: 6, backgroundColor: "#f5f6f5", padding: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: { flex: 1, borderRadius: 11, borderWidth: 1, borderColor: "#adbfb3", padding: 14, fontSize: 19 },
  secondary: { padding: 14, backgroundColor: Colors.successBackground, alignItems: "center", borderRadius: 11 },
  button: { alignItems: "center", padding: 15, backgroundColor: Colors.primary, borderRadius: 11 },
  buttonText: { fontSize: 15, fontWeight: "700", color: "white" },
  link: { textAlign: "center", fontWeight: "600", color: "#3c5949", paddingVertical: 5 },
  disabled: { opacity: 0.45 },
});
