import { useState, useEffect } from "react";
import { X, Share2, Download } from "lucide-react";

const DISMISSED_KEY = "artyssn_pwa_dismissed";

export default function PWAInstallBanner() {
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    // Already running as installed PWA — never show
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) return;

    // User already dismissed — never show again
    if (localStorage.getItem(DISMISSED_KEY)) return;

    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    const android = /Android/.test(navigator.userAgent);

    if (!ios && !android) return; // desktop — skip

    setIsIOS(ios);

    if (ios) {
      // iOS has no install event — show instructions after a short delay
      const t = setTimeout(() => setVisible(true), 4000);
      return () => clearTimeout(t);
    }

    // Android: wait for Chrome's beforeinstallprompt event
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const dismiss = () => {
    setVisible(false);
    localStorage.setItem(DISMISSED_KEY, "1");
  };

  const install = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") setVisible(false);
    setDeferredPrompt(null);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 px-4 py-3 bg-[#2C3E4C] text-white shadow-2xl border-t border-white/10 flex items-center gap-3">
      <img
        src="/icon-192.png"
        alt="Artyssn"
        className="w-10 h-10 rounded-xl flex-shrink-0"
      />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold leading-tight">Add Artyssn to your home screen</p>
        {isIOS ? (
          <p className="text-xs text-white/70 mt-0.5 leading-snug">
            Tap <Share2 size={11} className="inline mb-0.5" /> then{" "}
            <span className="font-medium text-white">"Add to Home Screen"</span>
          </p>
        ) : (
          <p className="text-xs text-white/70 mt-0.5">
            Install for faster access — no app store needed
          </p>
        )}
      </div>

      {!isIOS && (
        <button
          onClick={install}
          className="flex items-center gap-1.5 bg-[#4A90A4] hover:bg-[#4A90A4]/90 text-white text-xs font-semibold px-3 py-2 rounded-lg flex-shrink-0 transition-colors"
        >
          <Download size={13} />
          Install
        </button>
      )}

      <button
        onClick={dismiss}
        className="text-white/50 hover:text-white flex-shrink-0 transition-colors"
        aria-label="Dismiss"
      >
        <X size={18} />
      </button>
    </div>
  );
}
