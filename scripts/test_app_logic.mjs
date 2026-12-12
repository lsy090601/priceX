import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import { test } from "node:test";

// Run the app's TS logic without a native runtime or a live database.
function load(path, deps = {}) {
  const source = fs.readFileSync(new URL("../src/features/" + path + ".ts", import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  Function("require", "exports", output)(name => {
    if (!Object.hasOwn(deps, name)) throw new Error("Missing mock: " + name);
    return deps[name];
  }, exports);
  return exports;
}
const { forecastProduce, koreanDate } = load("forecast/produce-forecast");
const row = { inspected_at: "2026-12-28", price: 1000, price_1w_ago: 900, price_1m_ago: 800 };
test("fresh produce forecast handles KST, rounding and year changes", () => {
  assert.equal(koreanDate(Date.parse("2026-12-31T15:00:00Z")), "2027-01-01");
  const forecast = forecastProduce(row, "2026-12-29");
  assert.equal(forecast.predictedFor, "2027-01-04");
  assert.equal(forecast.predictedPrice, 1042);
  assert.equal(forecast.direction, "up");
  assert.equal(forecastProduce({ ...row, price_1w_ago: 10 }, row.inspected_at).predictedPrice, 1100);
  assert.equal(forecastProduce({ ...row, price_1w_ago: 3000 }, row.inspected_at).predictedPrice, 900);
});
test("do not forecast with old, missing or invalid inputs", () => {
  for (const date of ["2027-01-04", "2026-12-27", "bad"]) assert.equal(forecastProduce(row, date), null);
  for (const price of [null, 0, -1, NaN]) {
    assert.equal(forecastProduce({ ...row, price_1m_ago: price }, row.inspected_at), null);
  }
});
test("mixed basket totals exclude missing offers and respect quantities", () => {
  const { computePlan } = load("cart/plan", {
    "@/features/product/product-service": {},
    "@/features/product/store-type": load("product/store-type"),
  });
  const sources = [
    { item: {id: 1, kind: "produce", quantity: 2}, detail: {price: 1200} },
    { item: {id: 2, kind: "packaged", quantity: 3}, detail: {price: 1000, offers: [
      {storeType: "market", storeName: "시장", price: 700},
      {storeType: "mart", storeName: "마트", price: 1100},
    ]} },
    { item: {id: 3, kind: "packaged", quantity: 1}, detail: null },
  ];
  assert.equal(computePlan(sources, "any").total, 4500);
  assert.equal(computePlan(sources, "any").savings, 900);
  assert.equal(computePlan(sources, "mart").total, 5700);
  assert.equal(computePlan(sources, "convenience").total, 2400);
});
test("advice uses Gemini only on a valid response", async () => {
  const facts = {title:"장보기", summary:"계산 결과", actions:[], assessments:[], dataAsOf:null};
  for (const [reply, expected] of [[null,"rules"],[{},"rules"],[facts,"gemini"]]) {
    const { explainAdvice } = load("advice/ai-advice-service", {
      "./purchase-advice": {},
      "@/lib/supabase/client": { requireSupabase: () => ({functions: {invoke: async () => {
        if (!reply) throw Error("offline");
        return {data:{advice:reply}};
      }}}) },
    });
    assert.equal((await explainAdvice(facts)).source, expected);
  }
});
test("price tag readings reject unknown units and unrealistic amounts", () => {
  const { normalizeReading } = load("field-price/price-tag-service", {
    "@/lib/supabase/client": {}, "./units": load("field-price/units"),
  });
  assert.deepEqual(normalizeReading({name:" 양파 ", amount:1.5, unit:"kg", price:2300}),
    {name:"양파", amount:1.5, unit:"kg", price:2300});
  assert.deepEqual(normalizeReading({name:" ", price:-1, amount:Infinity, unit:"?"}),
    {name:null, amount:null, unit:null, price:null});
});
