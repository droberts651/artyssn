
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment."
  );
}

// These checks MUST run before createClient() — supabase-js starts _initialize()
// the moment the client is created, so any stale/expired session cleanup done
// later (e.g. in main.tsx) is already too late.

// 1. Clear sessions belonging to a rotated API key.
const SESSION_VERSION = 'v4';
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

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  },
});
