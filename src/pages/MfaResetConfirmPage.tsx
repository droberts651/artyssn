import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

// Lands here from the confirmation link emailed by self-service-mfa-reset
// (see src/lib/auth.ts's requestMfaReset). No login/session required at all
// — the token in the URL is itself the proof, since it only ever reached a
// real person via an email sent to the account's own registered address.
const MfaResetConfirmPage = () => {
  useDocumentMeta({ title: "Confirm Two-Factor Reset | Artyssn", robots: "noindex, nofollow" });

  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"pending" | "success" | "error">("pending");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setErrorMessage("This link is missing its confirmation code. Please request a new one from the sign-in screen.");
      return;
    }

    let cancelled = false;
    const confirm = async () => {
      const { data, error } = await supabase.functions.invoke("confirm-mfa-reset", {
        body: { token },
      });
      if (cancelled) return;

      if (error) {
        const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } })?.context?.json?.().catch(() => null);
        setStatus("error");
        setErrorMessage(body?.error || getErrorMessage(error, "This link is invalid or has expired."));
        return;
      }
      if (data?.error) {
        setStatus("error");
        setErrorMessage(data.error);
        return;
      }

      setStatus("success");
    };

    confirm();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-20">
        <div className="container-custom max-w-2xl">
          <div className="bg-white rounded-lg shadow-lg p-8 md:p-12 text-center">
            {status === "pending" && (
              <>
                <div className="flex justify-center mb-6">
                  <div className="w-20 h-20 rounded-full bg-[#EEF5F8] flex items-center justify-center">
                    <Loader2 className="h-10 w-10 text-[#4A90A4] animate-spin" />
                  </div>
                </div>
                <h2 className="text-2xl md:text-3xl font-bold text-gray-800 mb-4">Confirming…</h2>
                <p className="text-gray-600">One moment while we turn off two-factor authentication.</p>
              </>
            )}

            {status === "success" && (
              <>
                <div className="flex justify-center mb-6">
                  <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
                    <ShieldCheck className="h-10 w-10 text-green-600" />
                  </div>
                </div>
                <h2 className="text-2xl md:text-3xl font-bold text-gray-800 mb-4">
                  Two-factor authentication turned off
                </h2>
                <p className="text-gray-600 mb-8">
                  You can sign in again without a code, and set two-factor authentication back up anytime from Account → Security.
                </p>
                <Button asChild className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
                  <Link to="/auth">Sign In</Link>
                </Button>
              </>
            )}

            {status === "error" && (
              <>
                <div className="flex justify-center mb-6">
                  <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center">
                    <ShieldAlert className="h-10 w-10 text-red-500" />
                  </div>
                </div>
                <h2 className="text-2xl md:text-3xl font-bold text-gray-800 mb-4">
                  This link didn't work
                </h2>
                <p className="text-gray-600 mb-8">{errorMessage}</p>
                <Button asChild className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
                  <Link to="/auth">Back to Sign In</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default MfaResetConfirmPage;
