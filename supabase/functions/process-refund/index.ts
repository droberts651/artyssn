import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { refundEmail } from "../_shared/refundEmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Best-effort refund email — never blocks or fails the refund itself. Any
// error here (customer lookup, Resend call) is captured and swallowed so the
// admin-facing response is unaffected.
async function sendRefundEmail(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  params: { orderId: string; customerId: string; refundAmountCents: number },
): Promise<void> {
  try {
    const [{ data: { user: customerUser } }, { data: profile }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(params.customerId),
      supabaseAdmin.from("profiles").select("full_name").eq("id", params.customerId).single(),
    ]);

    const customerEmail = customerUser?.email;
    if (!customerEmail) return;

    const customerName = profile?.full_name || "there";
    const orderNumber = params.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();

    await sendEmail({
      to: customerEmail,
      subject: `Your refund for order #${orderNumber} has been issued`,
      html: refundEmail({
        orderId: params.orderId,
        customerName,
        refundAmountCents: params.refundAmountCents,
      }),
    });
  } catch (emailErr) {
    await captureException(emailErr, { function: "process-refund", context: "refund-email" });
    console.error("Refund email failed:", emailErr);
  }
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

    // Auth — admin only
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role !== "admin") throw new Error("Admin access required");

    const { returnId, refundAmountCents } = await req.json();
    if (!returnId || !refundAmountCents) {
      throw new Error("Missing returnId or refundAmountCents");
    }

    const { data: returnRecord, error: returnError } = await supabaseAdmin
      .from("return_requests")
      .select("id, order_id, artist_id, status, user_id")
      .eq("id", returnId)
      .single();
    if (returnError || !returnRecord) throw new Error("Return request not found");

    if (returnRecord.status === "refunded") {
      throw new Error("This return has already been refunded");
    }

    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .select("id, stripe_payment_intent_id, total_amount")
      .eq("id", returnRecord.order_id)
      .single();
    if (orderError || !order?.stripe_payment_intent_id) {
      throw new Error("Original payment not found for this order");
    }

    if (refundAmountCents > order.total_amount) {
      throw new Error("Refund amount cannot exceed the original order total");
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
      apiVersion: "2024-06-20",
      httpClient: Stripe.createFetchHttpClient(),
    });

    const refund = await stripe.refunds.create({
      payment_intent: order.stripe_payment_intent_id,
      amount: refundAmountCents,
      reason: "requested_by_customer",
      metadata: {
        return_request_id: returnId,
        order_id: order.id,
        approved_by: user.id,
      },
    });

    await supabaseAdmin
      .from("return_requests")
      .update({
        status: "refunded",
        refund_amount_cents: refundAmountCents,
        stripe_refund_id: refund.id,
        refunded_at: new Date().toISOString(),
      })
      .eq("id", returnId);

    // Cancel payout for the specific artist whose item was returned — prevents
    // process-payouts from transferring funds that have already been refunded.
    // Only affects this artist's fulfillment row; other artists in the same order
    // are unaffected.
    if (returnRecord.artist_id) {
      const { error: cancelError } = await supabaseAdmin
        .from("order_fulfillments")
        .update({ payout_status: "cancelled", payout_eligible_at: null })
        .eq("order_id", returnRecord.order_id)
        .eq("artist_id", returnRecord.artist_id)
        .in("payout_status", ["holding", "processing"]);

      if (cancelError) {
        console.error("Failed to cancel fulfillment payout:", cancelError.message);
        // Non-fatal — log and continue; the refund itself succeeded
      }
    }

    sendRefundEmail(supabaseAdmin, {
      orderId: returnRecord.order_id,
      customerId: returnRecord.user_id,
      refundAmountCents,
    });

    return new Response(JSON.stringify({ success: true, refundId: refund.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "process-refund" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
