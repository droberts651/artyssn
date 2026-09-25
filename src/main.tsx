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
  beforeSend(event) {
    // Facebook/Instagram's in-app browser injects its own navigation-
    // performance-logging script (Sentry attributes its frames to the
    // synthetic source "iabjs://") that can throw when the native
    // Android object backing its JS<->Java bridge is torn down mid-
    // navigation — e.g. a visitor closing the in-app browser right as it
    // tries to report unload timing ("Error invoking postMessage: Java
    // object is gone"). Not our code (this app never calls postMessage),
    // not fixable from here, and the page is already gone by the time it
    // fires — pure third-party noise. Dropped here (Sentry plan-independent)
    // rather than as a dashboard Inbound Filter, which needs a Business
    // plan or above for custom error-message filtering.
    const frames = event.exception?.values?.flatMap((v) => v.stacktrace?.frames ?? []) ?? [];
    const fromInAppBrowser = frames.some((f) => f.filename?.startsWith("iabjs://"));
    const message = event.exception?.values?.[0]?.value ?? "";
    if (fromInAppBrowser || message.includes("Java object is gone")) {
      return null;
    }
    // @supabase/auth-js cross-tab session lock: fires when another tab holds
    // the exclusive navigator lock at that instant. Retried internally by the
    // library on its own next tick (entirely inside its bundle, no app frame
    // to catch it at) — expected under multi-tab use, not actionable here.
    if (message.includes("Acquiring an exclusive Navigator LockManager lock")) {
      return null;
    }
    return event;
  },
});

// SW code disabled for diagnostics — restore once spinner issue is isolated
// if ("serviceWorker" in navigator) { ... }

const ErrorFallback = ({ error, resetError }: { error: unknown; resetError: () => void }) => (
  <div className="min-h-screen bg-neutral-200 flex items-center justify-center p-8">
    <div className="bg-white rounded-xl shadow-sm border border-red-100 p-8 max-w-md w-full text-center space-y-4">
      <h2 className="text-xl font-semibold text-gray-800">Something went wrong</h2>
      <p className="text-sm text-gray-500">
        An unexpected error occurred. We've been notified.
      </p>
      <p className="text-xs text-gray-600 font-mono bg-gray-50 rounded px-3 py-2 text-left break-all">
        {error instanceof Error ? error.message : String(error)}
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
