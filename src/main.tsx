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

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ParallaxProvider>
      <App />
    </ParallaxProvider>
  </React.StrictMode>
);
