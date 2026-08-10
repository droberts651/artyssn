import { useState, useEffect } from "react";
import { ShieldCheck, ShieldOff, Loader2, Copy, X, Smartphone } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

type Status = "loading" | "unenrolled" | "enrolling" | "enrolled";

const AccountSecurityPage = () => {
  const { user } = useAuthStore();
  const [status, setStatus] = useState<Status>("loading");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isUnenrolling, setIsUnenrolling] = useState(false);
  const [showUnenrollConfirm, setShowUnenrollConfirm] = useState(false);

  const loadStatus = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      toast({ title: "Couldn't load security settings", description: getErrorMessage(error), variant: "destructive" });
      setStatus("unenrolled");
      return;
    }
    const verified = data.totp.find((f) => f.status === "verified");
    if (verified) {
      setFactorId(verified.id);
      setStatus("enrolled");
    } else {
      setStatus("unenrolled");
    }
  };

  useEffect(() => {
    if (!user) return;
    loadStatus();
  }, [user?.id]);

  const handleStartEnrollment = async () => {
    setIsStarting(true);
    try {
      // Clean up any abandoned unverified factor from a previous attempt so
      // they don't quietly accumulate against the per-user MFA factor limit.
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const stale = existing?.totp.filter((f) => f.status === "unverified") ?? [];
      for (const factor of stale) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }

      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
      if (error) throw error;

      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setCode("");
      setStatus("enrolling");
    } catch (err) {
      toast({ title: "Couldn't start setup", description: getErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setIsStarting(false);
    }
  };

  const handleCancelEnrollment = async () => {
    if (factorId) {
      await supabase.auth.mfa.unenroll({ factorId }).catch(() => {});
    }
    setFactorId(null);
    setQrCode(null);
    setSecret(null);
    setCode("");
    setStatus("unenrolled");
  };

  const handleVerifyCode = async () => {
    if (!factorId || code.length !== 6) return;
    setIsVerifying(true);
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code,
      });
      if (verifyError) throw verifyError;

      toast({ title: "Two-factor authentication enabled", description: "Your account is now protected with an authenticator app." });
      setQrCode(null);
      setSecret(null);
      setCode("");
      setStatus("enrolled");
    } catch (err) {
      toast({ title: "That code didn't work", description: getErrorMessage(err, "Double-check the code and try again."), variant: "destructive" });
      setCode("");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleUnenroll = async () => {
    if (!factorId) return;
    setIsUnenrolling(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      toast({ title: "Two-factor authentication turned off" });
      setFactorId(null);
      setStatus("unenrolled");
    } catch (err) {
      toast({ title: "Couldn't turn off 2FA", description: getErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setIsUnenrolling(false);
      setShowUnenrollConfirm(false);
    }
  };

  const copySecret = () => {
    if (!secret) return;
    navigator.clipboard.writeText(secret);
    toast({ title: "Copied to clipboard" });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow py-10">
        <div className="max-w-2xl mx-auto px-4 md:px-8">
          <h1 className="text-3xl font-bold font-fraunces text-[#1A4A5C] mb-2">Security</h1>
          <p className="text-gray-500 mb-8">Manage two-factor authentication for your account.</p>

          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            {status === "loading" && (
              <div className="flex items-center gap-2 text-gray-500 py-4">
                <Loader2 size={16} className="animate-spin" /> Loading…
              </div>
            )}

            {status === "unenrolled" && (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <ShieldOff size={16} className="text-gray-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-800">Two-factor authentication is not enabled</p>
                      <p className="text-sm text-gray-500 mt-0.5">
                        Add an extra layer of security by requiring a code from an authenticator app when you sign in.
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={handleStartEnrollment}
                    disabled={isStarting}
                    className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white shrink-0"
                  >
                    {isStarting ? <><Loader2 size={14} className="animate-spin mr-1.5" /> Starting…</> : "Enable 2FA"}
                  </Button>
                </div>

                <div className="mt-5 pt-5 border-t border-gray-100 flex items-start gap-3">
                  <Smartphone size={16} className="text-[#4A90A4] flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">What you'll need</p>
                    <p className="text-sm text-gray-500 mt-0.5 leading-relaxed">
                      A free authenticator app on your phone — <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong>, and <strong>Authy</strong> are all free with no subscription required. (If you already pay for a password manager with a built-in authenticator, like 1Password, that works too.) This is a separate app you install, not your phone number — Artyssn doesn't send codes by text message. The app generates a new 6-digit code every 30 seconds, works without an internet connection, and only takes a minute to set up.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {status === "enrolling" && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-gray-800">Set up your authenticator app</p>
                  <button
                    type="button"
                    onClick={handleCancelEnrollment}
                    className="text-gray-400 hover:text-gray-600"
                    aria-label="Cancel setup"
                  >
                    <X size={18} />
                  </button>
                </div>

                <ol className="text-sm text-gray-600 space-y-4">
                  <li>
                    <p className="mb-2"><strong>1.</strong> Scan this QR code with your authenticator app (Google Authenticator, Microsoft Authenticator, Authy, etc.)</p>
                    {qrCode && (
                      <div className="flex justify-center bg-gray-50 border border-gray-100 rounded-lg p-4">
                        <img src={qrCode} alt="Scan with your authenticator app" className="w-44 h-44" />
                      </div>
                    )}
                  </li>
                  <li>
                    <p className="mb-1.5"><strong>Can't scan it?</strong> Enter this code manually instead:</p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 bg-gray-50 border border-gray-100 rounded-md px-3 py-2 text-xs font-mono text-gray-700 break-all">
                        {secret}
                      </code>
                      <Button type="button" variant="outline" size="icon" onClick={copySecret} className="shrink-0">
                        <Copy size={14} />
                      </Button>
                    </div>
                  </li>
                  <li>
                    <p className="mb-2"><strong>2.</strong> Enter the 6-digit code your app generates:</p>
                    <InputOTP maxLength={6} value={code} onChange={setCode}>
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                        <InputOTPSlot index={3} />
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                      </InputOTPGroup>
                    </InputOTP>
                  </li>
                </ol>

                <div className="flex gap-3">
                  <Button
                    onClick={handleVerifyCode}
                    disabled={code.length !== 6 || isVerifying}
                    className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                  >
                    {isVerifying ? <><Loader2 size={14} className="animate-spin mr-1.5" /> Verifying…</> : "Verify & Enable"}
                  </Button>
                  <Button type="button" variant="outline" onClick={handleCancelEnrollment}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {status === "enrolled" && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
                    <ShieldCheck size={16} className="text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-800">Two-factor authentication is enabled</p>
                    <p className="text-sm text-gray-500 mt-0.5">
                      You'll be asked for a code from your authenticator app each time you sign in.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowUnenrollConfirm(true)}
                  className="border-red-200 text-red-600 hover:bg-red-50 shrink-0"
                >
                  Turn off 2FA
                </Button>
              </div>
            )}
          </div>
        </div>
      </main>

      <AlertDialog open={showUnenrollConfirm} onOpenChange={setShowUnenrollConfirm}>
        <AlertDialogContent>
          <AlertDialogTitle>Turn off two-factor authentication?</AlertDialogTitle>
          <AlertDialogDescription>
            Your account will only be protected by your password. You can turn 2FA back on anytime from this page.
          </AlertDialogDescription>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowUnenrollConfirm(false)}
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-md"
            >
              Cancel
            </button>
            <AlertDialogAction
              onClick={handleUnenroll}
              disabled={isUnenrolling}
              className="bg-red-600 hover:bg-red-700"
            >
              {isUnenrolling ? <><Loader2 size={14} className="animate-spin mr-1.5" /> Turning off…</> : "Turn off 2FA"}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
};

export default AccountSecurityPage;
