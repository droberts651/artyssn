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
  // Reload once after a new SW takes control. Guard prevents infinite loop.
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!reloading) {
      reloading = true;
      window.location.reload();
    }
  });

  // Tell the waiting SW to activate. The SW listens for SKIP_WAITING because
  // registerType:"prompt" does not inject skipWaiting() automatically.
  const activateWaiting = (reg: ServiceWorkerRegistration) => {
    reg.waiting?.postMessage({ type: "SKIP_WAITING" });
  };

  // Check the guard and either activate immediately or defer until safe.
  const onUpdateReady = (reg: ServiceWorkerRegistration) => {
    if (useUpdateGuardStore.getState().lockCount === 0) {
      activateWaiting(reg);
      return;
    }
    const unsub = useUpdateGuardStore.subscribe(state => {
      if (state.lockCount === 0) {
        // Defer one tick so any same-tick re-locks settle before we activate.
        setTimeout(() => {
          if (useUpdateGuardStore.getState().lockCount === 0) {
            unsub();
            activateWaiting(reg);
          }
        }, 0);
      }
    });
  };

  // Watch the registration for a new SW entering the waiting state.
  const watchRegistration = (reg: ServiceWorkerRegistration) => {
    if (reg.waiting) {
      onUpdateReady(reg);
      return;
    }
    reg.addEventListener("updatefound", () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener("statechange", () => {
        // 'installed' + existing controller = new SW waiting, not first install.
        if (sw.state === "installed" && navigator.serviceWorker.controller) {
          onUpdateReady(reg);
        }
      });
    });
  };

  navigator.serviceWorker.ready.then(watchRegistration);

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
