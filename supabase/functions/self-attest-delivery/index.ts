import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { isValidTrackingNumber } from "../_shared/trackingUtils.ts";
import { PAYOUT_HOLD_DAYS } from "../_shared/currency.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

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

    // Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    // Rate limit
    if (!await checkRateLimit(supabaseAdmin, user.id, "self-attest-delivery")) {
      return rateLimitResponse(corsHeaders);
    }

    const { order_id, tracking_number } = await req.json();
    if (!order_id || !tracking_number) {
      throw new Error("Missing required fields: order_id, tracking_number");
    }

    // Fetch the fulfillment row for this artist — use service-role so the
    // soon-to-be-removed artist UPDATE policy doesn't affect the read path.
    const { data: row, error: rowError } = await supabaseAdmin
      .from("order_fulfillments")
      .select("status, shipped_at")
      .eq("order_id", order_id)
      .eq("artist_id", user.id)
      .single();

    if (rowError || !row) {
      // Same message for missing vs. wrong-artist — don't leak which case it is.
      return json({ error: "Fulfillment not found or access denied" }, 403);
    }

    // Server-side re-validation (mirrors frontend checks but authoritative here)
    if (!row.shipped_at) {
      return json({ error: "Cannot confirm delivery — no ship date recorded" }, 422);
    }

    const hoursSinceShipped = (Date.now() - new Date(row.shipped_at).getTime()) / (1000 * 60 * 60);
    if (hoursSinceShipped < 24) {
      return json({
        error: "Manual delivery confirmation is available 24 hours after the order was marked shipped.",
      }, 422);
    }

    if (!isValidTrackingNumber(tracking_number)) {
      return json({ error: "Invalid tracking number format" }, 422);
    }

    // Idempotency guard — don't re-trigger payout clock on already-completed rows.
    if (row.status === "completed" || row.status === "delivered") {
      return json({ error: "Delivery has already been confirmed for this order" }, 409);
    }

    // Compute payout eligibility server-side — PAYOUT_HOLD_DAYS from _shared/currency.ts
    const now = new Date();
    const payout_eligible_at = new Date(
      now.getTime() + PAYOUT_HOLD_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    // Write via service-role — the artist's own token no longer has UPDATE access.
    const { error: updateError } = await supabaseAdmin
      .from("order_fulfillments")
      .update({
        status: "completed",
        delivered_at: now.toISOString(),
        payout_eligible_at,
        self_attested_at: now.toISOString(),
        self_attested_tracking: tracking_number,
        updated_at: now.toISOString(),
      })
      .eq("order_id", order_id)
      .eq("artist_id", user.id);

    if (updateError) throw new Error("Failed to update fulfillment status — please try again");

    return json({ status: "ok", payout_eligible_at });
  } catch (err: unknown) {
    await captureException(err, { function: "self-attest-delivery" });
    const msg = err instanceof Error ? err.message : "unknown error";
    return json({ error: msg }, 500);
  }
});
