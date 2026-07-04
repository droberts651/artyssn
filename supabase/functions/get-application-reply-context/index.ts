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
    if (!await checkRateLimit(supabaseAdmin, `ip:${ip}`, "get-application-reply-context")) {
      return rateLimitResponse(corsHeaders);
    }

    const { applicationId, token } = await req.json();
    if (!applicationId || !token) throw new Error("Missing applicationId or token");

    const { data: app, error } = await supabaseAdmin
      .from("artist_applications")
      .select("full_name, status, info_request_question, info_reply_token, applicant_reply, applicant_replied_at, info_request_history")
      .eq("id", applicationId)
      .single();

    if (error || !app || app.info_reply_token !== token) {
      throw new Error("This link is no longer valid.");
    }

    return new Response(
      JSON.stringify({
        applicantName: app.full_name,
        question: app.info_request_question,
        alreadyReplied: !!app.applicant_reply,
        existingReply: app.applicant_reply,
        repliedAt: app.applicant_replied_at,
        history: app.info_request_history || [],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: unknown) {
    await captureException(err, { function: "get-application-reply-context" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
