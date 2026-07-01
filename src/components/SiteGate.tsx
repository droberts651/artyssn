import { useState, useEffect, ReactNode } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

const GATE_COOKIE      = "artyssn_site_access";
const GATE_COOKIE_DAYS = 30;

function setCookie(name: string, value: string, days: number) {
  const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `${name}=${value}; expires=${expires}; path=/; SameSite=Lax`;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : null;
}

interface SiteGateProps {
  children: ReactNode;
}

const SiteGate = ({ children }: SiteGateProps) => {
  const [unlocked, setUnlocked] = useState<boolean | null>(null); // null = checking cookie
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (import.meta.env.VITE_SITE_GATE_ENABLED !== "false") {
      setUnlocked(true);
      return;
    }
    setUnlocked(getCookie(GATE_COOKIE) === "granted");
  }, []);

  const handleSubmit = async () => {
    if (!code.trim()) return;
    setChecking(true);
    setError(null);

    const trimmed = code.trim().toUpperCase();

    // Master password — always works regardless of DB state
    const masterPassword = import.meta.env.VITE_SITE_GATE_MASTER;
    if (masterPassword && trimmed === masterPassword.toUpperCase()) {
      setCookie(GATE_COOKIE, "granted", GATE_COOKIE_DAYS);
      setUnlocked(true);
      setChecking(false);
      return;
    }

    // Any valid invite code grants viewing access — does NOT consume it
    const { data, error: dbError } = await supabase
      .from("invite_codes")
      .select("id, use_count, max_uses, expires_at")
      .eq("code", trimmed)
      .single();

    setChecking(false);

    if (dbError || !data) {
      setError("That code isn't valid.");
      return;
    }
    if (data.use_count >= data.max_uses) {
      setError("That code has already been used up.");
      return;
    }
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      setError("That code has expired.");
      return;
    }

    setCookie(GATE_COOKIE, "granted", GATE_COOKIE_DAYS);
    setUnlocked(true);
  };

  if (unlocked === null) return null; // avoid flash on load while checking cookie
  if (unlocked) return <>{children}</>;

  return (
    <div className="min-h-screen bg-[#EEF5F8] flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-sm border border-[#C2E0EA] max-w-sm w-full p-8">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold text-[#1A4A5C] tracking-tight">Artyssn</h1>
          <p className="text-sm text-gray-500 mt-1">Private preview — access code required</p>
        </div>

        <div className="space-y-4">
          <Input
            value={code}
            onChange={(e) => { setCode(e.target.value); setError(null); }}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            placeholder="ACCESS CODE"
            className="text-center font-mono tracking-widest text-lg uppercase"
            autoFocus
          />
          {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!code.trim() || checking}
            className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
          >
            {checking
              ? <><Loader2 size={14} className="mr-2 animate-spin" /> Checking...</>
              : "Enter →"}
          </Button>
        </div>

        <p className="text-xs text-gray-600 text-center mt-6">
          Artyssn is in private development. If you've received an invite code, enter it above.
        </p>
      </div>
    </div>
  );
};

export default SiteGate;
