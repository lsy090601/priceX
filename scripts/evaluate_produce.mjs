// Input: JSON array of public produce_prices observations, including codes and units.
import fs from "node:fs";
import { forecastProduce } from "../src/features/forecast/produce-forecast.ts";

if (!process.argv[2]) throw new Error("Usage: node scripts/evaluate_produce.mjs data/produce.json");
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const key = (r, date) => {
  const fields = [r.item_code, r.variety_code, r.grade_code, r.unit, r.unit_size, date];
  if (fields.some(v => v == null || v === "")) throw new Error("Missing survey identifiers");
  return JSON.stringify(fields);
};
const observations = new Map(rows.map(row => [key(row, row.inspected_at), row.price]));
if (observations.size !== rows.length) throw new Error("Duplicate observations");
let matched = 0, predictions = 0, error = 0, unchanged = 0;
for (const row of rows) {
  const forecast = forecastProduce(row, row.inspected_at);
  if (!forecast) continue;
  predictions++;
  const actual = observations.get(key(row, forecast.predictedFor));
  if (!Number.isFinite(actual) || actual <= 0) continue;
  matched++;
  error += Math.abs(forecast.predictedPrice - actual) / actual;
  unchanged += Math.abs(row.price - actual) / actual;
}
if (!matched) {
  console.log(JSON.stringify({matched, predictions, forecastMAPE: null, unchangedMAPE: null,
    reason: "No matching next-week observations for the same product and unit"}));
  process.exit(0);
}
console.log(JSON.stringify({
  matched, predictions,
  forecastMAPE: Number((100 * error / matched).toFixed(2)),
  unchangedMAPE: Number((100 * unchanged / matched).toFixed(2)),
}));
