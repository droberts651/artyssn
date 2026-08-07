import { useState, useEffect } from "react";
import { X, Share2, Download } from "lucide-react";
import {
  getDeferredPrompt, clearDeferredPrompt, onPromptReady,
  isIOS as detectIOS, isStandalone, isMobileDevice,
} from "@/lib/pwaInstall";

const DISMISSED_KEY = "artyssn_pwa_dismissed";

export default function PWAInstallBanner() {
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    if (localStorage.getItem(DISMISSED_KEY)) return;
    if (!isMobileDevice()) return;

    const iosDevice = detectIOS();
    setIos(iosDevice);

    if (iosDevice) {
      const t = setTimeout(() => setVisible(true), 4000);
      return () => clearTimeout(t);
    }

    // Android: show now if prompt already captured, otherwise wait
    if (getDeferredPrompt()) { setVisible(true); return; }
    const unsub = onPromptReady(() => setVisible(true));
    return unsub;
  }, []);

  const dismiss = () => {
    setVisible(false);
    localStorage.setItem(DISMISSED_KEY, "1");
  };

  const install = async () => {
    const prompt = getDeferredPrompt();
    if (!prompt) return;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setVisible(false);
    clearDeferredPrompt();
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 px-4 py-3 bg-[#2C3E4C] text-white shadow-2xl border-t border-white/10 flex items-center gap-3">
      <img src="/icon-192.png" alt="Artyssn" className="w-10 h-10 rounded-xl flex-shrink-0" />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold leading-tight">Add Artyssn to your home screen</p>
        {ios ? (
          <p className="text-xs text-white/70 mt-0.5 leading-snug">
            Tap <Share2 size={11} className="inline mb-0.5" /> <span className="font-medium text-white">Share</span> then{" "}
            <span className="font-medium text-white">"Add to Home Screen"</span>
          </p>
        ) : (
          <p className="text-xs text-white/70 mt-0.5">Install for faster access — no app store needed</p>
        )}
      </div>

      {!ios && (
        <button
          onClick={install}
          className="flex items-center gap-1.5 bg-[#4A90A4] hover:bg-[#4A90A4]/90 text-white text-xs font-semibold px-3 py-2 rounded-lg flex-shrink-0 transition-colors"
        >
          <Download size={13} />
          Install
        </button>
      )}

      <button onClick={dismiss} className="text-white/70 hover:text-white flex-shrink-0 transition-colors" aria-label="Dismiss">
        <X size={18} />
      </button>
    </div>
  );
}
