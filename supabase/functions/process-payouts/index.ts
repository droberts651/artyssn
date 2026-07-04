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

  // Find all orders past the 7-day hold that haven't been paid out yet
  const { data: eligibleOrders, error: fetchError } = await supabase
    .from("orders")
    .select(`
      id,
      order_items (
        artist_id,
        item_price,
        quantity,
        label_cost_cents
      )
    `)
    .lte("payout_eligible_at", now)
    .eq("payout_status", "holding")
    .in("status", ["paid", "shipped", "delivered", "completed"]);

  if (fetchError) {
    await captureException(fetchError, { function: "process-payouts" });
    console.error("Failed to fetch eligible orders:", fetchError.message);
    return new Response(JSON.stringify({ error: fetchError.message }), { status: 500 });
  }

  if (!eligibleOrders || eligibleOrders.length === 0) {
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

  for (const order of eligibleOrders) {
    try {
      // Flip to "processing" only if still "holding" — prevents double-runs if cron fires twice
      const { data: locked } = await supabase
        .from("orders")
        .update({ payout_status: "processing" })
        .eq("id", order.id)
        .eq("payout_status", "holding")
        .select("id");

      if (!locked || locked.length === 0) {
        results.skipped.push(order.id);
        continue;
      }

      // Group order items by artist
      const byArtist: Record<string, number> = {};
      for (const item of (order.order_items as any[])) {
        if (!item.artist_id) continue;
        byArtist[item.artist_id] = (byArtist[item.artist_id] || 0) + item.item_price * item.quantity;
      }

      const artistIds = Object.keys(byArtist);
      if (artistIds.length === 0) {
        await supabase.from("orders").update({ payout_status: "holding" }).eq("id", order.id);
        results.skipped.push(order.id);
        continue;
      }

      // Fetch Stripe Connect accounts for all artists in this order
      const { data: accounts } = await supabase
        .from("artist_accounts")
        .select("user_id, stripe_connect_id, payout_enabled, custom_fee_percent, custom_fee_expires_at")
        .in("user_id", artistIds);

      const accountMap = new Map((accounts || []).map((a: any) => [a.user_id, a]));

      // Transfer to each artist
      for (const [artistId, itemsCents] of Object.entries(byArtist)) {
        const account = accountMap.get(artistId) as any;

        if (!account?.stripe_connect_id || !account.payout_enabled) {
          console.warn(`Skipping artist ${artistId} for order ${order.id} — no active Stripe account`);
          continue;
        }

        const effectiveFeePercent = resolveArtistFeePercent(
          account?.custom_fee_percent,
          account?.custom_fee_expires_at,
        );
        const platformFee = platformFeeCents(itemsCents, effectiveFeePercent);
        // Each artist is charged only their own actual label cost — no cross-artist splitting.
        // label_cost_cents is written to the artist's first order_item row by buy-shipping-label.
        const artistLabelCost = (order.order_items as any[])
          .filter((item) => item.artist_id === artistId)
          .reduce((sum, item) => sum + (item.label_cost_cents || 0), 0);
        const transferAmount = itemsCents - platformFee - artistLabelCost;

        if (transferAmount <= 0) continue;

        // Idempotency key prevents duplicate transfers if this order is retried
        await stripe.transfers.create(
          {
            amount: transferAmount,
            currency: "usd",
            destination: account.stripe_connect_id,
            description: "Artyssn marketplace payout",
            metadata: { order_id: order.id, artist_id: artistId },
          },
          { idempotencyKey: `payout-${order.id}-${artistId}` }
        );
      }

      // Mark order and transaction as paid out
      await Promise.all([
        supabase.from("orders").update({ payout_status: "paid" }).eq("id", order.id),
        supabase.from("transactions").update({ payout_status: "paid" }).eq("order_id", order.id),
      ]);

      results.processed.push(order.id);
    } catch (err: any) {
      await captureException(err, { function: "process-payouts", orderId: order.id });
      console.error(`Payout failed for order ${order.id}:`, err.message);
      // Reset to holding so the next run retries it
      await supabase.from("orders").update({ payout_status: "holding" }).eq("id", order.id);
      results.failed.push({ id: order.id, error: err.message });
    }
  }

  console.log("Payout run complete:", JSON.stringify(results));

  return new Response(
    JSON.stringify({ message: "Payout run complete", ...results }),
    { headers: { "Content-Type": "application/json" }, status: 200 }
  );
}

serve(handler);
