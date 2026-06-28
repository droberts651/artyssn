// Singleton that captures the beforeinstallprompt event once at module load.
// Both PWAInstallBanner and PWAInstallButton share this so the event isn't lost.

// BeforeInstallPromptEvent is a PWA API not yet in lib.dom.d.ts
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let _deferredPrompt: BeforeInstallPromptEvent | null = null;
const _listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    _deferredPrompt = e as BeforeInstallPromptEvent;
    _listeners.forEach((l) => l());
  });
}

export const getDeferredPrompt = () => _deferredPrompt;
export const clearDeferredPrompt = () => { _deferredPrompt = null; };
export const onPromptReady = (cb: () => void) => {
  _listeners.add(cb);
  return () => _listeners.delete(cb);
};

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) &&
  !(window as Window & { MSStream?: unknown }).MSStream;

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isMobileDevice = () =>
  isIOS() || /Android/.test(navigator.userAgent);
