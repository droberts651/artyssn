import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";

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

    // Public, unauthenticated endpoint (applicants have no account) — rate-limit by IP.
    const ip =
      req.headers.get("CF-Connecting-IP") ||
      req.headers.get("X-Forwarded-For")?.split(",")[0].trim() ||
      "unknown";
    if (!await checkRateLimit(supabaseAdmin, `ip:${ip}`, "submit-application-reply")) {
      return rateLimitResponse(corsHeaders);
    }

    const { applicationId, token, reply } = await req.json();
    if (!applicationId || !token || !reply || !reply.trim()) {
      throw new Error("Missing applicationId, token, or reply");
    }
    if (reply.length > 3000) {
      throw new Error("Reply is too long — please keep it under 3000 characters.");
    }

    const { data: app, error: fetchError } = await supabaseAdmin
      .from("artist_applications")
      .select("status, info_reply_token")
      .eq("id", applicationId)
      .single();

    if (fetchError || !app || app.info_reply_token !== token) {
      throw new Error("This link is no longer valid.");
    }
    if (app.status !== "info_requested") {
      throw new Error("This application has already been reviewed — the reply link is no longer active.");
    }

    const { error: updateError } = await supabaseAdmin
      .from("artist_applications")
      .update({
        applicant_reply: reply.trim(),
        applicant_replied_at: new Date().toISOString(),
      })
      .eq("id", applicationId);
    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "submit-application-reply" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
