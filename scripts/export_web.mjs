import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// Use the same public project as the production app. Never load the collector's .env.
const defaults = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8")).build.production.env;
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? defaults.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? defaults.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
  throw new Error("Invalid public Supabase configuration for web export");
}

const expo = createRequire(import.meta.url).resolve("expo/bin/cli");
const result = spawnSync(process.execPath, [expo, "export", "--platform", "web"], {
  stdio: "inherit",
  env: {
    ...process.env,
    EXPO_NO_DOTENV: "1",
    EXPO_PUBLIC_SUPABASE_URL: url,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
