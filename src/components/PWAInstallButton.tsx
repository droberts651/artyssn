import { useState, useEffect } from "react";
import { Share2, Download, Smartphone } from "lucide-react";
import {
  getDeferredPrompt, clearDeferredPrompt, onPromptReady,
  isIOS as detectIOS, isStandalone, isMobileDevice,
} from "@/lib/pwaInstall";

export default function PWAInstallButton() {
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);
  const [showIOSHint, setShowIOSHint] = useState(false);

  useEffect(() => {
    if (isStandalone() || !isMobileDevice()) return;

    const iosDevice = detectIOS();
    setIos(iosDevice);

    if (iosDevice) { setShow(true); return; }

    if (getDeferredPrompt()) { setShow(true); return; }
    const unsub = onPromptReady(() => setShow(true));
    return () => { unsub(); };
  }, []);

  const handleClick = async () => {
    if (ios) {
      setShowIOSHint((v) => !v);
      return;
    }
    const prompt = getDeferredPrompt();
    if (!prompt) return;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setShow(false);
    clearDeferredPrompt();
  };

  if (!show) return null;

  return (
    <div className="relative">
      <button
        onClick={handleClick}
        className="flex items-center gap-2 text-sm text-gray-600 hover:text-[#4A90A4] transition-colors"
      >
        {ios ? <Smartphone size={15} /> : <Download size={15} />}
        Add to Home Screen
      </button>

      {/* iOS instruction popover */}
      {showIOSHint && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowIOSHint(false)} />
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-50 bg-[#2C3E4C] text-white text-xs rounded-xl shadow-xl px-4 py-3 w-56 text-center">
            <p className="font-semibold mb-1">Install on iPhone</p>
            <p className="text-white/80 leading-relaxed">
              Tap <Share2 size={11} className="inline mb-0.5" /> <span className="font-medium text-white">Share</span> in Safari, then{" "}
              <span className="font-medium text-white">"Add to Home Screen"</span>
            </p>
            <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#2C3E4C] rotate-45" />
          </div>
        </>
      )}
    </div>
  );
}
