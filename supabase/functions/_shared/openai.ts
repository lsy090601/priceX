// Shared by the two authenticated PriceX Edge Functions. No SDK or app secrets.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};

type Fields = Record<string, unknown>;
type Task = {
  name: string;
  instructions: string;
  text: string;
  image?: string;
  properties: Fields;
  finish: (result: Fields) => Fields | null;
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Fields, status = 200) {
  return Response.json(body, { status, headers: { ...cors, "Cache-Control": "no-store" } });
}

function isRecord(value: unknown): value is Fields {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

async function checkSession(request: Request) {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return 401;
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anon) return 503;
  try {
    const response = await fetch(url + "/auth/v1/user", {
      headers: { Authorization: authorization, apikey: anon },
      redirect: "error", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return response.status >= 500 ? 503 : 401;
    const user = await response.json();
    return user?.id && !user.is_anonymous ? 200 : 401;
  } catch {
    return 503;
  }
}

// Restrict logs to fixed labels. No prompts, pictures, user identifiers or API messages.
function failureCode(value: unknown) {
  const codes = [
    "invalid_api_key", "insufficient_quota", "rate_limit_exceeded", "model_not_found",
    "permission_denied", "billing_hard_limit_reached", "invalid_image", "invalid_image_format",
    "invalid_json_schema", "invalid_request_error", "unsupported_parameter", "server_error",
  ];
  if (isRecord(value) && isRecord(value.error)) {
    for (const code of [value.error.code, value.error.type]) {
      if (typeof code === "string" && codes.includes(code)) return code;
    }
  }
  return "unknown";
}

function parseOutput(raw: unknown): Fields | null {
  if (!isRecord(raw) || raw.status !== "completed" || !Array.isArray(raw.output)) return null;
  // Responses can include reasoning items before the assistant message.
  const messages = raw.output.filter(item => item?.type === "message" && item.role === "assistant");
  const content = messages[0]?.content;
  if (messages.length !== 1 || !Array.isArray(content) || content.length !== 1) return null;
  const part = content[0];
  if (part?.type !== "output_text" || typeof part.text !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(part.text);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function runTask(task: Task, key: string) {
  const { name, instructions, properties, image, text } = task;
  const body = {
    model: Deno.env.get("OPENAI_MODEL")?.trim() || "gpt-5.4-mini",
    store: false,
    instructions,
    input: [{ role: "user", content: [
      { type: "input_text", text },
      ...(image ? [{ type: "input_image", image_url: image, detail: "high" }] : []),
    ] }],
    text: { format: {
      type: "json_schema", name, strict: true,
      schema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
    } },
    max_output_tokens: 512,
  };

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", redirect: "error",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(image ? 25000 : 15000),
      body: JSON.stringify(body),
    });
    const raw: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("OpenAI request failed", response.status, failureCode(raw));
      return json({ error: "AI service unavailable" }, 502);
    }
    const output = parseOutput(raw);
    const result = output && task.finish(output);
    if (!result) {
      console.error("OpenAI response not usable", name);
      return json({ error: "Invalid AI response" }, 502);
    }
    return json({ ...result, provider: "openai" });
  } catch {
    console.error("OpenAI connection failed", name);
    return json({ error: "AI service unreachable" }, 504);
  }
}

export function servePriceX(maxBytes: number, prepare: (input: Fields) => Task | null) {
  Deno.serve(async (request) => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const status = await checkSession(request);
    if (status !== 200) return json({ error: status === 401 ? "Sign in required" : "Auth unavailable" }, status);
    const key = Deno.env.get("OPENAI_API_KEY")?.trim();
    if (!key) return json({ error: "AI service is not configured" }, 503);
    if (Number(request.headers.get("content-length")) > maxBytes) return json({ error: "Too large" }, 413);
    const input: unknown = await request.json().catch(() => null);
    // Older app versions do not tell users about OpenAI. They must use the offline fallback.
    if (!isRecord(input) || input.provider !== "openai") return json({ error: "Update required" }, 400);
    const task = prepare(input);
    if (!task) return json({ error: "Invalid input" }, 400);
    return runTask(task, key);
  });
}
