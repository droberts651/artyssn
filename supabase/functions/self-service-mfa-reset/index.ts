import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { mfaResetConfirmEmail } from "../_shared/mfaResetConfirmEmail.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const RESET_TOKEN_TTL_MINUTES = 15;

async function hashToken(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Self-service "lost your authenticator" reset, called from the login-time
// MFA challenge screen (see requestMfaReset in src/lib/auth.ts).
//
// This is the REQUEST step only — it does not remove the factor. It used to:
// a bare aal1 (password-only) session was sufficient to delete a verified
// TOTP factor outright, with no further proof. That's exactly the threat
// MFA exists to guard against — anyone who obtained the password (phished,
// reused, leaked) could strip MFA in one call, using the same "insufficient
// aal" bypass Supabase's client-side unenroll() deliberately blocks (see the
// old version of this file / confirm-mfa-reset for that detail).
//
// Now: this only emails a single-use, 15-minute link to the account's own
// registered address (never client-supplied) — confirm-mfa-reset is what
// actually removes the factor, and only once that link is clicked. A
// password-only attacker without inbox access can request this endlessly
// and it accomplishes nothing on its own.
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_ANON_KEY") || ""
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    // Looked up server-side rather than trusted from the request body — the
    // caller only ever needs to prove it's their own account (via the JWT
    // above), never which factor specifically.
    const { data: factorsData, error: factorsError } = await supabaseAdmin.auth.admin.mfa.listFactors({
      userId: user.id,
    });
    if (factorsError) throw factorsError;
    const verifiedFactor = factorsData?.factors?.find((f) => f.status === "verified");
    if (!verifiedFactor) throw new Error("No verified two-factor method found on this account");

    const rawToken = crypto.randomUUID() + crypto.randomUUID();
    const tokenHash = await hashToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000).toISOString();

    const { error: insertError } = await supabaseAdmin.from("mfa_reset_requests").insert({
      user_id: user.id,
      factor_id: verifiedFactor.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });
    if (insertError) throw insertError;

    if (user.email) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single();

      const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";

      await sendEmail({
        to: user.email,
        subject: "Confirm turning off two-factor authentication",
        html: mfaResetConfirmEmail({
          customerName: profile?.full_name || "there",
          confirmUrl: `${siteUrl}/account/mfa-reset?token=${rawToken}`,
        }),
      });
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    await captureException(error, { function: "self-service-mfa-reset" });
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});
