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
    // exactly the threat MFA exists to cover. See _shared/decodeAal.ts.
    if (decodeAal(token) !== "aal2") {
      throw new Error("This action requires two-factor authentication. Please sign in again with your authenticator code.");
    }

    const { email } = await req.json();
    if (!email || typeof email !== "string") throw new Error("Missing email");

    // profiles.username holds the auth email (set by the original signup trigger).
    // profiles.email does not exist as a column.
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, role, username")
      .ilike("username", email.trim())
      .maybeSingle();

    if (!profile) {
      return new Response(JSON.stringify({ found: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: factorData } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: profile.id });
    const mfaEnrolled = (factorData?.factors ?? []).some((f) => f.status === "verified");

    // Store name helps an admin visually confirm they have the right person
    // before resetting 2FA — full names can collide, store names rarely do.
    let storeName: string | null = null;
    if (profile.role === "artist") {
      const { data: acct } = await supabaseAdmin
        .from("artist_accounts")
        .select("store_name")
        .eq("user_id", profile.id)
        .maybeSingle();
      storeName = acct?.store_name ?? null;
    }

    return new Response(JSON.stringify({
      found: true,
      userId: profile.id,
      email: profile.username,
      fullName: profile.full_name,
      role: profile.role,
      storeName,
      mfaEnrolled,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "admin-user-security-lookup" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
