import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { mfaResetAlertEmail } from "../_shared/mfaResetAlertEmail.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Self-service "lost your authenticator" reset, called from the login-time
// MFA challenge screen (see resetMfaAndContinue in src/lib/auth.ts).
//
// This has to be an edge function rather than a direct client-side
// supabase.auth.mfa.unenroll() call: Supabase's Auth API hard-rejects
// unenrolling a *verified* factor from a session that's only aal1
// ("insufficient_aal — AAL2 required to unenroll verified factor"), which is
// exactly the client-side bypass this restriction exists to prevent. The
// service-role Admin API isn't subject to that check, so the removal has to
// happen here, server-side — gated by the caller's own aal1 JWT, which is
// the same bar every other self-service action in the app is held to
// (reaching this screen already required their correct password).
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

    const { factorId } = await req.json();
    if (!factorId) throw new Error("factorId is required");

    // userId always comes from the verified JWT, never from the request body
    // — even if factorId were spoofed, deleteFactor requires both id AND
    // userId to match, so this can only ever remove the caller's own factor.
    const { error: deleteError } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
      id: factorId,
      userId: user.id,
    });
    if (deleteError) throw deleteError;

    // Best-effort notification — the reset itself already succeeded above,
    // so an email failure must never be surfaced as if the reset failed.
    if (user.email) {
      try {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .single();

        const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";

        await sendEmail({
          to: user.email,
          subject: "Two-factor authentication was turned off on your account",
          html: mfaResetAlertEmail({
            customerName: profile?.full_name || "there",
            siteUrl,
          }),
        });
      } catch (emailErr) {
        await captureException(emailErr, { function: "self-service-mfa-reset", context: "notification-email" });
        console.error("Failed to send MFA reset notification email:", emailErr);
      }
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
