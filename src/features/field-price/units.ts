/** 현장 가격 입력에서 고를 수 있는 단위 */
export const FIELD_UNITS = ["g", "kg", "개", "포기", "단", "봉지", "마리", "손", "ml", "L"] as const;
export type FieldUnit = (typeof FIELD_UNITS)[number];

type Base = { kind: "mass" | "volume" | "count"; label: string; factor: number };

/** 단위를 g / ml / 개수 같은 기본 단위로 바꾸는 비율. 비교할 수 없는 단위는 null */
export function toBase(unit: string): Base | null {
  switch (unit) {
    case "g":
      return { kind: "mass", label: "g", factor: 1 };
    case "kg":
      return { kind: "mass", label: "g", factor: 1000 };
    case "ml":
      return { kind: "volume", label: "ml", factor: 1 };
    case "L":
      return { kind: "volume", label: "ml", factor: 1000 };
    case "개":
    case "포기":
    case "단":
    case "봉지":
    case "마리":
    case "손":
      return { kind: "count", label: unit, factor: 1 };
    default:
      return null;
  }
}

/**
 * (가격, 양, 단위) → 기본 단위 하나당 가격.
 * 예: 3,000원 500g → 6원/g. 비교할 수 없으면 null.
 */
export function pricePerBase(price: number, amount: number, unit: string) {
  const base = toBase(unit);
  if (!base || !Number.isFinite(price) || price <= 0 || !Number.isFinite(amount) || amount <= 0) return null;
  const baseAmount = amount * base.factor;
  const value = price / baseAmount;
  if (!Number.isFinite(value) || value <= 0) return null;
  return { kind: base.kind, label: base.label, value, baseAmount };
}

/** 같은 단위로 비교 가능한 가격에만 사용한다. */
export function unitPriceSummary(label: string, inputPer: number, referencePer: number) {
  const scale = label === "g" || label === "ml" ? 100 : 1;
  const mine = Math.round(inputPer * scale);
  const delta = mine - Math.round(referencePer * scale);
  const amount = `${scale}${label}당 ${mine.toLocaleString("ko-KR")}원`;
  if (delta === 0) return amount + (inputPer === referencePer ? "으로 평균과 같아요." : "으로 평균과 1원 미만 차이예요.");
  return `${amount}으로 평균보다 ${Math.abs(delta).toLocaleString("ko-KR")}원 ${delta > 0 ? "비싸요" : "저렴해요"}.`;
}
