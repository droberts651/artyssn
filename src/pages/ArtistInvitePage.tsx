import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { useArtistSignupMode } from "@/hooks/useArtistSignupMode";

const ArtistInvitePage = () => {
  const { mode } = useArtistSignupMode();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuthStore();

  useEffect(() => {
    const urlCode = new URLSearchParams(window.location.search).get("code");
    if (urlCode) {
      setCode(urlCode.toUpperCase());
    }
  }, []);

  const handleSubmit = async () => {
    if (!code.trim()) return;
    setChecking(true);
    setError(null);

    // A function call, not a direct table read — invite_codes has no public
    // SELECT policy any more (it used to let anyone list every code, including
    // which ones were still unused). This only ever answers true/false for
    // the one code entered, and doesn't distinguish "wrong code" from
    // "expired" from "already used" in what it tells the client, so someone
    // probing codes can't learn anything from the difference either.
    const { data: isValid, error: dbError } = await supabase.rpc("validate_invite_code", {
      p_code: code.trim().toUpperCase(),
    });

    setChecking(false);

    if (dbError || !isValid) {
      setError("That invite code isn't valid. Check the code and try again.");
      return;
    }

    sessionStorage.setItem("artyssn_invite_code", code.trim().toUpperCase());

    const then = new URLSearchParams(window.location.search).get("then");
    if (then === "agreement") {
      navigate("/artist/agreement");
    } else if (user) {
      // Already logged in — go straight to the agreement page
      navigate("/artist/agreement");
    } else {
      // Not logged in — go to auth page
      navigate("/auth?role=artist");
    }
  };

  return (
    <div className="min-h-screen bg-[#EEF5F8] flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-sm border border-[#C2E0EA] max-w-sm w-full p-8">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-semibold text-[#1A4A5C] tracking-tight">Artyssn</h1>
          <p className="text-sm text-gray-500 mt-1">{mode === "open" ? "Optional invite code" : "Artist invite"}</p>
        </div>

        <p className="text-sm text-gray-600 mb-6 leading-relaxed text-center">
          {mode === "open"
            ? "Artist signup is open. Create an account directly, or enter an invite code below."
            : "You've been invited to sell on Artyssn. Enter your invite code below to get started."}
        </p>

        <div className="space-y-4">
          <Input
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            placeholder="ENTER CODE"
            className="text-center font-mono tracking-widest text-lg uppercase"
            maxLength={20}
          />

          {error && (
            <p className="text-sm text-red-600 text-center">
              {error}{" "}
              <a href="mailto:support@artyssn.com" className="underline hover:text-red-700">
                Contact support for help
              </a>
              .
            </p>
          )}

          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!code.trim() || checking}
            className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
          >
            {checking
              ? <><Loader2 size={14} className="mr-2 animate-spin" /> Checking...</>
              : "Continue →"
            }
          </Button>
        </div>

        <p className="text-xs text-gray-600 text-center mt-6">
          {mode === "open" ? (
            <>No invite code needed? <Link to="/auth?role=artist" className="text-[#4A90A4] hover:underline">Create your shop</Link>.</>
          ) : (
            <>Don't have an invite code?{" "}<Link to="/artist/apply" className="text-[#4A90A4] hover:underline">Apply to sell on Artyssn</Link>.</>
          )}
        </p>
      </div>
    </div>
  );
};

export default ArtistInvitePage;
