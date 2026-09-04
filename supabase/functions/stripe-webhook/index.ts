import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { disputeAlertEmail } from "../_shared/disputeAlertEmail.ts";
import { disputeArtistNoticeEmail } from "../_shared/disputeArtistNoticeEmail.ts";
import { sendOrderEmails } from "../_shared/orderEmails.ts";
import { escapeHtml } from "../_shared/escapeHtml.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

async function alertAdmin(event: string, piId: string, orderId: string | null, err: unknown): Promise<void> {
  const alertEmail = Deno.env.get("ADMIN_ALERT_EMAIL");
  if (!alertEmail) {
    console.error("ADMIN_ALERT_EMAIL is not set — cannot send webhook failure alert:", event);
    return;
  }

  // event/piId/orderId are our own literals / Stripe/UUID-shaped ids, not
  // free text — but err.message can end up carrying arbitrary text (a
  // thrown error elsewhere in this handler could echo back a DB value or
  // similar), so escape everything here rather than reason case-by-case.
  const message = escapeHtml(err instanceof Error ? err.message : String(err));
  await sendEmail({
    to: alertEmail,
    subject: `⚠️ Webhook error — ${event}`,
    html: `
      <p><strong>A webhook handler failed silently.</strong> The event returned 200 to Stripe (no retry), but processing did not complete.</p>
      <ul>
        <li><strong>Event:</strong> ${escapeHtml(event)}</li>
        <li><strong>Payment intent:</strong> ${escapeHtml(piId)}</li>
        ${orderId ? `<li><strong>Order ID:</strong> ${escapeHtml(orderId)}</li>` : ""}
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

  // ── charge.dispute.created ───────────────────────────────────────────────
  // Visibility-only: record the dispute and notify admin + artist(s). Never
  // holds a payout or changes order status — any action on either is a manual
  // admin decision made elsewhere (e.g. the admin dashboard).
  if (event.type === "charge.dispute.created") {
    const dispute = event.data.object as Stripe.Dispute;
    const paymentIntentId = typeof dispute.payment_intent === "string"
      ? dispute.payment_intent
      : dispute.payment_intent?.id ?? null;
    let orderId: string | null = null;

    try {
      // Idempotency guard — Stripe can redeliver the same event.
      const { data: existing } = await supabase
        .from("stripe_disputes")
        .select("id")
        .eq("dispute_id", dispute.id)
        .maybeSingle();

      if (existing) {
        console.log(`Dispute ${dispute.id} already recorded — duplicate event, skipping`);
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      // Resolve order_id the same way payment_intent.succeeded / payment_failed do.
      if (paymentIntentId) {
        const { data: order } = await supabase
          .from("orders")
          .select("id")
          .eq("stripe_payment_intent_id", paymentIntentId)
          .maybeSingle();
        orderId = order?.id ?? null;
      }

      const evidenceDueBy = dispute.evidence_details?.due_by
        ? new Date(dispute.evidence_details.due_by * 1000).toISOString()
        : null;

      const { error: insertError } = await supabase.from("stripe_disputes").insert({
        dispute_id: dispute.id,
        payment_intent_id: paymentIntentId ?? "",
        order_id: orderId,
        amount_cents: dispute.amount,
        reason: dispute.reason,
        status: "needs_response",
        evidence_due_by: evidenceDueBy,
      });
      if (insertError) throw new Error(insertError.message);

      const dashboardUrl = event.livemode
        ? `https://dashboard.stripe.com/disputes/${dispute.id}`
        : `https://dashboard.stripe.com/test/disputes/${dispute.id}`;

      {
        const disputeSubject = `⚠️ New chargeback dispute — $${(dispute.amount / 100).toFixed(2)}`;
        const disputeHtml = disputeAlertEmail({
          disputeId: dispute.id,
          orderId,
          amountCents: dispute.amount,
          reason: dispute.reason,
          evidenceDueBy,
          dashboardUrl,
          status: "opened",
        });

        const { data: admins } = await supabase.from("profiles").select("username").eq("role", "admin");
        const adminEmails = (admins ?? [])
          .map((a: { username: string | null }) => a.username)
          .filter((e): e is string => !!e);
        await Promise.allSettled(adminEmails.map((to) => sendEmail({ to, subject: disputeSubject, html: disputeHtml })));

        try {
          await supabase.from("admin_inbox").insert({
            type: "dispute",
            subject: disputeSubject,
            body: `${dispute.reason} — $${(dispute.amount / 100).toFixed(2)}, order ${orderId ?? "unknown"}`,
            metadata: { disputeId: dispute.id, orderId, amountCents: dispute.amount, status: "opened", evidenceDueBy, dashboardUrl },
          });
        } catch (logErr) {
          await captureException(logErr, { function: "stripe-webhook", context: "admin_inbox insert (dispute opened)" });
        }
      }

      // Notify the artist(s) on this order — best-effort, never blocks the response.
      if (orderId) {
        try {
          const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
          const { data: orderItems } = await supabase
            .from("order_items")
            .select("item_title, quantity, artist_id")
            .eq("order_id", orderId);

          const artistIds = [...new Set((orderItems ?? []).map((i: any) => i.artist_id).filter(Boolean))];

          for (const artistId of artistIds) {
            const [{ data: artistUserData }, { data: artistProfile }] = await Promise.all([
              supabase.auth.admin.getUserById(artistId),
              supabase.from("profiles").select("full_name").eq("id", artistId).single(),
            ]);
            const artistUser = artistUserData?.user;

            if (!artistUser?.email) continue;

            const artistItems = (orderItems ?? [])
              .filter((i: any) => i.artist_id === artistId)
              .map((i: any) => ({ name: i.item_title || "Item", quantity: i.quantity }));

            await sendEmail({
              to: artistUser.email,
              subject: `A customer disputed order #${orderId.replace(/-/g, "").slice(0, 8).toUpperCase()}`,
              html: disputeArtistNoticeEmail({
                artistName: artistProfile?.full_name || "there",
                orderId,
                items: artistItems,
                siteUrl,
              }),
              replyTo: "support@artyssn.com",
            });
          }
        } catch (artistEmailErr) {
          await captureException(artistEmailErr, { function: "stripe-webhook", context: "dispute-artist-notice" });
          console.error("Dispute artist notice email failed:", artistEmailErr);
        }
      }

      console.log(`Dispute ${dispute.id} recorded for order ${orderId ?? "unknown"}`);
    } catch (err) {
      await captureException(err, { function: "stripe-webhook" });
      console.error("Error processing charge.dispute.created:", (err as Error).message);
      await alertAdmin(event.type, paymentIntentId ?? "unknown", orderId, err);
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  }

  // ── charge.dispute.closed ────────────────────────────────────────────────
  if (event.type === "charge.dispute.closed") {
    const dispute = event.data.object as Stripe.Dispute;
    const paymentIntentId = typeof dispute.payment_intent === "string"
      ? dispute.payment_intent
      : dispute.payment_intent?.id ?? null;

    try {
      const { data: existing } = await supabase
        .from("stripe_disputes")
        .select("id, order_id, resolved_at")
        .eq("dispute_id", dispute.id)
        .maybeSingle();

      if (!existing) {
        // We never saw charge.dispute.created for this one (e.g. the webhook
        // was added after the dispute opened) — log and skip rather than
        // guessing at data (amount, reason) we don't have for a fresh row.
        console.log(`No stripe_disputes row found for closed dispute ${dispute.id} — skipping`);
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      // Idempotency guard — already resolved, duplicate delivery.
      if (existing.resolved_at) {
        console.log(`Dispute ${dispute.id} already closed — duplicate event, skipping`);
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      }

      const outcome = dispute.status;
      const resolvedAt = new Date().toISOString();

      const { error: updateError } = await supabase
        .from("stripe_disputes")
        .update({ status: dispute.status, resolved_at: resolvedAt, outcome })
        .eq("dispute_id", dispute.id);
      if (updateError) throw new Error(updateError.message);

      const dashboardUrl = event.livemode
        ? `https://dashboard.stripe.com/disputes/${dispute.id}`
        : `https://dashboard.stripe.com/test/disputes/${dispute.id}`;

      {
        const disputeSubject = `Dispute closed — ${outcome} ($${(dispute.amount / 100).toFixed(2)})`;
        const disputeHtml = disputeAlertEmail({
          disputeId: dispute.id,
          orderId: existing.order_id,
          amountCents: dispute.amount,
          reason: dispute.reason,
          evidenceDueBy: null,
          dashboardUrl,
          status: "closed",
          outcome,
        });

        const { data: admins } = await supabase.from("profiles").select("username").eq("role", "admin");
        const adminEmails = (admins ?? [])
          .map((a: { username: string | null }) => a.username)
          .filter((e): e is string => !!e);
        await Promise.allSettled(adminEmails.map((to) => sendEmail({ to, subject: disputeSubject, html: disputeHtml })));

        try {
          await supabase.from("admin_inbox").insert({
            type: "dispute",
            subject: disputeSubject,
            body: `${dispute.reason} — $${(dispute.amount / 100).toFixed(2)}, order ${existing.order_id ?? "unknown"}, outcome: ${outcome}`,
            metadata: { disputeId: dispute.id, orderId: existing.order_id, amountCents: dispute.amount, status: "closed", outcome, dashboardUrl },
          });
        } catch (logErr) {
          await captureException(logErr, { function: "stripe-webhook", context: "admin_inbox insert (dispute closed)" });
        }
      }

      console.log(`Dispute ${dispute.id} closed with outcome '${outcome}'`);
    } catch (err) {
      await captureException(err, { function: "stripe-webhook" });
      console.error("Error processing charge.dispute.closed:", (err as Error).message);
      await alertAdmin(event.type, paymentIntentId ?? "unknown", null, err);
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
      .select("id, status, user_id, shipping_address")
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
      .select("product_id, quantity, item_price, item_title, items!order_items_product_id_fkey(artist_id)")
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

    // Send order confirmation emails ("Order Confirmed!" to the customer,
    // "New Order!" to each artist) now that payment has actually succeeded —
    // moved here from process-payment, which used to send these right after
    // creating the PaymentIntent (before the customer had necessarily paid
    // anything), to the client-supplied shippingInfo.email rather than the
    // authenticated account's real address. The idempotency guard above
    // (order.status === "paid" -> return early) also means a redelivered
    // webhook for an already-paid order never re-sends these. Best-effort:
    // a failed email must never affect the order processing that already
    // completed above.
    try {
      if (orderItems && orderItems.length > 0) {
        const { data: customerAuthUser } = await supabase.auth.admin.getUserById(order.user_id);
        const customerEmail = customerAuthUser?.user?.email;

        if (!customerEmail) {
          console.error(`No account email found for order ${order.id} (user ${order.user_id}) — skipping order emails`);
        } else {
          const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
          const shippingAddr =
            typeof order.shipping_address === "string"
              ? JSON.parse(order.shipping_address)
              : order.shipping_address;

          const artistIds = [...new Set(orderItems.map((oi: any) => oi.items?.artist_id).filter(Boolean))];

          const [{ data: artistProfiles }, { data: fulfillments }] = await Promise.all([
            supabase.from("profiles").select("id, full_name, username").in("id", artistIds),
            supabase.from("order_fulfillments").select("artist_id, notes, quoted_cents").eq("order_id", order.id),
          ]);

          interface ArtistProfile { id: string; full_name: string | null; username: string | null; }
          const profileMap = new Map<string, ArtistProfile>(
            (artistProfiles ?? []).map((p: ArtistProfile) => [p.id, p])
          );
          interface Fulfillment { artist_id: string; notes: string | null; quoted_cents: number | null; }
          const fulfillmentMap = new Map<string, Fulfillment>(
            (fulfillments ?? []).map((f: Fulfillment) => [f.artist_id, f])
          );

          const emailPromises = artistIds.map((artistId) => {
            const artist = profileMap.get(artistId);
            if (!artist?.username) return Promise.resolve();

            const artistItems = orderItems
              .filter((oi: any) => oi.items?.artist_id === artistId)
              .map((oi: any) => ({
                name: oi.item_title ?? "Item",
                quantity: oi.quantity,
                price: oi.item_price,
              }));

            const artistSubtotal = artistItems.reduce(
              (sum: number, i: { price: number; quantity: number }) => sum + i.price * i.quantity,
              0
            );
            // Each artist's own shipping cost, persisted at checkout time —
            // not the whole order's, so a multi-artist order shows each
            // artist their own subtotal/shipping/total, not the combined one.
            const artistShippingCents = fulfillmentMap.get(artistId)?.quoted_cents ?? 0;

            return sendOrderEmails({
              orderId: order.id,
              customerName: shippingAddr.name,
              customerEmail,
              artistName: artist.full_name ?? "Artist",
              artistEmail: artist.username,
              items: artistItems,
              shippingAddress: {
                name: shippingAddr.name,
                address: shippingAddr.address,
                city: shippingAddr.city,
                state: shippingAddr.state,
                zipCode: shippingAddr.zipCode,
              },
              subtotalCents: artistSubtotal,
              shippingCents: artistShippingCents,
              totalCents: artistSubtotal + artistShippingCents,
              notes: fulfillmentMap.get(artistId)?.notes ?? undefined,
              siteUrl,
            });
          });

          await Promise.allSettled(emailPromises);
        }
      }
    } catch (emailErr) {
      await captureException(emailErr, { function: "stripe-webhook", context: "order-confirmation-emails" });
      console.error("Order confirmation email error (non-fatal):", emailErr);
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
