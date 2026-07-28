import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CANCELLABLE_STATUSES = ["pending", "paid", "processing"];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_ANON_KEY") || ""
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    const { order_id, item_id } = await req.json();
    if (!order_id) throw new Error("order_id is required");

    // Fetch order — verify ownership and cancellability
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .select("id, status, stripe_payment_intent_id, user_id")
      .eq("id", order_id)
      .single();

    if (orderError || !order) throw new Error("Order not found");
    if (order.user_id !== user.id) throw new Error("Unauthorized");
    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      throw new Error(`This order cannot be cancelled — it is already ${order.status}`);
    }

    // Fetch all items in the order
    const [itemsRes, fulfillmentsRes] = await Promise.all([
      supabaseAdmin
        .from("order_items")
        .select("id, product_id, quantity, item_price, cancelled_at, artist_id")
        .eq("order_id", order_id),
      supabaseAdmin
        .from("order_fulfillments")
        .select("artist_id, status")
        .eq("order_id", order_id),
    ]);

    const allItems = itemsRes.data;
    if (itemsRes.error || !allItems) throw new Error("Could not fetch order items");

    // artist_id → fulfillment status (may be empty for pre-table orders)
    const fulfillmentStatus = new Map(
      (fulfillmentsRes.data ?? []).map((f: { artist_id: string; status: string }) => [f.artist_id, f.status])
    );

    if (item_id) {
      // ── Per-item cancellation ──────────────────────────────────────────────
      const item = allItems.find((i) => i.id === item_id);
      if (!item) throw new Error("Item not found in this order");
      if (item.cancelled_at) throw new Error("This item is already cancelled");

      // Check per-artist fulfillment status — reject if already shipped
      if (item.artist_id) {
        const artistStatus = fulfillmentStatus.get(item.artist_id) ?? order.status;
        if (!CANCELLABLE_STATUSES.includes(artistStatus)) {
          throw new Error("This item has already been shipped and cannot be cancelled.");
        }
      }

      const refundAmount = item.item_price * item.quantity; // already in cents

      // Issue a partial Stripe refund if the PaymentIntent was captured
      if (order.stripe_payment_intent_id) {
        const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
        if (pi.status === "succeeded") {
          await stripe.refunds.create({
            payment_intent: order.stripe_payment_intent_id,
            amount: refundAmount,
          });
        }
        // If PI not yet succeeded, we skip the refund — the item cost simply
        // won't be charged when the intent eventually processes (edge case for
        // orders still in "pending" before the webhook fires).
      }

      // Mark this item as cancelled and restore its stock
      await Promise.all([
        supabaseAdmin
          .from("order_items")
          .update({ cancelled_at: new Date().toISOString() })
          .eq("id", item_id),
        supabaseAdmin.rpc("increment_item_stock", {
          p_item_id: item.product_id,
          p_quantity: item.quantity,
        }),
      ]);

      // If every item in the order is now cancelled, cancel the whole order too
      const remainingActive = allItems.filter(
        (i) => i.id !== item_id && !i.cancelled_at
      );
      if (remainingActive.length === 0) {
        await Promise.all([
          supabaseAdmin.from("orders").update({ status: "cancelled" }).eq("id", order_id),
          supabaseAdmin.from("transactions").update({ status: "cancelled" }).eq("order_id", order_id),
          supabaseAdmin.from("order_fulfillments").update({ status: "cancelled" }).eq("order_id", order_id),
        ]);
        return new Response(
          JSON.stringify({ success: true, order_cancelled: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
        );
      }

      return new Response(
        JSON.stringify({ success: true, order_cancelled: false }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );

    } else {
      // ── Full order cancellation ────────────────────────────────────────────
      // Reject if any artist has already shipped — the customer should cancel
      // individual unshipped items instead.
      const shippedArtist = [...fulfillmentStatus.entries()].find(
        ([, status]) => !CANCELLABLE_STATUSES.includes(status)
      );
      if (shippedArtist) {
        throw new Error("Some items in this order have already shipped. Please cancel individual items that haven't shipped yet.");
      }

      if (order.stripe_payment_intent_id) {
        const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
        if (pi.status === "succeeded") {
          await stripe.refunds.create({ payment_intent: order.stripe_payment_intent_id });
        } else if (["requires_payment_method", "requires_confirmation", "requires_action", "processing"].includes(pi.status)) {
          await stripe.paymentIntents.cancel(order.stripe_payment_intent_id);
        }
      }

      // Restore stock for all non-already-cancelled items
      const activeItems = allItems.filter((i) => !i.cancelled_at);
      for (const item of activeItems) {
        await supabaseAdmin.rpc("increment_item_stock", {
          p_item_id: item.product_id,
          p_quantity: item.quantity,
        });
      }

      await Promise.all([
        supabaseAdmin.from("orders").update({ status: "cancelled" }).eq("id", order_id),
        supabaseAdmin.from("transactions").update({ status: "cancelled" }).eq("order_id", order_id),
        supabaseAdmin.from("order_fulfillments").update({ status: "cancelled" }).eq("order_id", order_id),
      ]);

      return new Response(
        JSON.stringify({ success: true, order_cancelled: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

  } catch (error) {
    await captureException(error, { function: "cancel-order" });
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});
