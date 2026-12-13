import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import { test } from "node:test";

// Run the app's TS logic without a native runtime or a live database.
function loadSource(path, deps = {}) {
  const source = fs.readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  Function("require", "exports", output)(name => {
    if (!Object.hasOwn(deps, name)) throw new Error("Missing mock: " + name);
    return deps[name];
  }, exports);
  return exports;
}

function load(path, deps = {}) {
  return loadSource(`features/${path}.ts`, deps);
}

test("produce photos resolve by item name, variety and optional grade", () => {
  const folder = new URL("../assets/images/food/", import.meta.url);
  const photos = fs.readdirSync(folder).filter(file => file.endsWith(".png"));
  const deps = Object.fromEntries(photos.map(file => [`../../../assets/images/food/${file}`, file]));
  const { getProduceImage } = load("produce/produce-images", deps);
  for (const file of photos) {
    assert.equal(getProduceImage(file.slice(0, -4)), file);
  }
  assert.equal(getProduceImage("대파"), "파.png");
  assert.equal(getProduceImage("쪽파"), "쪽파.png");
  assert.equal(getProduceImage("애호박"), "호박.png");
  assert.equal(getProduceImage("쥬키니"), "쥬키니.png");
  assert.equal(getProduceImage(" 고등어 (국산) "), "고등어.png");
  assert.equal(getProduceImage("미등록 품목"), undefined);
});

test("packaged photos match the catalog's exact pack and keep their source", () => {
  const folder = new URL("../assets/images/packaged/", import.meta.url);
  const photos = fs.readdirSync(folder).filter(file => file.endsWith(".jpg"));
  const deps = Object.fromEntries(photos.map(file => [`../../../assets/images/packaged/${file}`, file]));
  const { getProductPhoto } = load("product/product-images", {
    ...deps,
    "@/features/produce/produce-images": { getProduceImage: name => name === "쌀" ? "쌀.png" : undefined },
  });

  assert.equal(getProductPhoto("신라면(5개입)", "packaged").attribution.barcode, "8801043014830");
  assert.equal(getProductPhoto(" 햇반(210g) ", "packaged").source, "hetbahn-210g.jpg");
  assert.equal(getProductPhoto("햇반(3개입)", "packaged").source, "hetbahn-210g-3.jpg");
  assert.equal(getProductPhoto("햇반 컵반 미역국밥(167g)", "packaged").attribution.barcode, "8801007403267");
  assert.equal(getProductPhoto("삼다수(500ml)", "packaged").source, "samdasoo-500ml.jpg");
  assert.equal(getProductPhoto("농심 신라면 큰사발면(114g)", "packaged"), undefined);
  assert.equal(getProductPhoto("햇반(6개입)", "packaged"), undefined);
  assert.equal(getProductPhoto("삼다수(2L)", "packaged").source, "samdasoo-2l.jpg");
  assert.equal(getProductPhoto("삼다수(500ml*20개)", "packaged"), undefined);
  assert.equal(getProductPhoto("쌀", "packaged"), undefined);
  assert.equal(getProductPhoto("쌀", "produce").source, "쌀.png");
});

const { forecastProduce, koreanDate, produceSurveyAge } = load("forecast/produce-forecast");
const validation = load("auth/validation");
const redirect = load("auth/redirect", { "expo-linking": { createURL: path => "pricex://" + path } });
function withAuth(auth) {
  return load("auth/auth-service", {
    "./validation": validation, "./redirect": redirect,
    "@/lib/supabase/client": { requireSupabase: () => ({ auth }) },
  });
}
test("email sign-in normalizes email only and propagates login failures", async () => {
  const session = { user: { id: "demo" } };
  const api = withAuth({ signInWithPassword: async input => {
    assert.equal(input.email, "demo@example.test");
    return input.password === " Abcd1234 " ? { data: { session } } : { error: Error("invalid credentials") };
  }});
  assert.equal(await api.signInWithEmail(" Demo@Example.test ", " Abcd1234 "), session);
  await assert.rejects(api.signInWithEmail("demo@example.test", "other"), /invalid credentials/);
});
test("email signup and confirmation resend use the app callback", async () => {
  const calls = [];
  const api = withAuth({
    signUp: async input => {
      calls.push(input);
      return { data: { user: { identities: [{}] }, session: null } };
    },
    resend: async input => { calls.push(input); return {}; },
  });
  const email = "demo@example.test";
  const password = "Demo1234";
  const options = { emailRedirectTo: "pricex://auth/callback" };
  assert.deepEqual(await api.signUpWithEmail(" Demo@Example.test ", password), {
    kind: "confirmationRequired", email,
  });
  await api.resendSignupEmail(email);
  assert.deepEqual(calls, [{ email, password, options }, { type: "signup", email, options }]);
});
test("reset request, link exchange, and password update stay on the same account", async () => {
  const calls = [];
  const user = { id: "demo" };
  const api = withAuth({
    resetPasswordForEmail: async (...args) => { calls.push(args); return {}; },
    exchangeCodeForSession: async code => code === "sample" ? { data: { session: { user } } } : { error: Error() },
    getUser: async () => ({ data: { user } }),
    updateUser: async input => { calls.push(input); return {}; },
  });
  await api.requestPasswordReset(" Demo@Example.test ");
  assert.equal(redirect.getAuthRedirectUrl(), "pricex://auth/callback");
  assert.deepEqual(calls[0], ["demo@example.test", { redirectTo: "pricex://auth/reset" }]);
  await assert.rejects(api.verifyResetCode("expired"));
  await assert.rejects(api.verifyResetCode(""));
  await assert.rejects(api.updateResetPassword("other", "sample123"));
  assert.equal(calls.length, 1);
  const id = await api.verifyResetCode("sample");
  await api.updateResetPassword(id, "sample123");
  assert.deepEqual(calls[1], { password: "sample123" });
});
test("invalid email, short or mismatched passwords and delivery errors", async () => {
  assert.ok(validation.validateEmail("bad@"));
  for (const value of ["x1", "12345678", "abcdefgh"]) assert.ok(validation.validateNewPassword(value));
  assert.ok(validation.validatePasswordConfirm("abcde123", "abcde124"));
  assert.equal(validation.validateNewPassword("abcde123"), undefined);
  const api = withAuth({ resetPasswordForEmail: async () => ({ error: Error("rate limit") }) });
  await assert.rejects(api.requestPasswordReset("demo@example.test"), /rate limit/);
});
const row = { inspected_at: "2026-12-28", price: 1000, price_1w_ago: 900, price_1m_ago: 800 };
test("fresh produce forecast handles KST, rounding and year changes", () => {
  assert.equal(koreanDate(Date.parse("2026-12-31T15:00:00Z")), "2027-01-01");
  const forecast = forecastProduce(row, "2026-12-29");
  assert.equal(forecast.predictedFor, "2027-01-04");
  assert.equal(forecast.predictedPrice, 1024);
  assert.equal(forecast.direction, "up");
  assert.equal(forecastProduce({ ...row, price_1w_ago: 10 }, row.inspected_at).predictedPrice, 1050);
  assert.equal(forecastProduce({ ...row, price_1w_ago: 3000 }, row.inspected_at).predictedPrice, 950);
});
test("do not forecast with old, missing or invalid inputs", () => {
  assert.equal(produceSurveyAge(row.inspected_at, "2027-01-03"), 6);
  assert.equal(produceSurveyAge(row.inspected_at, "2027-01-04"), 7);
  assert.equal(produceSurveyAge(row.inspected_at, "2026-12-27"), null);
  for (const date of ["2027-01-04", "2026-12-27", "bad"]) assert.equal(forecastProduce(row, date), null);
  for (const price of [null, 0, -1, NaN]) {
    assert.equal(forecastProduce({ ...row, price_1m_ago: price }, row.inspected_at), null);
  }
});

test("cart stops at 99 on screen and in storage", () => {
  const item = { id: 1, kind: "produce", productName: "양파", quantity: 98, checked: false };
  let items = [item];
  let persisted = null;
  let stateCalls = 0;
  const cart = load("cart/cart-service", {
    "@/lib/supabase/client": { requireSupabase: () => ({ from: () => ({
      update: patch => ({ eq: () => { persisted = patch.quantity; return { error: null }; } }),
    }) }) },
  });
  const node = (type, props) => ({ type, props });
  const { default: CartScreen } = loadSource("app/(app)/cart.tsx", {
    "react": {
      useCallback: callback => callback,
      useState: initial => stateCalls++ === 0 ? [items, update => { items = update(items); }] : [initial, () => {}],
    },
    "react/jsx-runtime": { jsx: node, jsxs: node },
    "react-native": { StyleSheet: { create: styles => styles } },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 0 }) },
    "expo-router": { useFocusEffect: () => {} },
    "expo-image": {},
    "@/constants/theme": { Colors: {}, FontFamily: {} },
    "@/components/product-thumb": {},
    "@/components/screen-header": {},
    "@/components/tab-bar": {},
    "@/features/cart/cart-service": cart,
    "@/hooks/use-submit-guard": { useSubmitGuard: () => ({ submitting: false, run: task => task() }) },
    "../../../assets/images/cart/trash.svg": {},
    "../../../assets/images/cart/plus.svg": {},
  });
  function nodes(value) {
    if (Array.isArray(value)) return value.flatMap(nodes);
    return value?.props ? [value, ...nodes(value.props.children)] : [];
  }
  function increaseButton() {
    stateCalls = 0;
    return nodes(CartScreen()).find(({ props }) => props.accessibilityLabel === "수량 늘리기").props;
  }

  increaseButton().onPress();
  assert.equal(items[0].quantity, 99);
  assert.equal(persisted, 99);
  const button = increaseButton();
  assert.equal(button.disabled, true);
  persisted = null;
  button.onPress();
  assert.equal(items[0].quantity, 99);
  assert.equal(persisted, null);
});

test("checklist submits priced lines in one replacement call", async () => {
  const calls = [];
  const { saveChecklistFromPlan } = load("checklist/checklist-service", {
    "@/lib/supabase/client": { requireSupabase: () => ({
      rpc: async (...args) => { calls.push(args); return { error: null }; },
    }) },
  });
  const line = {kind: "produce", productName: "양파", quantity: 2, unitPrice: 1000,
    storeName: null, averagePrice: 1000, unitLabel: "1kg"};
  const unpriced = { ...line, unitPrice: null };
  await assert.rejects(saveChecklistFromPlan([unpriced]));
  await saveChecklistFromPlan([line, unpriced]);
  assert.deepEqual(calls, [["replace_shopping_list", {items: [{
    kind: "produce", product_name: "양파", quantity: 2, store_name: null,
    unit_price: 1000, average_price: 1000, unit_label: "1kg",
  }]}]]);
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
test("advice preserves totals and falls back on missing or mismatched responses", async () => {
  const facts = {title:"장보기", summary:"계산 결과", actions:[], assessments:[], dataAsOf:null};
  const valid = { ...facts, actions:["매장 할인 조건을 확인하세요."] };
  for (const [reply, expected] of [[null,"rules"],[{},"rules"],[facts,"rules"],
    [{...valid,summary:"잘못된 금액"},"rules"],[valid,"openai"]]) {
    const { explainAdvice } = load("advice/ai-advice-service", {
      "./purchase-advice": {},
      "@/lib/supabase/client": { requireSupabase: () => ({functions: {invoke: async (name, { body }) => {
        assert.equal(name, "purchase-advice");
        assert.equal(body.provider, "openai");
        assert.ok(!("assessments" in body.facts));
        if (!reply) throw Error("offline");
        return {data:{provider:"openai", advice:reply}};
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
  assert.equal(normalizeReading({price:0.4}).price, null);
});

test("field price compares additional ingredients using the same selling unit", async () => {
  const rows = {
    "새송이버섯": {
      item_name: "새송이버섯", variety_name: "새송이버섯", grade_name: "상품",
      unit: "g", unit_size: 100, price: 1200, inspected_at: "2026-12-01",
    },
    "고등어": {
      item_name: "고등어", variety_name: "국산(신선 냉장)", grade_name: "大",
      unit: "마리", unit_size: 1, price: 4000, inspected_at: "2026-12-01",
    },
  };
  const { analyzeFieldPrice } = load("field-price/field-price-service", {
    "./units": load("field-price/units"),
    "@/lib/supabase/client": { requireSupabase: () => ({
      rpc: async (name, { search_query }) => {
        assert.equal(name, "search_produce_prices");
        return {data: rows[search_query] ? [rows[search_query]] : []};
      },
    }) },
  });
  const mushroom = await analyzeFieldPrice({productName: "새송이 1kg", amount: 1, unit: "kg", price: 10000});
  assert.equal(mushroom.reference.name, "새송이버섯");
  assert.equal(mushroom.comparison.diffPct, -16.7);

  const fish = {productName: "고등어", amount: 2, unit: "마리", price: 6400};
  const comparable = await analyzeFieldPrice(fish);
  assert.equal(comparable.reference.inspectedAt, "2026-12-01");
  assert.equal(comparable.reference.specification, "국산(신선 냉장) · 大");
  assert.equal(comparable.comparison.diffPct, -20);
  assert.equal((await analyzeFieldPrice({...fish, unit: "손"})).comparison, null);
});
test("camera sends JPEG to read-price-tag and handles unavailable service", async () => {
  let calls = 0;
  const api = load("field-price/price-tag-service", {
    "./units": load("field-price/units"),
    "@/lib/supabase/client": { requireSupabase: () => ({functions:{invoke:async (name, options)=>{
      calls++;
      assert.equal(name, "read-price-tag");
      assert.equal(options.body.mimeType, "image/jpeg");
      assert.equal(options.body.provider, "openai");
      assert.ok(options.signal instanceof AbortSignal);
      return calls === 1 ? {data:{provider:"openai",reading:{name:"감자", price:1200}}} : {error: Error("offline")};
    }}}) },
  });
  await assert.rejects(api.readPriceTag(""));
  await assert.rejects(api.readPriceTag("x".repeat(5600001)));
  assert.equal((await api.readPriceTag("sample")).price, 1200);
  await assert.rejects(api.readPriceTag("sample"), /offline/);
  assert.equal(calls, 2);
});
