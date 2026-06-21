import React from 'react';
import { createRoot } from 'react-dom/client';
import * as Sentry from '@sentry/react';
import App from './App.tsx';
import './index.css';
import { ParallaxProvider } from 'react-scroll-parallax';
import { useUpdateGuardStore } from './store/updateGuardStore';

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN ?? "",
  environment: import.meta.env.MODE,
  enabled: !!import.meta.env.VITE_SENTRY_DSN,
  tracesSampleRate: 0,
});

if ("serviceWorker" in navigator) {
  let reloading = false;

  // When a new SW takes control after a deploy, reload so the page runs fresh
  // JS. With registerType:"autoUpdate", skipWaiting()+clientsClaim() fire
  // automatically, so controllerchange is the reliable signal.
  //
  // The reload is deferred (not immediate) while the user is in a sensitive
  // flow — checkout or an active upload. The SW itself activates freely; only
  // the page reload is gated so we never interrupt a payment or lose media.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    if (useUpdateGuardStore.getState().lockCount === 0) {
      reloading = true;
      window.location.reload();
    } else {
      const unsub = useUpdateGuardStore.subscribe(state => {
        if (state.lockCount === 0) {
          setTimeout(() => {
            if (!reloading && useUpdateGuardStore.getState().lockCount === 0) {
              reloading = true;
              unsub();
              window.location.reload();
            }
          }, 0);
        }
      });
    }
  });

  // Poll so idle tabs discover new deploys without requiring navigation.
  const checkForUpdate = () =>
    navigator.serviceWorker.getRegistration().then(reg => reg?.update());

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
  });
  setInterval(checkForUpdate, 60_000);
}

const ErrorFallback = ({ error, resetError }: { error: Error; resetError: () => void }) => (
  <div className="min-h-screen bg-neutral-200 flex items-center justify-center p-8">
    <div className="bg-white rounded-xl shadow-sm border border-red-100 p-8 max-w-md w-full text-center space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Something went wrong</h2>
      <p className="text-sm text-gray-500">
        An unexpected error occurred. Our team has been notified.
      </p>
      <p className="text-xs text-gray-400 font-mono bg-gray-50 rounded px-3 py-2 text-left break-all">
        {error.message}
      </p>
      <button
        onClick={resetError}
        className="bg-[#4A90A4] text-white px-6 py-2 rounded-lg text-sm hover:bg-[#62A8BC] transition-colors"
      >
        Try again
      </button>
    </div>
  </div>
);

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary fallback={ErrorFallback}>
      <ParallaxProvider>
        <App />
      </ParallaxProvider>
    </Sentry.ErrorBoundary>
  </React.StrictMode>
);
