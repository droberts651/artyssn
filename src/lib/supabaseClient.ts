
import { createClient } from '@supabase/supabase-js';

// Hardcoded values match src/integrations/supabase/client.ts (the generated client).
// VITE_ env vars override for local dev if set; Vercel deployments fall back to
// these constants so auth works without manual env var configuration.
const FALLBACK_URL = "https://phdixypytjgwcelamfdp.supabase.co";
const FALLBACK_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBoZGl4eXB5dGpnd2NlbGFtZmRwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDQyMDUyNjgsImV4cCI6MjA1OTc4MTI2OH0.fx5eWF41Vg6j3zXE99rX7HQdBuPbaV67uKXbuynoJws";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? FALLBACK_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? FALLBACK_ANON_KEY;

// These checks MUST run before createClient() — supabase-js starts _initialize()
// the moment the client is created, so any stale/expired session cleanup done
// later (e.g. in main.tsx) is already too late.

// 1. Clear sessions belonging to a rotated API key.
const SESSION_VERSION = 'v2';
if (localStorage.getItem('artyssn_session_version') !== SESSION_VERSION) {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('sb-'))
    .forEach((k) => localStorage.removeItem(k));
  localStorage.setItem('artyssn_session_version', SESSION_VERSION);
}

// 2. Clear sessions whose access token has expired. Without this, supabase-js
//    tries to refresh the token over the network during _initialize(), and if
//    that request hangs the entire client freezes indefinitely.
try {
  const sessionKey = Object.keys(localStorage).find(
    (k) => k.startsWith('sb-') && k.endsWith('-auth-token')
  );
  if (sessionKey) {
    const session = JSON.parse(localStorage.getItem(sessionKey) || '{}');
    if (session.expires_at && session.expires_at * 1000 < Date.now()) {
      localStorage.removeItem(sessionKey);
    }
  }
} catch { /* corrupt data is left for supabase-js to handle */ }

// Apply a 15-second timeout only to auth requests (token refresh, getSession).
// Data queries (/rest/v1/) are left untouched — applying a global timeout to
// those can abort Supabase's internal init and break subsequent queries.
const fetchWithAuthTimeout = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input
    : input instanceof URL ? input.href
    : (input as Request).url;

  if (!url.includes('/auth/')) return fetch(input, init);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: fetchWithAuthTimeout,
  },
});
