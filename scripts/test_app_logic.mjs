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
  assert.equal(getProduceImage("깐 마늘(국산) (100g)"), "마늘.png");
  assert.equal(getProduceImage("청양 고추 100g"), "고추.png");
  assert.equal(getProduceImage("사과식초"), undefined);
  assert.equal(getProduceImage("미등록 품목"), undefined);
});

function loadPhotos() {
  const deps = {};
  for (const subdir of ["ingredients", "packaged", "food"]) {
    for (const file of fs.readdirSync(new URL("../assets/images/" + subdir + "/", import.meta.url))) {
      if (/\.(jpg|png)$/.test(file)) deps["../../../assets/images/" + subdir + "/" + file] = file;
    }
  }
  return load("product/product-images", {
    ...deps,
    "./catalog-photos.json": JSON.parse(fs.readFileSync(new URL("../src/features/product/catalog-photos.json", import.meta.url))),
    "./ingredient-photos": load("product/ingredient-photos", deps),
    "@/features/produce/produce-images": load("produce/produce-images", deps),
  }).getProductPhoto;
}

test("packaged photos match the catalog's exact pack and keep their source", () => {
  const getProductPhoto = loadPhotos();
  assert.equal(getProductPhoto("신라면(5개입)", "packaged").attribution.barcode, "8801043014830");
  assert.equal(getProductPhoto(" 햇반(210g) ", "packaged").source, "hetbahn-210g.jpg");
  assert.match(getProductPhoto("햇반(3개입)", "packaged").source.uri, /1517536307562\.PNG/);
  assert.equal(getProductPhoto("햇반 컵반 미역국밥(167g)", "packaged").attribution.barcode, "8801007403267");
  assert.equal(getProductPhoto("삼다수(500ml)", "packaged").source, "samdasoo-500ml.jpg");
  assert.equal(getProductPhoto("삼다수(2L)", "packaged").source, "samdasoo-2l.jpg");
  assert.equal(getProductPhoto("신라면 (5 개입)", "packaged").attribution.barcode, "8801043014830");
  assert.equal(getProductPhoto("당근(흙당근, 100g)", "packaged").source, "당근.png");
  assert.equal(getProductPhoto("쌀", "produce").source, "쌀.png");
  for (const name of ["새우깡", "새우깡(90g)", "농심 새우깡 (90 g)"]) {
    assert.equal(new URL(getProductPhoto(name, "packaged").source.uri).searchParams.get("addFileName"), "1517545965239.jpg");
  }
  for (const name of ["농심 매운새우깡(90g)", "새우깡(400g)", "햇반(6개입)", "삼다수(500ml*20개)",
    "미등록 브랜드 버터(450g)", "2080 미확인 제품", "무향 세탁세제", "콩나물(풀무원 국산콩)"]) {
    assert.equal(getProductPhoto(name, "packaged"), undefined, name);
  }
});

test("manufacturer photos preserve pack sizes and give the original source", () => {
  const photo = loadPhotos();
  for (const [grams, file] of [[180, "101_2"], [270, "102_3"], [360, "103_3"]]) {
    const { source, attribution } = photo("서울우유 체다슬라이스치즈(" + grams + "g)", "packaged");
    assert.equal(new URL(source.uri).pathname, "/Product_Data/pimages/v_" + file + ".jpg");
    assert.equal(attribution.manufacturer, "서울우유");
  }
  assert.equal(photo("서울우유 체다슬라이스치즈(200g)", "packaged"), undefined);
  assert.equal(photo("해태 오예스(12개입)", "packaged").attribution.manufacturer, "해태제과");
  const dog = photo("밥이보약 DOG 튼튼한관절(2kg)", "packaged");
  const cat = photo("밥이보약 CAT 걱정없는 헤어볼(2kg)", "packaged");
  assert.notEqual(dog.source.uri, cat.source.uri);
  assert.equal(photo("달콤한 베지밀 비(24팩)", "packaged"), undefined);
  assert.equal(photo("해태 오예스 쿠키앤크림(12개입)", "packaged"), undefined);
});

test("Open Food Facts fallback identifies the precise product and contributor", () => {
  const photo = loadPhotos();
  for (const [name, code, contributor] of [
    ["양조간장 501(500ml)", "8801005152235", "openfoodfacts-contributors"],
    ["백설 쇠고기 다시다(300g)", "8801007240688", "openfoodfacts-contributors"],
    ["오뚜기 옛날 볶음참깨(200g)", "8801045680422", "macrofactor"],
    ["오뚜기 골드 마요네즈(500g)", "8801045141213", "prepperapp"],
    ["오뚜기 고소한 참기름(320ml)", "8801045440408", "kiliweb"],
    ["칸타타 프리미엄 라떼(275ml)", "8801056018948", "foodless"],
    ["델몬트 오렌지(1.5L)", "8801056005481", "municorn-calorie-counter-app"],
    ["매일우유 오리지널(900ml)", "8801121772874", "macrofactor"],
    ["동원 양반 쇠고기죽(287.5g)", "8801047161608", "kiliweb"],
    ["동원 살코기참치(150g)", "8801047111849", "symtux"],
  ]) {
    const { source, attribution } = photo(name, "packaged");
    assert.equal(attribution.barcode, code);
    assert.equal(attribution.contributor, contributor);
    assert.ok(source.uri.replaceAll("/", "").includes(code));
  }
  assert.equal(photo("동원참치 라이트스탠다드(4캔)", "packaged"), undefined);
});

test("each catalog photo resolves to its own file or an exact local pack", () => {
  const getProductPhoto = loadPhotos();
  const catalog = JSON.parse(fs.readFileSync(new URL("../src/features/product/catalog-photos.json", import.meta.url)));
  for (const [name, file] of Object.entries(catalog)) {
    assert.match(file, /^\d+\.(jpg|png)$/i);
    const { attribution, source } = getProductPhoto(name, "packaged");
    if ("barcode" in attribution) continue;
    assert.ok(attribution.catalog);
    const url = new URL(source.uri);
    assert.equal(url.origin, "https://www.price.go.kr");
    assert.equal(url.searchParams.get("addFileName"), file, name);
  }
  const seoul = JSON.parse(fs.readFileSync(new URL("../data/seoul_catalog.json", import.meta.url)));
  for (const {name, kind} of Object.values(seoul)) {
    const photo = getProductPhoto(name, kind);
    if (kind === "packaged" && photo) assert.ok("manufacturer" in photo.attribution || "barcode" in photo.attribution || "catalog" in photo.attribution, name);
  }
});

test("loose food photos retain credits", () => {
  const getProductPhoto = loadPhotos();
  const folder = new URL("../assets/images/ingredients/", import.meta.url);
  const files = fs.readdirSync(folder).filter(file => /\.(jpg|png)$/.test(file));
  const deps = Object.fromEntries(files.map(file => ["../../../assets/images/ingredients/" + file, file]));
  const { ingredientPhotos } = load("product/ingredient-photos", deps);
  assert.ok(ingredientPhotos.length > 0);
  for (const { source, attribution } of ingredientPhotos) {
    assert.ok(fs.statSync(new URL(source, folder)).size > 0);
    assert.ok(attribution.contributor && attribution.license);
    assert.equal(new URL(attribution.file).hostname, "commons.wikimedia.org");
    assert.equal(new URL(attribution.licenseUrl).protocol, "https:");
  }
  assert.equal(getProductPhoto("계란(특란)", "produce").attribution.label, "계란");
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
test("optional signup details are trimmed and sent only as auth metadata", async () => {
  const calls = [];
  const api = withAuth({signUp: async input => {
    calls.push(input.options);
    return { data: { user: { identities: [{}] }, session: null } };
  }});
  await api.signUpWithEmail("demo@example.test", "Demo1234", {displayName:" 가격비교 ", region:"서울"});
  await api.signUpWithEmail("demo@example.test", "Demo1234", {displayName:"   ", region:""});
  assert.deepEqual(calls[0].data, {display_name:"가격비교", region:"서울"});
  assert.equal(Object.hasOwn(calls[1], "data"), false);
  assert.equal(calls[0].emailRedirectTo, calls[1].emailRedirectTo);
});

test("product insight uses survey facts and respects missing or low confidence forecasts", () => {
  const {purchaseTiming} = load("trend/purchase-timing");
  const base = {kind:"produce", name:"사과", unitLabel:"10개", price:18202,
    inspectedAt:"2026-12-10", forecastChart:{}, forecast:{predictedFor:"2026-12-17",
      predictedPrice:17000, direction:"down", confidence:"low"}};
  assert.equal(purchaseTiming({...base, forecast:null}), null);
  assert.equal(purchaseTiming({...base, forecastChart:null}), null);
  assert.equal(purchaseTiming({...base, forecast:{...base.forecast, predictedPrice:0}}), null);
  const weak = purchaseTiming(base);
  assert.match(weak.summary,/18,202원.*17,000원/);
  assert.match(weak.title,/확인/);
  assert.equal(weak.dataAsOf, base.inspectedAt);
  const strong = purchaseTiming({...base, forecast:{...base.forecast, confidence:"high"}});
  assert.equal(strong.title, "12월 17일 무렵");
  assert.ok(strong.actions[0]);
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

test("cart respects the quantity limit and waits for confirmation before clearing", async () => {
  const item = { id: 1, kind: "produce", productName: "양파", quantity: 98, checked: false };
  let items = [item];
  let persisted = null;
  let stateCalls = 0;
  let prompt;
  let removed;
  const cart = load("cart/cart-service", {
    "@/lib/supabase/client": { requireSupabase: () => ({ from: () => ({
      update: patch => ({ eq: () => { persisted = patch.quantity; return { error: null }; } }),
      delete: () => ({ in: (col, ids) => { removed = ids; return { error: null }; } }),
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
    "@/components/ui/app-alert": { useAppAlert: () => (title, message, buttons) => { prompt = buttons; } },
    "@/components/ui/primary-button": {},
    "@/features/cart/cart-service": cart,
    "@/features/cart/conditions": {},
    "@/hooks/use-submit-guard": { useSubmitGuard: () => ({ submitting: false, run: task => task() }) },
    "../../../assets/images/cart/trash.svg": {},
    "../../../assets/images/cart/plus.svg": {},
    "../../../assets/images/cart/done-basket.png": {},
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

  stateCalls = 0;
  const screen = nodes(CartScreen());
  const clear = screen.find(({ props }) => props.accessibilityRole === "button" &&
    props.children?.props?.children === "전체 삭제");
  assert.ok(screen.some(({ props }) => props.accessibilityLabel === "수량 줄이기"));
  clear.props.onPress();
  prompt.find(b => b.style === "cancel").onPress?.();
  assert.equal(items.length, 1);
  assert.equal(removed, undefined);
  clear.props.onPress();
  prompt.find(b => b.style === "destructive").onPress();
  assert.deepEqual(removed, [1]);
  assert.deepEqual(items, []);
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
  assert.equal(mushroom.comparison.referenceTotal, 12000);

  const fish = {productName: "고등어", amount: 2, unit: "마리", price: 6400};
  const comparable = await analyzeFieldPrice(fish);
  assert.equal(comparable.reference.inspectedAt, "2026-12-01");
  assert.equal(comparable.reference.specification, "국산(신선 냉장) · 大");
  assert.equal(comparable.comparison.diffPct, -20);
  assert.equal(comparable.comparison.referenceTotal, 8000);
  assert.equal((await analyzeFieldPrice({...fish, unit: "손"})).comparison, null);
});

test("unit price wording uses one counter and scales grams and millilitres consistently", () => {
  const { unitPriceSummary } = load("field-price/units");
  assert.equal(unitPriceSummary("개", 1590, 1820.2), "1개당 1,590원으로 평균보다 230원 저렴해요.");
  assert.equal(unitPriceSummary("포기", 3000, 3000), "1포기당 3,000원으로 평균과 같아요.");
  assert.equal(unitPriceSummary("마리", 3200, 4000), "1마리당 3,200원으로 평균보다 800원 저렴해요.");
  assert.equal(unitPriceSummary("g", 10, 12), "100g당 1,000원으로 평균보다 200원 저렴해요.");
  assert.equal(unitPriceSummary("ml", 2.3, 2), "100ml당 230원으로 평균보다 30원 비싸요.");
});

test("invalid field prices are rejected before storage and a failed price lookup is retryable", async () => {
  let writes = 0;
  const { saveFieldPrice, fieldPriceProblem, analyzeFieldPrice } = load("field-price/field-price-service", {
    "./units": load("field-price/units"),
    "@/lib/supabase/client": { requireSupabase: () => ({
      from: () => ({ insert: async () => { writes++; return { error: null }; } }),
      rpc: async () => ({ error: new Error("offline") }),
    }) },
  });
  const valid = { productName: "사과", price: 15900, amount: 10, unit: "개" };
  for (const patch of [{ productName: " " }, { amount: 0 }, { amount: 100001 }, { price: 10000001 },
    { price: Infinity }, { amount: NaN }, { unit: "상자" }]) {
    const entry = { ...valid, ...patch };
    assert.ok(fieldPriceProblem(entry));
    await assert.rejects(saveFieldPrice(entry));
  }
  assert.equal(writes, 0);
  await saveFieldPrice(valid);
  await assert.rejects(analyzeFieldPrice(valid), /offline/);
  assert.equal(writes, 1);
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

// Price strategy and public survey regression fixtures.
const storeTypes = load("product/store-type");
const userLocations = load("product/locations", {
  "../../../data/seoul_locations.json": JSON.parse(fs.readFileSync(new URL("../data/seoul_locations.json", import.meta.url))),
});
const planModule = load("cart/plan", {
  "@/features/product/product-service": {}, "@/features/product/store-type": storeTypes,
});
const forecastHelper = load("forecast/produce-forecast");
const planner = load("cart/strategies", {
  "@/features/product/store-type": storeTypes, "@/features/product/locations": userLocations,
  "@/features/forecast/produce-forecast": forecastHelper, "./plan": planModule,
});
const seoulBundle = JSON.parse(fs.readFileSync(new URL("../data/seoul_retail.json", import.meta.url)));
const seoulPublic = load("product/seoul", {
  "../../../data/seoul_catalog.json": JSON.parse(fs.readFileSync(new URL("../data/seoul_catalog.json", import.meta.url))),
  "../../../data/seoul_retail.json": seoulBundle,
  "@/features/forecast/produce-forecast": forecastHelper, "@/lib/supabase/client": {},
});
const day = "2026-12-14";
const { defaults, recommend, localKey, budgetFocus } = planner;
const planFor = (rows, choices = {}, field = {}) => recommend(rows, { ...defaults, ...choices }, field, day);
function fixtureProduct(id, productName, price, prices, quantity=1) {
  const kind = prices ? "packaged" : "produce";
  const offers = (prices || []).flatMap((v,i) => v ? [{
    storeName: "매장" + i, price:v, storeType: i === 0 ? "market" : "mart",
  }] : []);
  return {item:{ id, kind, productName, quantity }, detail:{ price, kind, unitLabel:prices ? null : "10개",
    offers, inspectedAt:prices ? "2026-11-20" : "2026-12-01" }, local:null};
}
const original = [
  fixtureProduct(1, "사과", 18202, null, 2),
  fixtureProduct(2, "감귤", 3642, null),
  fixtureProduct(3, "신라면(5개입)", 4203, [4150,4256]),
];

test("the original cart has one store price and a 53 won average gap, not travel savings", () => {
  const result = planFor(original);
  assert.deepEqual([result.best.total,result.best.baseline,result.best.savings],[44196,44249,53]);
  assert.deepEqual([result.options.length,result.compared,result.unassigned],[1,1,2]);
  const target = budgetFocus(result.best,40000);
  assert.deepEqual([target.line.productName,target.limit,target.share],["사과",16104,82]);
  const updated = planFor(original,{ budget:40000 },{[localKey(target.line)]:15900});
  assert.equal(updated.best.total,39592);
  assert.equal(updated.best.lines[0].status,"field");
  assert.equal(budgetFocus(updated.best,40000),null);
  assert.equal(budgetFocus(result.best,1000).limit,null);
});

test("rank all one and two store plans against the same basket and enforce limits", () => {
  const rows = [fixtureProduct(1,"A",5000,[2000,4000,6000],2),
    fixtureProduct(2,"B",5000,[7000,1000,6500]),fixtureProduct(3,"C",4000,[6000,2100,1000])];
  const result=planFor(rows);
  assert.deepEqual(result.options.map(p=>[p.visits,p.total]),[[1,11100],[2,7100],[3,6000]]);
  assert.equal(result.best.total,7100);
  assert.equal(planFor(rows,{priority:"price"}).best.total,6000);
  assert.equal(planFor(rows,{priority:"simple"}).best.total,11100);
  assert.equal(planFor(rows,{limit:1}).best.total,11100);
  assert.equal(planFor(rows,{limit:2,priority:"price"}).best.total,7100);
  assert.equal(planFor(rows,{limit:2,priority:"simple",budget:8000}).best.total,7100);
  assert.equal(planFor(rows,{budget:6100}).best.total,6000);
  assert.equal(planFor(rows,{threshold:5000}).best.visits,1);
  assert.equal(planFor(rows,{store:"매장1"}).best.total,11100);
  assert.equal(planFor(rows,{type:"market"}).best.total,17000);
});

test("missing prices, non-overlapping stores, expired surveys and equal minima stay honest", () => {
  const rows = [fixtureProduct(1,"a",1000,[1000,null]),fixtureProduct(2,"b",2000,[null,2000])];
  assert.equal(planFor(rows,{limit:1}).best,null);
  assert.equal(planFor(rows,{limit:2}).best.total,3000);
  const partial=planFor(rows,{type:"market"});
  assert.equal(partial.missing,1);
  assert.equal(budgetFocus(partial.best,300),null);
  const old = fixtureProduct(4,"망고",2500,null);
  old.detail.inspectedAt = "2025-09-01";
  assert.equal(planFor([old]).checked,0);
  assert.equal(planFor([fixtureProduct(1,"a",1500,[1000,1000]),rows[1]]).best.visits,1);
  assert.equal(planFor(original,{type:"convenience"}).missing,1);
});

test("compare optimizer with a brute force oracle on varying prices, gaps and quantities", () => {
  let seed = 14;
  const random = () => (seed = (seed*48271) % 2147483647);
  for(let j=0;j<100;j++){
    const basket=Array.from({length:5},(_,i)=>fixtureProduct(i,String(i),5,
      Array.from({length:6},(_,s)=>s===i ? 5 : random()%9),random()%4+1));
    const candidates=Array.from({length:6},(_,i)=>"매장"+i);
    const cost = names => basket.reduce((n, r) => n+r.item.quantity*Math.min(...r.detail.offers
      .filter(o=>names.includes(o.storeName)).map(o=>o.price)),0);
    const opt = limit => planFor(basket,{limit,priority:"price"}).best?.total ?? Infinity;
    assert.equal(opt(1),Math.min(...candidates.map(n=>cost([n]))));
    assert.equal(opt(2),Math.min(...candidates.flatMap(a=>candidates.map(b=>cost([a,b])))));
    assert.equal(opt(0),cost(candidates));
  }
});

test("store search and comparison agree on branch names with spaces and parentheses", () => {
  const branch = "도봉구 이마트(창동점)";
  assert.deepEqual(userLocations.searchAnchors("도봉구", "이마트 창동점"), [branch]);
  assert.deepEqual(userLocations.searchAnchors("서울", "이마트（창동점）"), [branch]);
  assert.deepEqual(userLocations.searchAnchors("강동구", "창동점"), []);
  assert.ok(userLocations.searchAnchors("도봉구", "창동").length > 1);
  const row = fixtureProduct(1, "신라면(5개입)", 4203, [4150]);
  row.local = { ...row.detail, region: "seoul", inspectedAt: day,
    offers: [{ storeName: branch, district: "도봉구", storeType: "mart", price: 4150 }] };
  const prefs = { district: "도봉구", anchor: branch, radius: 1000, store: "양재점， 이마트 창동점" };
  assert.deepEqual(planFor([row], prefs).best.stores, [branch]);
  assert.equal(planFor([row], { ...prefs, store: "양재점" }).checked, 0);
});

test("the same local cart moves from one store to two only when the smaller budget needs it", () => {
  const market = "도봉구 창동골목시장", mart = "도봉구 이마트(창동점)";
  const items = original.map(({ item }, i) => ({
    item, detail: null, local: {
      kind: item.kind, region: "seoul", inspectedAt: day, price: [18202,3642,4203][i],
      offers: [
        { storeName: market, district: "도봉구", storeType: "market", price: [8330,2500,4800][i] },
        { storeName: mart, district: "도봉구", storeType: "mart", price: [14000,4000,4150][i] },
      ],
    },
  }));
  const pref = { district: "도봉구", anchor: market, radius: 5000, store: "창동골목시장, 이마트 창동점" };
  const single = planFor(items, { ...pref, budget: 24000 }).best;
  assert.deepEqual([single.visits, single.total], [1,23960]);
  const split = planFor(items, { ...pref, budget: 23500 }).best;
  assert.deepEqual([split.visits, split.total], [2,23310]);
  assert.equal(planFor(items, { ...pref, budget: 23500, limit: 1 }).best.total, 23960);
});

test("Seoul snapshot links real comparable packs; district and distance filters exclude unknowns", () => {
  const market = original.map(({item}) => {
    const local=seoulPublic.seoulDetail(seoulBundle,item.kind,item.productName,day);
    assert.ok(local && local.offers.length>50);
    assert.equal(seoulPublic.seoulDetail(seoulBundle,item.kind,item.productName,"2027-02-02"),null);
    return {item,detail:null,local};
  });
  assert.ok(market[0].local.offers.every(o=>o.price%10===0));
  assert.equal(seoulPublic.seoulDetail(seoulBundle,"packaged","신라면(1개입)",day),null);
  const city=planFor(market,{district:"서울"});
  assert.equal(city.compared,3);
  assert.equal(city.missing,0);
  assert.ok(city.options.some(p=>p.visits===1));
  const district=planFor(market,{district:"관악구"});
  assert.ok(district.best.stores.every(name=>name.startsWith("관악구 ")));
  const anchor = market[0].local.offers.find(o=>userLocations.address(o.storeName)).storeName;
  const nearby=planFor(market,{district:"서울",anchor,radius:1000});
  assert.ok(nearby.best.stores.length);
  assert.ok(nearby.best.stores.every(n=>userLocations.distance(anchor,n)<=1000));
  assert.equal(userLocations.distance(anchor,"unknown"),null);
  assert.equal(planFor(market,{district:"서울",anchor:"unknown"}).checked,0);
  console.log("Seoul real survey, prices by visit count",city.options.map(p=>[p.visits,p.total]));
});

test("AI receives item-specific facts and validated choices but no IDs, branches or coordinates", async () => {
  let sent;
  const ai = load("advice/basket-analysis",{
    "@/features/cart/strategies": planner, "@/lib/supabase/client":{requireSupabase:()=>({functions:{invoke:async(_,init)=>{
      sent=init.body;
      return {data:{provider:"openai",strategy:{index:0,guidance:"현장 가격을 비교해 보세요."}}};
    }}})},
  });
  const p={...defaults,budget:40000};
  const result=planFor(original,p);
  const a=ai.describeBasket(result.best,result.options,p);
  assert.match(a.fixed,/16,104/);
  assert.ok((await ai.analyzeBasket(a.facts,new AbortController().signal)).action);
  assert.equal(sent.basket.items[0].name,"사과");
  assert.doesNotMatch(JSON.stringify(sent),/매장0|storeName|address|coordinate|account|userId/);
  const mixed=planFor(original,{type:"market",store:"다른곳"});
  assert.equal(await ai.analyzeBasket(ai.describeBasket(mixed.best,mixed.options,p).facts,new AbortController().signal),null);
});

test("timing respects immediate needs and low confidence", () => {
  const item={kind:"packaged",status:"store",unitPrice:1200,outlook:{direction:"down",confidence:"medium"}};
  assert.match(planner.timing(item,"today"),/오늘/);
  assert.match(planner.timing(item,"flexible"),/재확인/);
  item.outlook.confidence="low";
  assert.match(planner.timing(item,"flexible"),/낮음/);
  assert.match(planner.timing({...item,outlook:null},"week"),/방문/);
});

test("never prefill a different unit, product name or ambiguous multi-pack from a price tag", () => {
  const matches = (name, unitLabel, tagName, amount, unit) => planner.matchesPriceTag(
    {productName:name,unitLabel}, {name:tagName,amount,unit,price:1500});
  assert.equal(matches("사과","10개","사과",10,"개"),true);
  assert.equal(matches("사과","10개","사과",1,"개"),false);
  assert.equal(matches("사과","10개","사",10,"개"),false);
  assert.equal(matches("우유(500ml)",null,"우유",500,"ml"),true);
  assert.equal(matches("우유(1500ml)",null,"우유",500,"ml"),false);
  assert.equal(matches("과자(15g)",null,"과자",5,"g"),false);
  assert.equal(matches("두부(200g 2개입)",null,"두부",200,"g"),false);
  assert.equal(matches("신라면(5개입)",null,"신라면",5,"개"),true);
});

test("field prices restore missing packs without fabricating a comparison or sending partial AI data", async () => {
  const missing = [{item:{ id:9, kind:"packaged", productName:"우유(1L)", quantity:2 }, detail:null, local:null}];
  const before = planFor(missing);
  const key = localKey(before.best.lines[0]);
  const after = planFor(missing,{},{[key]:2300});
  assert.equal(after.checked,1);
  assert.equal(after.best.total,4600);
  assert.equal(after.best.lines[0].averagePrice,null);
  let called=false;
  const service=load("advice/basket-analysis",{
    "@/features/cart/strategies":planner, "@/lib/supabase/client":{requireSupabase(){called=true}},
  });
  const {facts}=service.describeBasket(after.best,after.options,defaults);
  await service.analyzeBasket(facts,new AbortController().signal);
  assert.equal(called,false);
});

test("selected basket snapshot is respected even when forecasts are missing and cart has changed", async () => {
  const {loadBasket} = load("cart/planner-data", {
    "@/features/forecast/produce-forecast":forecastHelper,
    "@/lib/supabase/client": {requireSupabase:()=>({rpc:async()=>{throw Error("offline")}})},
    "@/features/product/seoul": {loadSeoul:async()=>seoulBundle,
      seoulDetail:(round,kind,name)=>seoulPublic.seoulDetail(round,kind,name,day)},
    "./cart-service":{listCart:async()=>{throw Error("must use original selection")}},
    "./plan":{loadPlanSources:async items=>items.map(item=>original.find(src=>item.id===src.item.id))},
  });
  const selected=await loadBasket([original[2].item]);
  assert.equal(selected.length,1);
  assert.equal(selected[0].item.productName,"신라면(5개입)");
  assert.ok(selected[0].local.offers.length > 0);
  assert.equal(planFor(selected).best.total,4150);
});
