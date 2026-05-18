import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

serve(async (req) => {
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return new Response("Missing stripe-signature header", { status: 400 });
  }

  // Must read body as raw text before any parsing — required for signature verification
  const body = await req.text();

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
    apiVersion: "2023-10-16",
  });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      Deno.env.get("STRIPE_WEBHOOK_SECRET") || ""
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err.message);
    return new Response(`Webhook Error: ${err.message}`, { status: 400 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") || "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    { auth: { persistSession: false } }
  );

  // Handle Stripe Connect account onboarding completion
  if (event.type === "account.updated") {
    const account = event.data.object as Stripe.Account;
    const { error } = await supabase
      .from("artist_accounts")
      .update({ payout_enabled: true })
      .eq("stripe_connect_id", account.id);
    if (error) console.error("Failed to enable payout for account:", account.id, error.message);
    else console.log("Payout enabled for Stripe Connect account:", account.id);
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  }

  // Only handle successful payment confirmations beyond this point
  if (event.type !== "payment_intent.succeeded") {
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  }

  const paymentIntent = event.data.object as Stripe.PaymentIntent;

  try {
    // Find the order
    const { data: order, error: orderFetchError } = await supabase
      .from("orders")
      .select("id, status, user_id")
      .eq("stripe_payment_intent_id", paymentIntent.id)
      .single();

    if (orderFetchError || !order) {
      console.error("Order not found for payment intent:", paymentIntent.id);
      // Return 200 so Stripe doesn't keep retrying for an order we don't have
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    // Idempotency guard — already processed
    if (order.status === "paid") {
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    // Mark order as paid
    await supabase
      .from("orders")
      .update({ status: "paid" })
      .eq("id", order.id);

    // Mark transaction as completed
    await supabase
      .from("transactions")
      .update({ status: "completed" })
      .eq("stripe_payment_intent_id", paymentIntent.id);

    // Fetch order items joined with item details for sales records
    const { data: orderItems, error: itemsError } = await supabase
      .from("order_items")
      .select("product_id, quantity, item_price, items!order_items_product_id_fkey(artist_id)")
      .eq("order_id", order.id);

    if (itemsError) {
      console.error("Failed to fetch order items:", itemsError.message);
    } else if (orderItems && orderItems.length > 0) {
      const now = new Date().toISOString();

      const salesRecords = orderItems.map((oi: any) => ({
        item_id: oi.product_id,
        artist_id: oi.items?.artist_id,
        quantity: oi.quantity,
        total_amount: (oi.item_price * oi.quantity) / 100, // cents → dollars
        sale_date: now,
      }));

      const { error: salesError } = await supabase
        .from("sales")
        .insert(salesRecords);

      if (salesError) {
        console.error("Failed to insert sales records:", salesError.message);
      }

      // Decrement item quantities atomically; mark sold_out if quantity hits 0
      for (const oi of orderItems) {
        const { error: qtyError } = await supabase.rpc("decrement_item_quantity", {
          p_item_id: oi.product_id,
          p_qty: oi.quantity,
        });
        if (qtyError) console.error("Failed to decrement quantity for item:", oi.product_id, qtyError.message);
      }
    }

    console.log(`Order ${order.id} marked as paid for payment intent ${paymentIntent.id}`);
  } catch (err) {
    // Log but still return 200 — Stripe retries on non-2xx which can cause duplicates
    console.error("Error processing payment_intent.succeeded:", err.message);
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
