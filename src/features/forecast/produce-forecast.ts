type Survey = {
  inspected_at: string;
  price: number;
  price_1w_ago: number | null;
  price_1m_ago: number | null;
};

const DAY = 86_400_000;

export function koreanDate(now = Date.now()) {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
}

// 같은 조사 행의 동일 규격·등급 가격만 사용한다. 7일 뒤의 참고값이다.
export function forecastProduce(row: Survey, today = koreanDate()) {
  const { price, price_1w_ago: week, price_1m_ago: month } = row;
  const date = Date.parse(row.inspected_at);
  const age = Date.parse(today) - date;
  if (!Number.isFinite(age) || age < 0 || age >= 7 * DAY ||
      !week || !month || ![price, week, month].every(v => Number.isFinite(v) && v > 0)) {
    return null;
  }
  // 2024년 소매가로 비교한 보수적 추세식. 급등락도 5%까지만 반영한다.
  const change = 0.1 * (price / week - 1) + 0.05 * (price / month - 1);
  const predictedPrice = Math.round(price * (1 + Math.max(-0.05, Math.min(change, 0.05))));
  const ratio = predictedPrice / price;
  const direction = ratio > 1.02 ? "up" : ratio < 0.98 ? "down" : "stable";
  return {
    predictedFor: new Date(date + 7 * DAY).toISOString().slice(0, 10),
    predictedPrice,
    direction,
    confidence: "low",
  } as const;
}
