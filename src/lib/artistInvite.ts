import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";

const INVITE_CODE_KEY = "artyssn_invite_code";

// Set by ArtistInvitePage after it validates a code against the DB. There's
// no separate cached id any more — invite_codes has no public SELECT policy
// (a real id, once exposed, is all increment_invite_use used to need to
// grief a code — see 20260902000002), so the only thing any client ever
// gets to hold onto is the code string itself. convert_to_artist takes just
// that and re-validates everything server-side.
export const getPendingInviteCode = (): string | null =>
  sessionStorage.getItem(INVITE_CODE_KEY);

export const clearPendingInvite = (): void => {
  sessionStorage.removeItem(INVITE_CODE_KEY);
};

// Upgrades the CURRENTLY AUTHENTICATED user's profile from customer to
// artist by redeeming an invite code, via the convert_to_artist RPC. That
// RPC re-validates the code server-side (exists, not expired, not
// exhausted) and does the role change + artist_accounts row + invite-use
// increment as one atomic DB transaction, scoped to auth.uid() internally
// — so there's no userId param here, the server won't let this convert
// anyone but the caller. A failure (invalid/expired/exhausted code,
// network error, ...) leaves the invite completely untouched — safe to
// retry — since nothing in that transaction commits. Only clears the
// cached invite out of sessionStorage on success, so a failed attempt
// stays retryable without the user re-entering the code.
//
// Shared by ArtistAgreementPage (existing customer converting via the
// agreement page) and AuthCallback (a customer profile — Google OAuth
// always creates one, since there's no way to carry a role through that
// flow — converting right after sign-in if a pending invite exists).
export const upgradeProfileToArtist = async (inviteCode: string): Promise<void> => {
  const { error } = await supabase.rpc("convert_to_artist", { invite_code_input: inviteCode });
  if (error) throw error;
  clearPendingInvite();
};

export interface PendingInviteResult {
  /** An upgrade was attempted and it succeeded. */
  applied: boolean;
  /** There was a pending code and the profile was a customer, so an attempt was made at all. */
  attempted: boolean;
  /** User-facing message — present only when attempted is true and applied is false. */
  error?: string;
}

// Call right after a sign-in resolves (currently only wired into the
// Google OAuth callback) to redeem any pending artist invite before the
// user sees anything else. No-ops when there's no pending code, or when
// the profile isn't a customer (already artist/admin — mirrors
// ArtistAgreementPage's own guard, and avoids burning a real invite code
// on a no-op conversion for someone who doesn't need one).
//
// Never throws — a failed upgrade comes back through the result instead,
// so the caller can surface it instead of silently leaving the person as
// an ordinary customer with no explanation.
export const applyPendingArtistInvite = async (profileRole: string): Promise<PendingInviteResult> => {
  const inviteCode = getPendingInviteCode();
  if (!inviteCode || profileRole !== "customer") {
    return { applied: false, attempted: false };
  }

  try {
    await upgradeProfileToArtist(inviteCode);
    return { applied: true, attempted: true };
  } catch (err) {
    return {
      applied: false,
      attempted: true,
      error: getErrorMessage(err, "We couldn't apply your artist invite — please try again or contact support."),
    };
  }
};
