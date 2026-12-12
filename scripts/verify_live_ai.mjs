// Explicit live test only. Never send mail or use an existing member's data.
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const app = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url))).build.preview.env;
const fixture = readFileSync(new URL("../tests/fixtures/onion-1kg.png", import.meta.url));
const base = app.EXPO_PUBLIC_SUPABASE_URL;
const publicKey = app.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = process.env.SUPABASE_SECRET_KEY;
const password = () => randomBytes(24).toString("hex") + "Zz8!";
const facts = {
  title: "장보기 조언", summary: "양파 1kg의 가격은 2,300원으로 평균 2,800원보다 500원 낮아요.",
  actions: ["매장 가격을 확인하세요."], dataAsOf: null,
};
let stage = "initialization";
let failed = false;

async function call(label, path, { method = "POST", body, token, privileged = false } = {}) {
  stage = label;
  const headers = { "Content-Type": "application/json", apikey: privileged ? admin : publicKey };
  if (token) headers.Authorization = "Bearer " + token;
  const start = Date.now();
  const response = await fetch(base + path, {
    method, headers, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(35000),
  });
  console.log("QA", label, "HTTP", response.status, Date.now() - start, "ms");
  if (!response.ok) throw new Error("Request failed");
  return method === "DELETE" ? null : response.json();
}

function check(ok) {
  if (!ok) throw new Error("Unexpected result");
}
function recordFailure() {
  failed = true;
  console.error("QA failed at", stage);
}

async function run() {
  check(base === process.env.SUPABASE_URL && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base));
  check(admin && publicKey && fixture.length > 1000);
  const email = "pricex-qa-" + randomUUID() + "@example.com";
  const initial = password();
  const account = await call("create-fixture", "/auth/v1/admin/users", {
    privileged: true, body: { email, password: initial, email_confirm: true },
  });
  check(account.email === email && /^[0-9a-f-]{36}$/i.test(account.id));
  try {
    const signIn = async (secret) => {
      const session = await call("sign-in", "/auth/v1/token?grant_type=password", {
        body: { email, password: secret },
      });
      check(session.user?.id === account.id && session.access_token);
      return session.access_token;
    };
    let token = await signIn(initial);
    try {
      // Generate without sending a message. Verify only this run's test user.
      const recovery = await call("recovery-link", "/auth/v1/admin/generate_link", {
        privileged: true, body: { type: "recovery", email },
      });
      check(recovery.id === account.id && recovery.hashed_token);
      const reset = await call("verify-recovery", "/auth/v1/verify", {
        body: { type: "recovery", token_hash: recovery.hashed_token },
      });
      check(reset.user?.id === account.id && reset.access_token);
      const next = password();
      const changed = await call("update-password", "/auth/v1/user", {
        method: "PUT", token: reset.access_token, body: { password: next },
      });
      check(changed.id === account.id);
      token = await signIn(next);
      console.log("QA password recovery and new login passed");
    } catch { recordFailure(); }
    try {
      const { advice, provider } = await call("purchase-advice", "/functions/v1/purchase-advice", {
        token, body: { provider: "openai", facts },
      });
      check(provider === "openai" && advice?.title === facts.title && advice.summary === facts.summary &&
        Array.isArray(advice.actions) && /[가-힣]/.test(advice.actions[0]) && advice.actions.every(a => typeof a === "string"));
      const words = [advice.title, advice.summary, ...advice.actions].join(" ").replaceAll(",", "");
      check(/[가-힣]/.test(words) && words.includes("2300"));
      check((words.match(/\d+(?=\s*원)/g) ?? []).every(n => ["2300","2800","500"].includes(n)));
      console.log("QA purchase-advice: OpenAI Korean tip with original price 2300 passed");
    } catch { recordFailure(); }
    try {
      const { reading, provider } = await call("read-price-tag", "/functions/v1/read-price-tag", {
        token, body: { provider: "openai", imageBase64: fixture.toString("base64"), mimeType: "image/png" },
      });
      check(provider === "openai" && reading?.name === "양파" && reading.amount === 1 && reading.unit === "kg" && reading.price === 2300);
      console.log("QA read-price-tag: OpenAI onion, 1 kg, 2300 KRW passed");
    } catch { recordFailure(); }
  } finally {
    await call("cleanup-fixture", "/auth/v1/admin/users/" + account.id, {
      privileged: true, method: "DELETE", body: { should_soft_delete: false },
    });
  }
}

if (process.argv[2] !== "--live") {
  console.log("No requests sent. Use --live for a temporary account and two OpenAI requests.");
} else {
  try { await run(); } catch { recordFailure(); }
  if (failed) process.exitCode = 1;
}
