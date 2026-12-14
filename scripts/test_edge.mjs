import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const facts = { title: "장보기", summary: "양파 1kg이 2,300원이에요.", actions: ["할인 조건을 확인하세요."], dataAsOf: "2026-12-01" };
const png = fs.readFileSync(new URL("../tests/fixtures/onion-1kg.png", import.meta.url)).toString("base64");
const payloads = {
  "purchase-advice": { provider: "openai", facts },
  "read-price-tag": { provider: "openai", imageBase64: png, mimeType: "image/png" },
};
const tip = "포장마다 중량이 다를 수 있으니 같은 무게로 비교해 보세요.";
function completion(output) {
  return { status: "completed", output: [
    { type: "reasoning" },
    { type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(output) }] },
  ] };
}

function transpile(path) {
  const source = fs.readFileSync(new URL("../supabase/functions/" + path, import.meta.url), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
}
const common = transpile("_shared/openai.ts");
const handlers = Object.fromEntries(Object.keys(payloads).map(name => [name, transpile(name + "/index.ts")]));

// Run the real Deno entry points with a mock auth server and Responses API.
function handler(name, { user = 200, key = " sk-mock ", output, status = 200, anonymous = false } = {}) {
  const env = { SUPABASE_URL: "https://example.test", SUPABASE_ANON_KEY: "public", OPENAI_API_KEY: key };
  let serve;
  const calls = [], logs = [], shared = {};
  const fakeFetch = async (url, init) => {
    if (url === env.SUPABASE_URL + "/auth/v1/user") {
      assert.equal(init.headers.Authorization, "Bearer demo");
      return Response.json({ id: "fixture", is_anonymous: anonymous }, { status: user });
    }
    calls.push({ url, init, body: JSON.parse(init.body) });
    if (output instanceof Error) throw output;
    return Response.json(output ?? completion({ tip }), { status });
  };
  Function("Deno", "fetch", "exports", "console", common)({
    env: { get: k => env[k] }, serve: fn => { serve = fn; },
  }, fakeFetch, shared, { error: (...parts) => logs.push(parts), info: (...parts) => logs.push(parts) });
  Function("require", "exports", handlers[name])(path => {
    assert.equal(path, "../_shared/openai.ts");
    return shared;
  }, {});
  return {
    calls, logs,
    post: (data = payloads[name], signedIn = true, method = "POST") => serve(new Request("https://example.test", {
      method, headers: signedIn ? { Authorization: "Bearer demo" } : {},
      body: method === "POST" ? JSON.stringify(data) : undefined,
    })),
  };
}

for (const name of Object.keys(payloads)) {
  test(name + " requires a session, OpenAI opt-in, secret and valid input", async () => {
    const {provider: _provider, ...legacy} = payloads[name];
    for (const [settings, signedIn, status, body] of [
      [{}, false, 401], [{ user: 401 }, true, 401], [{ user: 503 }, true, 503],
      [{ anonymous: true }, true, 401], [{ key: " " }, true, 503],
      [{}, true, 400, legacy], [{}, true, 400, {provider:"openai"}],
    ]) {
      const api = handler(name, settings);
      assert.equal((await api.post(body, signedIn)).status, status);
      assert.equal(api.calls.length, 0);
    }
    const api = handler(name);
    assert.equal((await api.post({}, false, "OPTIONS")).status, 200);
    assert.equal((await api.post({}, false, "GET")).status, 405);
    assert.equal(api.calls.length, 0);
  });
  test(name + " redacts upstream errors and never retries automatically", async () => {
    for (const [status, code, label] of [[429, "insufficient_quota","insufficient_quota"], [401,"private","unknown"]]) {
      const api = handler(name, { status, output: {error:{message:"private",code}} });
      const response = await api.post();
      assert.equal(response.status, 502);
      assert.doesNotMatch(await response.text(), /private|mock/);
      assert.deepEqual(api.logs, [["OpenAI request failed", status, label]]);
      assert.equal(api.calls.length, 1);
    }
    for (const [reason, label] of [["dns private", "dns"], ["private", "network"], ["Timed out", "timeout"]]) {
      const api = handler(name, { output: new Error(reason) });
      assert.equal((await api.post()).status, label === "timeout" ? 504 : 502);
      assert.equal(api.logs.at(-1).at(-1), label);
      assert.doesNotMatch(JSON.stringify(api.logs), /private/);
    }
  });
  test(name + " checks the local header format without contacting OpenAI or revealing credentials", async () => {
    for (const key of ["sk-mock\nprivate", "private", "sk-테스트private"]) {
      const api = handler(name, { key });
      const preflight = await api.post({}, false, "OPTIONS");
      assert.equal(await preflight.text(), "ok");
      assert.equal((await api.post()).status, 503);
      assert.doesNotMatch(JSON.stringify(api.logs), /mock|테스트|private/);
      assert.equal(api.calls.length, 0);
    }
  });
  test(name + " rejects refusal, incomplete and malformed results", async () => {
    for (const output of [{...completion({tip}),status:"incomplete"}, {},
      {status:"completed",output:[{type:"message",role:"assistant",content:[{type:"refusal"}]}]},
      {status:"completed",output:[{type:"message",role:"assistant",content:[{type:"output_text",text:"{"}]}]}]) {
      assert.equal((await handler(name,{output}).post()).status, 502);
    }
  });
}

function checkRequest(api) {
  assert.equal(api.calls.length, 1);
  const [{url, init, body}] = api.calls;
  assert.equal(url, "https://api.openai.com/v1/responses");
  assert.deepEqual(init.headers, { Authorization:"Bearer sk-mock", "Content-Type":"application/json" });
  assert.equal(init.redirect, "error");
  assert.equal(body.store, false);
  assert.equal(body.text.format.type, "json_schema");
  assert.equal(body.text.format.strict, true);
  assert.equal(body.text.format.schema.additionalProperties, false);
  assert.doesNotMatch(init.body, /demo|private|mock/);
  return body.input[0].content;
}

test("AI adds a Korean tip without changing prices, dates or fixed shopping conditions", async () => {
  const api = handler("purchase-advice");
  const reply = await api.post({ provider:"openai", facts:{...facts,email:"private"} });
  assert.deepEqual(await reply.json(), { provider:"openai", advice:{
    title:facts.title, summary:facts.summary, actions:[tip,...facts.actions],
  } });
  assert.deepEqual(JSON.parse(checkRequest(api)[0].text), facts);
  for (const invalid of ["", "9,999원에 사세요.", "private", "https://example.test/특가"]) {
    assert.equal((await handler("purchase-advice",{output:completion({tip:invalid})}).post()).status, 502);
  }
  const bad = handler("purchase-advice");
  assert.equal((await bad.post({provider:"openai",facts:{...facts,summary:"a".repeat(2001)}})).status,400);
  assert.equal(bad.calls.length,0);
});

test("tag handles PNG input, rejects incompatible formats and normalizes output", async () => {
  const api = handler("read-price-tag",{output:completion({name:" 양파 ",price:2300,amount:1,unit:"kg"})});
  for (const extra of [{mimeType:"text/plain"},{mimeType:"image/jpeg"},{imageBase64:"abc"},{imageBase64:"a".repeat(5600001)}]) {
    const response = await api.post({...payloads["read-price-tag"],...extra});
    assert.ok([400,413].includes(response.status));
  }
  assert.equal(api.calls.length,0);
  const reply = await api.post();
  assert.deepEqual(await reply.json(),{provider:"openai",reading:{name:"양파",price:2300,amount:1,unit:"kg"}});
  assert.equal(checkRequest(api)[1].image_url, "data:image/png;base64," + png);
  const bad = handler("read-price-tag",{output:completion({name:" ",price:-1,amount:0,unit:"box"})});
  const res = await bad.post({provider:"openai",imageBase64:"/9j/2Q=="});
  assert.deepEqual((await res.json()).reading,{name:null,price:null,amount:null,unit:null});
  assert.equal(checkRequest(bad)[1].image_url,"data:image/jpeg;base64,/9j/2Q==");
});

const basket = {
  budget:40000, priority:"balanced", horizon:"today", visitLimit:1, extraStop:2000,
  total:44196, baseline:44249, visits:1, missing:0, unassigned:2,
  options:[{visits:1,total:44196}],
  items:[
    {name:"사과",quantity:2,unit:"10개",price:18202,average:18202,surveyed:"2026-12-01",source:"average",action:"현장 가격 확인",forecast:null},
    {name:"감귤",quantity:1,unit:"10개",price:3642,average:3642,surveyed:"2026-12-01",source:"average",action:"현장 가격 확인",forecast:null},
    {name:"신라면(5개입)",quantity:1,unit:null,price:4150,average:4203,surveyed:"2026-11-20",source:"store",action:"가격 확인",forecast:null},
  ],
  actions:["사과 10개당 16,104원 이하인지 확인하세요.","신라면의 할인 조건을 확인하세요."],
};
test("basket strategy keeps numeric decisions local and forwards allowlisted fields only",async()=>{
  const answer={index:0,guidance:"예산을 맞추려면 비중이 큰 사과 가격부터 확인해 보세요."};
  const api=handler("purchase-advice",{output:completion(answer)});
  const reply=await api.post({provider:"openai",basket:{...basket,email:"private",
    items:basket.items.map(i=>({...i,store:"private"}))}});
  assert.equal(reply.status,200);
  assert.deepEqual(await reply.json(),{provider:"openai",strategy:answer});
  const prompt=JSON.parse(checkRequest(api)[0].text);
  assert.deepEqual(prompt.items,basket.items);
  assert.equal(prompt.total,44196);
  assert.equal(prompt.options[0].visits,1);
  assert.equal(api.calls[0].body.text.format.name,"basket_strategy");
});
test("invalid totals, unknown actions and invented price advice cannot become AI recommendations",async()=>{
  const api=handler("purchase-advice");
  for(const invalid of [{items:[]},{missing:1},{budget:-1},{visits:2},{baseline:1},{total:43000},
    {items:Array(26).fill(basket.items[0])},{priority:"other"},{items:[{name:"a"}]}]){
    assert.equal((await api.post({provider:"openai",basket:{...basket,...invalid}})).status,400);
  }
  assert.equal(api.calls.length,0);
  for(const value of [{index:9,guidance:"할인 확인"},{index:0,guidance:"900원 절약"},{index:0,guidance:"구매 보장"}]){
    const worker=handler("purchase-advice",{output:completion(value)});
    assert.equal((await worker.post({provider:"openai",basket})).status,502);
  }
});
