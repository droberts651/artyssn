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

    const { userIds } = await req.json();
    if (!Array.isArray(userIds) || userIds.length === 0) throw new Error("Missing userIds");

    // One listFactors call per user rather than admin.listUsers() over the whole
    // platform — keeps this scoped to just the rows the admin is currently viewing.
    const results = await Promise.all(
      userIds.map(async (id: string) => {
        const { data } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: id });
        const enrolled = (data?.factors ?? []).some((f) => f.status === "verified");
        return { id, enrolled };
      }),
    );

    const enrolledIds = results.filter((r) => r.enrolled).map((r) => r.id);

    return new Response(JSON.stringify({ enrolledIds }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "admin-artists-mfa-status" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
