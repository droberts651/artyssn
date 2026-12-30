import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendEmail } from "../_shared/resend.ts";
import { orderCancellationEmail } from "../_shared/orderCancellationEmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CANCELLABLE_STATUSES = ["pending", "paid", "processing"];

// Best-effort cancellation email — never blocks or fails the cancellation
// itself. Any error here (profile lookup, Resend call) is captured and
// swallowed so the customer-facing response is unaffected.
async function sendCancellationEmail(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  params: {
    orderId: string;
    customerId: string;
    customerEmail: string | undefined;
    items: { name: string; quantity: number; price: number }[];
    fullOrderCancelled: boolean;
    refundIssued: boolean;
    refundAmountCents: number;
  },
): Promise<void> {
  try {
    if (!params.customerEmail) return;

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", params.customerId)
      .single();

    const customerName = profile?.full_name || "there";
    const orderNumber = params.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();

    await sendEmail({
      to: params.customerEmail,
      subject: params.fullOrderCancelled
        ? `Your order #${orderNumber} has been cancelled`
        : `An item was cancelled from order #${orderNumber}`,
      html: orderCancellationEmail({
        orderId: params.orderId,
        customerName,
        items: params.items,
        fullOrderCancelled: params.fullOrderCancelled,
        refundIssued: params.refundIssued,
        refundAmountCents: params.refundAmountCents,
      }),
    });
  } catch (emailErr) {
    await captureException(emailErr, { function: "cancel-order", context: "cancellation-email" });
    console.error("Cancellation email failed:", emailErr);
  }
}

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
        .select("id, product_id, quantity, item_price, item_title, cancelled_at, artist_id, deal_group, deal_standalone_cents")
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

      // Atomically claim the item before touching Stripe. Two concurrent
      // requests for the same item_id would otherwise both pass the checks
      // above and both issue a refund (Stripe honours both as long as the
      // sum stays under the charge). This conditional UPDATE only affects a
      // row for whichever request gets there first — the loser gets 0 rows
      // back and bails out before ever calling Stripe.
      const { data: claimedItem, error: claimError } = await supabaseAdmin
        .from("order_items")
        .update({ cancelled_at: new Date().toISOString() })
        .eq("id", item_id)
        .is("cancelled_at", null)
        .select()
        .single();
      if (claimError || !claimedItem) {
        throw new Error("This item is already cancelled");
      }

      // Use the claimed row: cancelling a deal partner can have repriced it.
      let refundAmount = claimedItem.item_price * claimedItem.quantity; // already in cents

      // Half of a "buy one, get one" pair: the item being kept goes back to
      // the price it would have cost on its own.
      const partner = claimedItem.deal_group
        ? allItems.find((i) => i.id !== item_id && i.deal_group === claimedItem.deal_group && !i.cancelled_at)
        : undefined;
      if (partner) {
        const { data: repriced } = await supabaseAdmin
          .from("order_items")
          .update({ item_price: partner.deal_standalone_cents, deal_group: null })
          .eq("id", partner.id)
          .is("cancelled_at", null)
          .select()
          .maybeSingle();
        if (repriced) {
          refundAmount -= partner.deal_standalone_cents - partner.item_price;
          // Keeps the order's lines adding up to what was charged.
          await supabaseAdmin.from("order_items").update({ item_price: refundAmount }).eq("id", item_id);
        }
      }
      let itemRefundIssued = false;

      // Issue a partial Stripe refund if the PaymentIntent was captured
      if (order.stripe_payment_intent_id && refundAmount > 0) {
        const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
        if (pi.status === "succeeded") {
          await stripe.refunds.create(
            {
              payment_intent: order.stripe_payment_intent_id,
              amount: refundAmount,
            },
            { idempotencyKey: `cancel-item-${item_id}` },
          );
          itemRefundIssued = true;
        }
        // If PI not yet succeeded, we skip the refund — the item cost simply
        // won't be charged when the intent eventually processes (edge case for
        // orders still in "pending" before the webhook fires).
      }

      const cancelledItemForEmail = [{
        name: item.item_title || "Item",
        quantity: item.quantity,
        price: item.item_price,
      }];

      // Restore stock — cancelled_at was already written by the claim above
      await supabaseAdmin.rpc("increment_item_stock", {
        p_item_id: item.product_id,
        p_quantity: item.quantity,
      });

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

        sendCancellationEmail(supabaseAdmin, {
          orderId: order_id,
          customerId: user.id,
          customerEmail: user.email,
          items: cancelledItemForEmail,
          fullOrderCancelled: true,
          refundIssued: itemRefundIssued,
          refundAmountCents: itemRefundIssued ? refundAmount : 0,
        });

        return new Response(
          JSON.stringify({ success: true, order_cancelled: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
        );
      }

      sendCancellationEmail(supabaseAdmin, {
        orderId: order_id,
        customerId: user.id,
        customerEmail: user.email,
        items: cancelledItemForEmail,
        fullOrderCancelled: false,
        refundIssued: itemRefundIssued,
        refundAmountCents: itemRefundIssued ? refundAmount : 0,
      });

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

      // Atomically claim the order before touching Stripe — same race as the
      // per-item path above, just gated on orders.status instead of
      // order_items.cancelled_at. Whichever concurrent request's UPDATE
      // actually matches a row wins; the other gets 0 rows back and bails.
      const { data: claimedOrder, error: claimOrderError } = await supabaseAdmin
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order_id)
        .in("status", CANCELLABLE_STATUSES)
        .select()
        .single();
      if (claimOrderError || !claimedOrder) {
        throw new Error("This order cannot be cancelled — it may have already been cancelled or updated.");
      }

      let orderRefundIssued = false;
      let orderRefundAmountCents = 0;

      if (order.stripe_payment_intent_id) {
        const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
        if (pi.status === "succeeded") {
          const refund = await stripe.refunds.create(
            { payment_intent: order.stripe_payment_intent_id },
            { idempotencyKey: `cancel-order-${order_id}` },
          );
          orderRefundIssued = true;
          orderRefundAmountCents = refund.amount;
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

      // orders.status was already set to "cancelled" by the claim above.
      await Promise.all([
        supabaseAdmin.from("transactions").update({ status: "cancelled" }).eq("order_id", order_id),
        supabaseAdmin.from("order_fulfillments").update({ status: "cancelled" }).eq("order_id", order_id),
      ]);

      sendCancellationEmail(supabaseAdmin, {
        orderId: order_id,
        customerId: user.id,
        customerEmail: user.email,
        items: activeItems.map((i) => ({
          name: i.item_title || "Item",
          quantity: i.quantity,
          price: i.item_price,
        })),
        fullOrderCancelled: true,
        refundIssued: orderRefundIssued,
        refundAmountCents: orderRefundAmountCents,
      });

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
