import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { platformFeeCents, resolveArtistFeePercent } from "../_shared/currency.ts";
import { captureException } from "../_shared/sentry.ts";

export async function handler(req: Request): Promise<Response> {
  // Only callable with the cron secret — prevents public invocation
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret !== Deno.env.get("CRON_SECRET")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
    apiVersion: "2023-10-16",
  });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") || "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    { auth: { persistSession: false } }
  );

  const now = new Date().toISOString();

  // Find per-artist fulfillment rows that are past the 7-day hold and unpaid.
  // Each row represents one artist's portion of one order — an artist can be
  // paid out independently of other artists in the same order.
  const { data: eligibleFulfillments, error: fetchError } = await supabase
    .from("order_fulfillments")
    .select("id, order_id, artist_id")
    .lte("payout_eligible_at", now)
    .eq("payout_status", "holding")
    .in("status", ["paid", "shipped", "delivered", "completed"]);

  if (fetchError) {
    await captureException(fetchError, { function: "process-payouts" });
    console.error("Failed to fetch eligible fulfillments:", fetchError.message);
    return new Response(JSON.stringify({ error: fetchError.message }), { status: 500 });
  }

  if (!eligibleFulfillments || eligibleFulfillments.length === 0) {
    return new Response(
      JSON.stringify({ message: "No payouts due", processed: 0 }),
      { headers: { "Content-Type": "application/json" }, status: 200 }
    );
  }

  const results: {
    processed: string[];
    skipped: string[];
    failed: { id: string; error: string }[];
  } = { processed: [], skipped: [], failed: [] };

  for (const fulfillment of eligibleFulfillments as any[]) {
    const label = `order ${fulfillment.order_id} / artist ${fulfillment.artist_id}`;
    try {
      // Atomic lock — flip to "processing" only if still "holding".
      // Prevents double-runs if the cron fires twice or two instances overlap.
      const { data: locked } = await supabase
        .from("order_fulfillments")
        .update({ payout_status: "processing" })
        .eq("id", fulfillment.id)
        .eq("payout_status", "holding")
        .select("id");

      if (!locked || locked.length === 0) {
        results.skipped.push(label);
        continue;
      }

      // Fetch this artist's items for this order to calculate their payout
      const { data: items, error: itemsError } = await supabase
        .from("order_items")
        .select("item_price, quantity, label_cost_cents")
        .eq("order_id", fulfillment.order_id)
        .eq("artist_id", fulfillment.artist_id);

      if (itemsError || !items?.length) {
        await supabase.from("order_fulfillments")
          .update({ payout_status: "holding" })
          .eq("id", fulfillment.id);
        results.skipped.push(label);
        continue;
      }

      const itemsCents = items.reduce((sum: number, i: any) => sum + i.item_price * i.quantity, 0);
      // label_cost_cents is written to the artist's first order_item row by buy-shipping-label.
      // Sum across all rows — only one row ever has the value, so no double-counting.
      const labelCostCents = items.reduce((sum: number, i: any) => sum + (i.label_cost_cents || 0), 0);

      // Fetch artist's Stripe Connect account
      const { data: account } = await supabase
        .from("artist_accounts")
        .select("stripe_connect_id, payout_enabled, custom_fee_percent, custom_fee_expires_at")
        .eq("user_id", fulfillment.artist_id)
        .maybeSingle();

      if (!account?.stripe_connect_id || !account.payout_enabled) {
        console.warn(`Skipping ${label} — no active Stripe account`);
        // Reset to holding so it retries on the next cron run
        await supabase.from("order_fulfillments")
          .update({ payout_status: "holding" })
          .eq("id", fulfillment.id);
        results.skipped.push(label);
        continue;
      }

      const effectiveFeePercent = resolveArtistFeePercent(
        account.custom_fee_percent,
        account.custom_fee_expires_at,
      );
      const platformFee = platformFeeCents(itemsCents, effectiveFeePercent);
      const transferAmount = itemsCents - platformFee - labelCostCents;

      if (transferAmount <= 0) {
        // Nothing to transfer (e.g. full label cost ate the payout)
        await supabase.from("order_fulfillments")
          .update({ payout_status: "paid" })
          .eq("id", fulfillment.id);
        results.processed.push(label);
        continue;
      }

      // Idempotency key scoped per (order, artist) — safe to retry
      await stripe.transfers.create(
        {
          amount: transferAmount,
          currency: "usd",
          destination: account.stripe_connect_id,
          description: "Artyssn marketplace payout",
          metadata: { order_id: fulfillment.order_id, artist_id: fulfillment.artist_id },
        },
        { idempotencyKey: `payout-${fulfillment.order_id}-${fulfillment.artist_id}` }
      );

      // Mark this artist's fulfillment as paid
      await supabase.from("order_fulfillments")
        .update({ payout_status: "paid" })
        .eq("id", fulfillment.id);

      // Update the transactions aggregate row only once all artists in the order are paid.
      // This is informational — the actual per-artist math above is the source of truth.
      const { data: unpaidFulfillments } = await supabase
        .from("order_fulfillments")
        .select("id")
        .eq("order_id", fulfillment.order_id)
        .neq("payout_status", "paid");

      if (!unpaidFulfillments?.length) {
        await supabase.from("transactions")
          .update({ payout_status: "paid" })
          .eq("order_id", fulfillment.order_id);
      }

      results.processed.push(label);
    } catch (err: any) {
      await captureException(err, { function: "process-payouts", orderId: fulfillment.order_id, artistId: fulfillment.artist_id });
      console.error(`Payout failed for ${label}:`, err.message);
      // Reset to holding so the next cron run retries this fulfillment
      await supabase.from("order_fulfillments")
        .update({ payout_status: "holding" })
        .eq("id", fulfillment.id);
      results.failed.push({ id: label, error: err.message });
    }
  }

  console.log("Payout run complete:", JSON.stringify(results));

  return new Response(
    JSON.stringify({ message: "Payout run complete", ...results }),
    { headers: { "Content-Type": "application/json" }, status: 200 }
  );
}

serve(handler);
