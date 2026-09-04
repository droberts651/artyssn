import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { decodeAal } from "../_shared/decodeAal.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    // Auth — admin only
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    const { data: adminProfile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (adminProfile?.role !== "admin") throw new Error("Admin access required");

    // Password-only (aal1) isn't enough here even for a real admin — that's
    // exactly the threat MFA exists to cover. Especially load-bearing on
    // this specific function: it resets someone ELSE's MFA, so a
    // password-only caller here is doubly dangerous. See _shared/decodeAal.ts.
    if (decodeAal(token) !== "aal2") {
      throw new Error("This action requires two-factor authentication. Please sign in again with your authenticator code.");
    }

    const { email, confirmEmail, reason } = await req.json();
    if (!email) throw new Error("Missing email");
    if (!reason || !String(reason).trim()) {
      throw new Error("A reason is required — note how you verified this is the account owner.");
    }

    // Type-to-confirm check happens here too, not just in the UI — a raw API call
    // without the UI's confirmation step must not be able to skip it. Note this only
    // confirms the admin has the RIGHT account (the typed text matches the fetched
    // email) — it does NOT verify the requester's identity. That verification is the
    // admin's responsibility and belongs in the `reason` field (e.g. "confirmed via
    // order #1234 + shipping address match").
    //
    // .eq(), not .ilike() — % and _ are pattern characters to ilike, and this is a
    // destructive, single-target lookup. auth.users (and so profiles.username, which
    // is copied verbatim from new.email in handle_new_user()) is normalized lowercase
    // by Supabase Auth itself — confirmed live, 0 of 8 existing usernames have mixed
    // case — so lowercasing the input here is enough for an exact match to work.
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, username")
      .eq("username", String(email).trim().toLowerCase())
      .maybeSingle();
    if (!profile) throw new Error("No account found for that email.");

    const expectedEmail = (profile.username || "").trim().toLowerCase();
    if (!confirmEmail || String(confirmEmail).trim().toLowerCase() !== expectedEmail) {
      throw new Error("Confirmation email didn't match — nothing was reset.");
    }

    const { data: factorData, error: listError } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: profile.id });
    if (listError) throw listError;
    const verifiedFactors = (factorData?.factors ?? []).filter((f) => f.status === "verified");
    if (verifiedFactors.length === 0) {
      throw new Error("This account doesn't have two-factor authentication enabled — nothing to reset.");
    }

    for (const factor of verifiedFactors) {
      const { error: deleteError } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
        id: factor.id,
        userId: profile.id,
      });
      if (deleteError) throw deleteError;
    }

    try {
      await supabaseAdmin.from("admin_security_actions").insert({
        admin_id: user.id,
        target_user_id: profile.id,
        target_email: profile.username,
        action: "mfa_reset",
        reason: String(reason).trim(),
      });
    } catch (logErr) {
      await captureException(logErr, { function: "admin-reset-mfa", context: "audit log insert" });
    }

    return new Response(JSON.stringify({ success: true, fullName: profile.full_name }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "admin-reset-mfa" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
