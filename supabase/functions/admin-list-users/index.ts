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

    // Lightweight directory for the admin lookup tool's type-ahead — no MFA
    // status here, that's fetched per-account only once one is picked.
    const { data: profiles, error } = await supabaseAdmin
      .from("profiles")
      .select("id, username, full_name, role")
      .not("username", "is", null)
      .order("username");
    if (error) throw error;

    const users = (profiles ?? []).map((p) => ({
      id: p.id,
      email: p.username,
      fullName: p.full_name,
      role: p.role,
    }));

    return new Response(JSON.stringify({ users }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "admin-list-users" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
