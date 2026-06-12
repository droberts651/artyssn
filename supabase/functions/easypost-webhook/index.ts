import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    console.log("EasyPost webhook event:", body.description, "| status:", body.result?.status, "| tracking:", body.result?.tracking_code);

    if (body.description !== "tracker.updated") {
      return new Response(JSON.stringify({ received: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tracker = body.result;
    const trackingNumber = tracker?.tracking_code;
    const status = tracker?.status;

    // EasyPost statuses: pre_transit, in_transit, out_for_delivery, delivered, return_to_sender, failure
    if (!trackingNumber || status !== "delivered") {
      return new Response(JSON.stringify({ received: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const deliveredAt = new Date().toISOString();
    const payoutEligibleAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { error } = await supabase
      .from("orders")
      .update({
        status: "delivered",
        delivered_at: deliveredAt,
        payout_eligible_at: payoutEligibleAt,
      })
      .eq("tracking_number", trackingNumber);

    if (error) {
      console.log("DB update error:", error.message);
      throw new Error(error.message);
    }

    console.log("Order marked as delivered for tracking:", trackingNumber);

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    await captureException(err, { function: "easypost-webhook" });
    console.log("Webhook error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
