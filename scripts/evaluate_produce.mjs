// Input: JSON array of public produce_prices observations, including codes and units.
import fs from "node:fs";
import { forecastProduce } from "../src/features/forecast/produce-forecast.ts";

if (!process.argv[2]) throw new Error("Usage: node scripts/evaluate_produce.mjs data/produce.json [--annual]");
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const key = (r, date) => {
  const fields = [r.item_code, r.variety_code, r.grade_code, r.unit, r.unit_size, date];
  if (fields.some(v => v == null || v === "")) throw new Error("Missing survey identifiers");
  return JSON.stringify(fields);
};
const observations = new Map(rows.map(row => [key(row, row.inspected_at), row.price]));
if (observations.size !== rows.length) throw new Error("Duplicate observations");
// Keep the old rule for comparison on exactly the same observations.
function previousRule({ price, price_1w_ago: week, price_1m_ago: month }) {
  const change = ((price / week - 1) + (price / month - 1) * 7 / 30) / 4;
  return Math.round(price * (1 + Math.max(-0.1, Math.min(change, 0.1))));
}

const annual = process.argv.includes("--annual");
const groups = new Map();
for (const row of rows) {
  const forecast = forecastProduce(row, row.inspected_at);
  if (!forecast) continue;
  // Split by target date so December predictions for January stay in the next year.
  const period = annual ? forecast.predictedFor.slice(0, 4) : "all";
  if (!groups.has(period)) groups.set(period, { predictions: 0, pairs: [] });
  const group = groups.get(period);
  group.predictions++;
  const actual = observations.get(key(row, forecast.predictedFor));
  if (!Number.isFinite(actual) || actual <= 0) continue;
  group.pairs.push({ actual, forecast: forecast.predictedPrice, previous: previousRule(row),
    unchanged: row.price });
}

function metrics({ predictions, pairs }) {
  const matched = pairs.length;
  const result = { matched, predictions };
  for (const method of ["forecast", "previous", "unchanged"]) {
    let error = 0, percentage = 0;
    for (const pair of pairs) {
      const delta = Math.abs(pair[method] - pair.actual);
      error += delta;
      percentage += delta / pair.actual;
    }
    result[method + "MAPE"] = matched ? Number((100 * percentage / matched).toFixed(2)) : null;
    result[method + "MAE"] = matched ? Number((error / matched).toFixed(2)) : null;
  }
  if (!matched) result.reason = "No matching next-week observations for the same product and unit";
  return result;
}

if (annual) {
  if (![...groups.values()].some(group => group.pairs.length)) throw new Error("Empty backtest");
  for (const [year, group] of [...groups].sort()) {
    console.log(JSON.stringify({ year, ...metrics(group) }));
  }
} else {
  console.log(JSON.stringify(metrics(groups.get("all") ?? { predictions: 0, pairs: [] })));
}
