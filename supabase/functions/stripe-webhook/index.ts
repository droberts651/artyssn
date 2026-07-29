import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

async function alertAdmin(event: string, piId: string, orderId: string | null, err: unknown): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  await sendEmail({
    to: "droberts651@gmail.com",
    subject: `⚠️ Webhook error — ${event}`,
    html: `
      <p><strong>A webhook handler failed silently.</strong> The event returned 200 to Stripe (no retry), but processing did not complete.</p>
      <ul>
        <li><strong>Event:</strong> ${event}</li>
        <li><strong>Payment intent:</strong> ${piId}</li>
        ${orderId ? `<li><strong>Order ID:</strong> ${orderId}</li>` : ""}
        <li><strong>Error:</strong> ${message}</li>
        <li><strong>Time:</strong> ${new Date().toISOString()}</li>
      </ul>
      <p>Check Sentry and Supabase logs for the full stack trace. Manual intervention may be required.</p>
    `,
  });
}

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
    // Only mark enabled when Stripe confirms both charges AND payouts are live.
    // We get multiple account.updated events during onboarding; setting
    // payout_enabled: true prematurely would show a false "connected" state.
    const fullyEnabled = account.charges_enabled === true && account.payouts_enabled === true;
    const { error } = await supabase
      .from("artist_accounts")
      .update({ payout_enabled: fullyEnabled })
      .eq("stripe_connect_id", account.id);
    if (error) console.error("Failed to sync payout_enabled for account:", account.id, error.message);
    else console.log(`payout_enabled=${fullyEnabled} synced for Stripe Connect account:`, account.id);
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  }

  // ── payment_intent.payment_failed / payment_intent.canceled ─────────────────
  if (event.type === "payment_intent.payment_failed" || event.type === "payment_intent.canceled") {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    const newStatus = event.type === "payment_intent.payment_failed" ? "payment_failed" : "canceled";

    try {
      const { data: order, error: orderFetchError } = await supabase
        .from("orders")
        .select("id, status")
        .eq("stripe_payment_intent_id", paymentIntent.id)
        .single();

      if (orderFetchError || !order) {
        console.error(`Order not found for payment intent: ${paymentIntent.id}`);
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      // Idempotency guard: only act on pending orders.
      // If already payment_failed/canceled: duplicate delivery, skip.
      // If already paid: never undo a successful payment.
      if (order.status !== "pending") {
        console.log(`Order ${order.id} is already '${order.status}', skipping stock restore`);
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      // Restore stock for every item in the order
      const { data: orderItems, error: itemsError } = await supabase
        .from("order_items")
        .select("product_id, quantity")
        .eq("order_id", order.id);

      if (itemsError) {
        console.error("Failed to fetch order items for stock restore:", itemsError.message);
      } else if (orderItems && orderItems.length > 0) {
        for (const oi of orderItems as any[]) {
          const { error: incrErr } = await supabase.rpc("increment_item_stock", {
            p_item_id: oi.product_id,
            p_quantity: oi.quantity,
          });
          if (incrErr) {
            console.error(`Failed to restore stock for item ${oi.product_id}:`, incrErr.message);
          }
        }
      }

      await Promise.all([
        supabase.from("orders").update({ status: newStatus }).eq("id", order.id),
        supabase.from("transactions").update({ status: newStatus }).eq("stripe_payment_intent_id", paymentIntent.id),
      ]);

      console.log(`Order ${order.id} marked '${newStatus}', stock restored`);
    } catch (err) {
      await captureException(err, { function: "stripe-webhook" });
      console.error(`Error processing ${event.type}:`, (err as Error).message);
      await alertAdmin(event.type, paymentIntent.id, null, err);
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  }

  // ── payment_intent.succeeded ──────────────────────────────────────────────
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

    // Capture the real Stripe processing fee from the balance transaction.
    // Best-effort: failure here must not block order completion.
    let stripeFeeCents: number | null = null;
    try {
      const charges = await stripe.charges.list({ payment_intent: paymentIntent.id, limit: 1 });
      const charge = charges.data[0];
      if (charge?.balance_transaction && typeof charge.balance_transaction === "string") {
        const balanceTx = await stripe.balanceTransactions.retrieve(charge.balance_transaction);
        stripeFeeCents = balanceTx.fee;
      }
    } catch (feeErr) {
      console.error("Could not retrieve Stripe balance transaction for fee:", (feeErr as Error).message);
      // stripeFeeCents stays null; reporting shows "—" rather than a wrong number
    }

    // Mark transaction as completed, recording the real Stripe fee
    await supabase
      .from("transactions")
      .update({ status: "completed", stripe_fee_cents: stripeFeeCents })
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
    }

    console.log(`Order ${order.id} marked as paid for payment intent ${paymentIntent.id}`);
  } catch (err) {
    // Log but still return 200 — Stripe retries on non-2xx which can cause duplicates
    await captureException(err, { function: "stripe-webhook" });
    console.error("Error processing payment_intent.succeeded:", (err as Error).message);
    await alertAdmin("payment_intent.succeeded", paymentIntent.id, order?.id ?? null, err);
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
