import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ParallaxProvider } from 'react-scroll-parallax';

// Bump this string any time you rotate Supabase API keys.
// On mismatch, stale session tokens are cleared before the auth client
// initializes, so users get a clean login rather than a frozen app.
const SESSION_VERSION = 'v1';
const stored = localStorage.getItem('artyssn_session_version');
if (stored !== SESSION_VERSION) {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('sb-'))
    .forEach((k) => localStorage.removeItem(k));
  localStorage.setItem('artyssn_session_version', SESSION_VERSION);
}

// Clear expired sessions before supabase-js initializes. Without this,
// supabase-js tries to refresh the expired token over the network during
// _initialize(), and if that request hangs the entire client freezes.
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
} catch {
  // ignore parse errors — corrupt session data is left for supabase-js to handle
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ParallaxProvider>
      <App />
    </ParallaxProvider>
  </React.StrictMode>
);
