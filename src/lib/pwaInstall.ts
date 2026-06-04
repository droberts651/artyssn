// Singleton that captures the beforeinstallprompt event once at module load.
// Both PWAInstallBanner and PWAInstallButton share this so the event isn't lost.

let _deferredPrompt: any = null;
const _listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    _deferredPrompt = e;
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
  /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as any).standalone === true;

export const isMobileDevice = () =>
  isIOS() || /Android/.test(navigator.userAgent);
