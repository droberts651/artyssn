import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendEmail } from "../_shared/resend.ts";
import { customerDeliveryEmail } from "../_shared/customerDeliveryEmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // ── Signature verification ─────────────────────────────────────────────────
  // Raw body must be read as text before any JSON parsing — HMAC is computed
  // over the exact bytes EasyPost sent, not a re-serialized object.
  //
  // EasyPost V1 scheme: X-Hmac-Signature: hmac-sha256-hex=<64-char hex>
  // EasyPost V2 scheme: x-hmac-signature-v2 (adds a timestamp field for replay
  // protection and must be enabled per-endpoint in the EasyPost dashboard).
  // This function uses V1. To upgrade: opt in via the EasyPost dashboard, then
  // also verify the timestamp field is within an acceptable window (e.g. 5 min).
  const rawBody = await req.text();

  const secret = Deno.env.get("EASYPOST_WEBHOOK_SECRET");
  if (!secret) {
    // Misconfiguration — fail closed so unverified events are never processed.
    console.error("EASYPOST_WEBHOOK_SECRET is not set");
    return new Response("Webhook secret not configured", { status: 500 });
  }

  const sigHeader = req.headers.get("X-Hmac-Signature");
  if (!sigHeader || !sigHeader.startsWith("hmac-sha256-hex=")) {
    return new Response("Missing or malformed X-Hmac-Signature", { status: 401 });
  }

  const receivedHex = sigHeader.slice("hmac-sha256-hex=".length);
  // SHA-256 always produces 32 bytes = 64 hex chars; reject anything else early.
  if (receivedHex.length !== 64 || !/^[0-9a-f]+$/i.test(receivedHex)) {
    return new Response("Invalid signature format", { status: 401 });
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  // crypto.subtle.verify on an HMAC key is timing-safe by the Web Crypto spec.
  const receivedBytes = new Uint8Array(
    receivedHex.match(/.{2}/g)!.map((b) => parseInt(b, 16)),
  );
  const valid = await crypto.subtle.verify("HMAC", key, receivedBytes, encoder.encode(rawBody));

  if (!valid) {
    return new Response("Invalid signature", { status: 401 });
  }

  // ── Event processing ───────────────────────────────────────────────────────
  try {
    const body = JSON.parse(rawBody);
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

    // Find the specific artist's fulfillment row by tracking number.
    const { data: fulfillment, error: lookupError } = await supabase
      .from("order_fulfillments")
      .select("id, order_id, artist_id")
      .eq("tracking_number", trackingNumber)
      .maybeSingle();

    if (lookupError) {
      console.log("Fulfillment lookup error:", lookupError.message);
      throw new Error(lookupError.message);
    }

    if (!fulfillment) {
      console.log("No fulfillment row found for tracking:", trackingNumber, "— skipping");
      return new Response(JSON.stringify({ received: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update the specific artist's fulfillment row.
    const { error: fulfillmentError } = await supabase
      .from("order_fulfillments")
      .update({ status: "delivered", delivered_at: deliveredAt, payout_eligible_at: payoutEligibleAt, updated_at: deliveredAt })
      .eq("id", fulfillment.id);

    if (fulfillmentError) {
      console.log("Fulfillment update error:", fulfillmentError.message);
      throw new Error(fulfillmentError.message);
    }

    console.log("Fulfillment marked as delivered for tracking:", trackingNumber, "artist:", fulfillment.artist_id);

    // Aggregate: only flip orders.status to "delivered" once ALL artists have delivered.
    const { data: allFulfillments } = await supabase
      .from("order_fulfillments")
      .select("status")
      .eq("order_id", fulfillment.order_id);

    const allDelivered = allFulfillments?.every((f: { status: string }) => ["delivered", "completed"].includes(f.status)) ?? false;

    const ordersUpdate: Record<string, unknown> = { delivered_at: deliveredAt };
    if (allDelivered) {
      ordersUpdate.status = "delivered";
      ordersUpdate.payout_eligible_at = payoutEligibleAt;
    }

    const { error } = await supabase
      .from("orders")
      .update(ordersUpdate)
      .eq("id", fulfillment.order_id);

    if (error) {
      console.log("DB update error:", error.message);
      throw new Error(error.message);
    }

    // Send delivery confirmation email — best-effort, never fails the webhook.
    (async () => {
      try {
        const { data: order } = await supabase
          .from("orders")
          .select("id, user_id, shipping_address, order_items(quantity, item_title, artist_id)")
          .eq("id", fulfillment.order_id)
          .single();

        if (!order) return;

        const artistId = fulfillment.artist_id;
        if (!artistId) return;

        const [
          { data: { user: customerUser } },
          { data: artistAccount },
        ] = await Promise.all([
          supabase.auth.admin.getUserById(order.user_id),
          supabase.from("artist_accounts").select("store_name, user_id").eq("id", artistId).single(),
        ]);

        const customerEmail = customerUser?.email;
        if (!customerEmail || !artistAccount) return;

        const { data: artistProfile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", artistAccount.user_id)
          .single();

        const customerName = (order.shipping_address as any)?.name || "there";
        const artistName = (artistProfile as any)?.full_name || "the artist";
        const storeName = artistAccount.store_name || null;

        const artistItems = (order.order_items as any[]).filter((i) => i.artist_id === artistId);

        await sendEmail({
          to: customerEmail,
          subject: `Your order from ${storeName || artistName} has been delivered!`,
          html: customerDeliveryEmail({
            orderId: order.id,
            customerName,
            artistName,
            storeName,
            items: artistItems.map((i) => ({
              name: i.item_title || "Item",
              quantity: i.quantity,
            })),
          }),
        });

        console.log("Delivery email sent for order:", order.id);
      } catch (emailErr) {
        console.error("Delivery email failed:", emailErr);
      }
    })();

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
