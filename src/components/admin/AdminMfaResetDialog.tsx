import { useEffect, useState } from "react";
import { ShieldOff, Store, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

type Identity = { fullName: string | null; role: string; storeName: string | null };

type LookupResult =
  | { status: "loading" }
  | { status: "not-found" }
  | ({ status: "not-enrolled" } & Identity)
  | ({ status: "enrolled" } & Identity)
  | { status: "error"; message: string };

type Props = {
  email: string;
  onClose: () => void;
  onSuccess?: () => void;
};

const AdminMfaResetDialog = ({ email, onClose, onSuccess }: Props) => {
  const [lookup, setLookup] = useState<LookupResult>({ status: "loading" });
  const [confirmEmail, setConfirmEmail] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const { data, error } = await supabase.functions.invoke("admin-user-security-lookup", {
          body: { email },
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        if (cancelled) return;
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        if (!data?.found) {
          setLookup({ status: "not-found" });
        } else {
          const identity: Identity = { fullName: data.fullName, role: data.role, storeName: data.storeName };
          setLookup(data.mfaEnrolled ? { status: "enrolled", ...identity } : { status: "not-enrolled", ...identity });
        }
      } catch (err) {
        if (!cancelled) setLookup({ status: "error", message: getErrorMessage(err) });
      }
    })();
    return () => { cancelled = true; };
  }, [email]);

  const matches = confirmEmail.trim().toLowerCase() === email.trim().toLowerCase();

  const handleSubmit = async () => {
    if (!matches || !reason.trim()) return;
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("admin-reset-mfa", {
        body: { email, confirmEmail, reason: reason.trim() },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: "Two-factor authentication reset", description: "The user can set it up again anytime from Account → Security." });
      onSuccess?.();
      onClose();
    } catch (err) {
      toast({ title: "Failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-base font-semibold text-gray-800 flex items-center gap-1.5">
              <ShieldOff className="h-4 w-4 text-red-600" /> Reset two-factor authentication
            </h3>
            <p className="text-xs text-gray-500 mt-0.5 font-mono">{email}</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        {lookup.status === "loading" && (
          <p className="text-sm text-gray-500 py-4 text-center">Checking status…</p>
        )}

        {lookup.status === "error" && (
          <p className="text-sm text-red-600 py-2">{lookup.message}</p>
        )}

        {lookup.status === "not-found" && (
          <p className="text-sm text-gray-600 py-2">No account found for this email.</p>
        )}

        {(lookup.status === "not-enrolled" || lookup.status === "enrolled") && (
          <div className="rounded-lg bg-gray-50 border border-gray-100 p-3">
            <p className="text-sm font-medium text-gray-800">{lookup.fullName || "(no name on file)"}</p>
            <p className="text-xs text-gray-500 capitalize mt-0.5">{lookup.role}</p>
            {lookup.storeName && (
              <p className="text-xs text-gray-600 flex items-center gap-1 mt-1">
                <Store className="h-3 w-3 text-gray-400" /> {lookup.storeName}
              </p>
            )}
          </div>
        )}

        {lookup.status === "not-enrolled" && (
          <p className="text-sm text-gray-600 py-2">
            {lookup.fullName || "This account"} doesn't have two-factor authentication enabled — nothing to reset.
          </p>
        )}

        {lookup.status === "enrolled" && (
          <>
            <div className="rounded-lg p-3 text-xs leading-relaxed bg-red-50 border border-red-200 text-red-700">
              This immediately removes {lookup.fullName || "this user"}'s enrolled authenticator
              and lets them log in with just their password. Only do this once you've verified
              they own the account through some other means (order history, shipping address,
              support ticket, etc.) — typing the email below only confirms you have the right
              account, not who is asking.
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">
                Reason (required) — how did you verify this is the account owner?
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Confirmed via order #1234 + shipping address match"
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-400 placeholder:text-gray-300"
                rows={3}
                autoFocus
              />
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">
                Type <strong>{email}</strong> to confirm
              </label>
              <input
                type="text"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-red-400"
              />
            </div>

            <div className="flex gap-2 justify-end">
              <button type="button" onClick={onClose}
                className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || !matches || !reason.trim()}
                onClick={handleSubmit}
                className="text-sm bg-red-700 hover:bg-red-800 text-white px-4 py-2 rounded-lg disabled:opacity-50"
              >
                {submitting ? "Resetting…" : "Reset 2FA"}
              </button>
            </div>
          </>
        )}

        {(lookup.status === "not-found" || lookup.status === "not-enrolled" || lookup.status === "error") && (
          <div className="flex justify-end">
            <button type="button" onClick={onClose}
              className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminMfaResetDialog;
