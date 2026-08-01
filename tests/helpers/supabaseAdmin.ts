import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Playwright runs as a plain Node process, not through Vite — it doesn't get
// import.meta.env populated automatically. Prefer real process.env (e.g. CI
// secrets, if this suite is ever wired into CI) and fall back to parsing the
// repo-root .env file directly for local runs, the same way this session's
// ad-hoc debugging scripts did.
function loadEnv(): Record<string, string> {
  const fromProcess: Record<string, string> = {};
  for (const key of ["VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (process.env[key]) fromProcess[key] = process.env[key]!;
  }
  if (Object.keys(fromProcess).length === 3) return fromProcess;

  const envPath = path.resolve(__dirname, "../../.env");
  if (!existsSync(envPath)) {
    throw new Error(
      "Missing Supabase env vars — set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / " +
      "SUPABASE_SERVICE_ROLE_KEY, or run locally with a .env file present at the repo root."
    );
  }
  const text = readFileSync(envPath, "utf8");
  const parsed = Object.fromEntries(
    text
      .split("\n")
      .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      })
  );
  return { ...parsed, ...fromProcess };
}

export const env = loadEnv();

// Service-role client — bypasses RLS. Used only to assert on backend state
// (orders.status, transactions.status) that the UI itself doesn't expose,
// never to perform an action a real user/customer should be doing.
export const supabaseAdmin = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Anon client — used to sign in as the test customer for cleanup calls that
// need a real customer auth token (e.g. invoking cancel-order the same way
// the actual UI would).
export const supabaseAnon = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});
