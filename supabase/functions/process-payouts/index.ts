import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PLATFORM_FEE_PERCENT = 15;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    // Fetch completed transactions with their order items
    const { data: pendingTransactions, error: txError } = await supabaseAdmin
      .from("transactions")
      .select(`
        id,
        order_id,
        stripe_payment_intent_id,
        order_items (
          product_id,
          artist_id,
          quantity,
          item_price
        )
      `)
      .eq("status", "completed");

    if (txError) throw new Error(`Failed to fetch transactions: ${txError.message}`);
    if (!pendingTransactions || pendingTransactions.length === 0) {
      return new Response(
        JSON.stringify({ message: "No pending payouts" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    // Fetch label costs for all orders in these transactions
    const orderIds = pendingTransactions.map((t: any) => t.order_id).filter(Boolean);
    const { data: ordersData } = await supabaseAdmin
      .from("orders")
      .select("id, label_cost_cents")
      .in("id", orderIds);

    const labelCostByOrder: Record<string, number> = {};
    for (const order of ordersData || []) {
      labelCostByOrder[order.id] = order.label_cost_cents || 0;
    }

    // Calculate net payout per artist across all transactions
    const payoutsByArtist: Record<string, number> = {};

    for (const transaction of pendingTransactions) {
      const orderItems: any[] = transaction.order_items || [];
      const labelCostCents = labelCostByOrder[transaction.order_id] || 0;

      // Calculate each artist's gross item total for this order
      const artistItemTotals: Record<string, number> = {};
      let orderGrossTotal = 0;

      for (const item of orderItems) {
        if (!item.artist_id) continue;
        const itemTotal = item.quantity * item.item_price;
        artistItemTotals[item.artist_id] = (artistItemTotals[item.artist_id] || 0) + itemTotal;
        orderGrossTotal += itemTotal;
      }

      // Net payout per artist = item earnings - platform fee - proportional label cost
      for (const [artistId, itemTotal] of Object.entries(artistItemTotals)) {
        const platformFee = Math.round((itemTotal * PLATFORM_FEE_PERCENT) / 100);
        const grossEarnings = itemTotal - platformFee;

        // Deduct this artist's share of the label cost, proportional to their item value
        const labelShare = orderGrossTotal > 0
          ? Math.round(labelCostCents * (itemTotal / orderGrossTotal))
          : 0;

        const netEarnings = grossEarnings - labelShare;

        if (!payoutsByArtist[artistId]) payoutsByArtist[artistId] = 0;
        payoutsByArtist[artistId] += netEarnings;
      }
    }

    // Fetch Stripe Connect IDs for all artists owed money
    const artistIds = Object.keys(payoutsByArtist).filter((id) => payoutsByArtist[id] > 0);
    const { data: artistAccounts } = await supabaseAdmin
      .from("artist_accounts")
      .select("user_id, stripe_connect_id")
      .in("user_id", artistIds);

    const transfers: any[] = [];

    for (const account of artistAccounts || []) {
      const amount = payoutsByArtist[account.user_id];
      if (!amount || amount <= 0 || !account.stripe_connect_id) continue;

      const transfer = await stripe.transfers.create({
        amount,
        currency: "usd",
        destination: account.stripe_connect_id,
        description: "Artyssn marketplace payout",
      });

      transfers.push({
        artist_id: account.user_id,
        amount,
        stripe_transfer_id: transfer.id,
      });
    }

    // Mark transactions as paid out
    await supabaseAdmin
      .from("transactions")
      .update({ status: "paid_out" })
      .in("id", pendingTransactions.map((t: any) => t.id));

    return new Response(
      JSON.stringify({ message: "Payouts processed", payouts: transfers.length, transfers }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );

  } catch (error: any) {
    console.error("process-payouts error:", error.message);
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});
