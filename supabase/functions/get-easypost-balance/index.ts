import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    // Auth — admin only
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return ok({ error: "Missing authorization header" });
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) return ok({ error: "Unauthorized" });

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role !== "admin") return ok({ error: "Admin access required" });

    // Fetch EasyPost account balance
    const apiKey = Deno.env.get("EASYPOST_API_KEY");
    if (!apiKey) return ok({ error: "EasyPost API key not configured" });

    const response = await fetch("https://api.easypost.com/v2/user", {
      headers: {
        "Authorization": `Basic ${btoa(`${apiKey}:`)}`,
        "Content-Type": "application/json",
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return ok({ error: `EasyPost API error ${response.status}: ${data?.error?.message ?? JSON.stringify(data)}` });
    }

    return ok({ balance: data.balance ?? null, currency: "USD" });

  } catch (error) {
    await captureException(error, { function: "get-easypost-balance" });
    return ok({ error: error instanceof Error ? error.message : "Unknown error" });
  }
});
