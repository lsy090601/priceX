import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import ts from "typescript";

// Exercise the deployed handlers without contacting users or billing Gemini.
function handler(name, { user = 200, key = "mock", output, upstreamError } = {}) {
  const source = fs.readFileSync(new URL("../supabase/functions/" + name + "/index.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const env = { SUPABASE_URL: "https://example.test", SUPABASE_ANON_KEY: "public", GEMINI_API_KEY: key };
  let serve;
  let calls = 0;
  const logs = [];
  const fakeFetch = async (url, init) => {
    if (url === env.SUPABASE_URL + "/auth/v1/user") {
      assert.equal(init.headers.Authorization, "Bearer demo");
      return new Response("{}", { status: user });
    }
    calls++;
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    assert.equal(init.headers["x-goog-api-key"], "mock");
    assert.equal(init.headers.Authorization, undefined);
    if (upstreamError) return Response.json({ error: upstreamError }, { status: 403 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] });
  };
  Function("Deno", "fetch", "exports", "console", js)({
    env: { get: name => env[name] }, serve: fn => { serve = fn; },
  }, fakeFetch, {}, { error: (...parts) => logs.push(parts) });
  return {
    logs,
    post: (data, signedIn = true) => serve(new Request("https://example.test", {
      method: "POST", headers: signedIn ? { Authorization: "Bearer demo" } : {},
      body: JSON.stringify(data),
    })),
    calls: () => calls,
  };
}

for (const name of ["purchase-advice", "read-price-tag"]) {
  test(name + " logs a safe label without exposing provider content", async () => {
    const api = handler(name, { key: " mock ", upstreamError: {
      message: "private text", details: [{reason: "API_KEY_SERVICE_BLOCKED"}],
    } });
    const response = await api.post({ facts: {title:"A",summary:"B",actions:[]}, imageBase64:"abc" });
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /private text/);
    assert.deepEqual(api.logs, [["Gemini request failed", 403, "API_KEY_SERVICE_BLOCKED"]]);
  });
  test(name + " blocks missing sessions, missing secrets and invalid input", async () => {
    for (const [settings, signedIn, status] of [
      [{}, false, 401], [{ user: 401 }, true, 401], [{ user: 503 }, true, 503],
      [{ key: "" }, true, 503], [{}, true, 400],
    ]) {
      const api = handler(name, settings);
      assert.equal((await api.post({}, signedIn)).status, status);
      assert.equal(api.calls(), 0);
    }
  });
}
test("authenticated advice returns the expected app response", async () => {
  const facts = { title: "장보기", summary: "3,200원", actions: ["가격 확인"] };
  const api = handler("purchase-advice", { output: facts });
  const reply = await api.post({ facts });
  assert.deepEqual(await reply.json(), { advice: facts });
  assert.equal(api.calls(), 1);
});
test("tag validation and photo response format", async () => {
  const api = handler("read-price-tag", { output: { name: " 양파 ", price: 2300, amount: 1, unit: "kg" } });
  assert.equal((await api.post({ imageBase64: "abc", mimeType: "text/plain" })).status, 400);
  assert.equal((await api.post({ imageBase64: "a".repeat(5600001) })).status, 413);
  const reply = await api.post({ imageBase64: "abc", mimeType: "image/jpeg" });
  assert.deepEqual(await reply.json(), { reading: { name: "양파", price: 2300, amount: 1, unit: "kg" } });
  assert.equal(api.calls(), 1);
});
