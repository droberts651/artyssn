import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { mfaResetAlertEmail } from "../_shared/mfaResetAlertEmail.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function hashToken(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The second step of the MFA reset flow — see self-service-mfa-reset for the
// first. This actually removes the factor, and does so on the strength of
// the token alone: no Authorization header, no session, nothing tying this
// request back to a login. That's deliberate — the token itself IS the
// proof. It only ever reaches a real person via an email sent to the
// account's own registered address, so redeeming it demonstrates inbox
// access, which a password-only attacker doesn't have by definition. A
// stolen/guessed password alone can request a token (previous step) but
// can't complete anything without also reading that email.
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { token } = await req.json();
    if (!token || typeof token !== "string") throw new Error("Missing reset token");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );

    const tokenHash = await hashToken(token);

    const { data: requestRow, error: lookupError } = await supabaseAdmin
      .from("mfa_reset_requests")
      .select("id, user_id, factor_id, expires_at, used_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (lookupError) throw lookupError;

    if (!requestRow || requestRow.used_at || new Date(requestRow.expires_at) < new Date()) {
      throw new Error("This link is invalid or has expired. Please request a new one from the sign-in screen.");
    }

    // Claim the token FIRST, before touching the factor — makes it genuinely
    // single-use even under a race (two requests redeeming it at once),
    // rather than a check-then-act gap that both could slip through. No
    // unique constraint needed: this update IS the atomic single-use gate —
    // only the request that actually flips used_at from null wins (Postgres
    // serializes concurrent UPDATEs to the same row), and .is("used_at",
    // null) as an explicit filter makes a second concurrent request affect
    // zero rows instead of re-claiming.
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from("mfa_reset_requests")
      .update({ used_at: new Date().toISOString() })
      .eq("id", requestRow.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) throw new Error("This link has already been used.");

    const { error: deleteError } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
      id: requestRow.factor_id,
      userId: requestRow.user_id,
    });
    if (deleteError) {
      // The claim above is what makes this single-use, not proof the removal
      // actually happened — a transient failure here (network blip, a
      // hiccup on Supabase's side) shouldn't permanently waste the token on
      // an action that didn't take effect. Un-claim it so the same link is
      // still redeemable for the rest of its 15-minute window.
      await supabaseAdmin.from("mfa_reset_requests").update({ used_at: null }).eq("id", requestRow.id);
      throw deleteError;
    }

    const { data: userData } = await supabaseAdmin.auth.admin.getUserById(requestRow.user_id);
    if (userData?.user?.email) {
      try {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("full_name")
          .eq("id", requestRow.user_id)
          .single();

        const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";

        await sendEmail({
          to: userData.user.email,
          subject: "Two-factor authentication was turned off on your account",
          html: mfaResetAlertEmail({
            customerName: profile?.full_name || "there",
            siteUrl,
          }),
        });
      } catch (emailErr) {
        await captureException(emailErr, { function: "confirm-mfa-reset", context: "notification-email" });
        console.error("Failed to send MFA reset notification email:", emailErr);
      }
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    await captureException(error, { function: "confirm-mfa-reset" });
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});
