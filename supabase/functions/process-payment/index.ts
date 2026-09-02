import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.22.4";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { sendOrderEmails } from "../_shared/orderEmails.ts";
import { priceToCents, platformFeeCents, artistPayoutCents, resolveArtistFeePercent, PLATFORM_FEE_PERCENT } from "../_shared/currency.ts";
import { captureException } from "../_shared/sentry.ts";

const SelectedTierSchema = z.object({
  artistId: z.string().uuid(),
  tier: z.enum(["standard", "faster", "express"]),
  carrier: z.string().max(100),
  service: z.string().max(100),
  rate_id: z.string().max(200),
  shipment_id: z.string().max(200),
  cents: z.number().int().min(0).max(50000),
  delivery_days: z.number().int().nullable().optional(),
});

const PaymentRequestSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      quantity: z.number().int().min(1).max(100),
    })
  ).min(1).max(50),
  shippingInfo: z.object({
    name: z.string().min(1).max(100),
    email: z.string().email(),
    address: z.string().min(1).max(200),
    city: z.string().min(1).max(100),
    state: z.string().length(2),
    zipCode: z.string().regex(/^\d{5}(-\d{4})?$/),
  }),
  artistNotes: z.record(z.string().max(500)).optional().nullable(),
  // Display-only — kept for schema compatibility with older clients, but the
  // actual charge is never computed from this field. See the shipping_quotes
  // lookup below: every non-free-shipping artist group must resolve to a real
  // quote row that calculate-shipping persisted server-side.
  shippingCents: z.number().int().min(0).max(10000).optional(),
  selectedTiers: z.array(SelectedTierSchema).optional().nullable(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export async function handler(req: Request): Promise<Response> {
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

    // Verify auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    if (!await checkRateLimit(supabaseAdmin, user.id, "process-payment")) {
      return rateLimitResponse(corsHeaders);
    }

    // Parse and validate request body
    const parseResult = PaymentRequestSchema.safeParse(await req.json());
    if (!parseResult.success) {
      return new Response(
        JSON.stringify({ error: "Invalid request data", details: parseResult.error.flatten().fieldErrors }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }
    const { items, shippingInfo, artistNotes, selectedTiers } = parseResult.data;

    // ✅ FIXED: query "items" table instead of "products"
    const itemIds = items.map((item) => item.id);
    const { data: dbItems, error: itemsError } = await supabaseAdmin
      .from("items")
      .select("id, artist_id, price, quantity, title, image_url, free_shipping")
      .in("id", itemIds);

    if (itemsError) throw new Error(`Failed to fetch items: ${itemsError.message}`);
    if (!dbItems || dbItems.length === 0) throw new Error("No matching items found in database");

    // Verify active reservations exist for this user — the frontend must call
    // reserve_cart_items before process-payment. This also guards against direct
    // API calls that skip the reservation step.
    const now = new Date().toISOString();
    const { data: reservations } = await supabaseAdmin
      .from("cart_reservations")
      .select("item_id, quantity")
      .eq("user_id", user.id)
      .gt("expires_at", now);

    const reservedMap = new Map((reservations ?? []).map((r: any) => [r.item_id, r.quantity]));

    for (const cartItem of items) {
      const dbItem = dbItems.find((p) => p.id === cartItem.id);
      if (!dbItem) throw new Error(`Item not found: ${cartItem.id}`);
      const reservedQty = reservedMap.get(cartItem.id) ?? 0;
      if (reservedQty < cartItem.quantity) {
        throw new Error(`Your reservation for "${dbItem.title}" has expired or is missing. Please return to checkout and try again.`);
      }
    }

    // Atomically decrement stock for each item. Uses a Postgres function with
    // a conditional UPDATE so stock can never go negative.
    // Track successfully decremented items so we can roll back on partial failure.
    const decrementedItems: Array<{ id: string; quantity: number }> = [];

    for (const cartItem of items) {
      const dbItem = dbItems.find((p) => p.id === cartItem.id)!;
      const { data: decremented, error: decrErr } = await supabaseAdmin.rpc("decrement_item_stock", {
        p_item_id: cartItem.id,
        p_quantity: cartItem.quantity,
      });
      if (decrErr || !decremented) {
        // Restore all items decremented earlier in this loop before surfacing the error.
        for (const rolled of decrementedItems) {
          await supabaseAdmin.rpc("increment_item_stock", {
            p_item_id: rolled.id,
            p_quantity: rolled.quantity,
          });
        }
        throw new Error(`"${dbItem.title}" is no longer available in the requested quantity.`);
      }
      decrementedItems.push({ id: cartItem.id, quantity: cartItem.quantity });
    }

    // Clear this user's reservations — stock is now committed
    await supabaseAdmin.from("cart_reservations").delete().eq("user_id", user.id);

    // Calculate total from DB prices (never trust client-side prices)
    let totalAmount = 0;
    const itemsByArtist: Record<string, any[]> = {};

    for (const cartItem of items) {
      const dbItem = dbItems.find((p) => p.id === cartItem.id);
      if (!dbItem) continue;

      const priceInCents = priceToCents(dbItem.price);
      const itemTotal = priceInCents * cartItem.quantity;
      totalAmount += itemTotal;

      if (!itemsByArtist[dbItem.artist_id]) {
        itemsByArtist[dbItem.artist_id] = [];
      }
      itemsByArtist[dbItem.artist_id].push({
        ...cartItem,
        artistId: dbItem.artist_id,
        dbPrice: dbItem.price,
      });
    }

    // Determine which artists in this order actually require paid shipping.
    // dbItems is already scoped to this cart's item ids, so this is exhaustive.
    const artistsNeedingShipping = new Set(
      dbItems.filter((d) => !d.free_shipping).map((d) => d.artist_id)
    );

    // Shipping cost is never taken from the request body. calculate-shipping
    // persists every real quote it hands back (including the flat-rate
    // fallback used when EasyPost/ship-from-address isn't available) to
    // shipping_quotes as it computes them; here we require the client's
    // selection to match one of those rows and use the DB's cents/carrier/
    // service, not whatever the client claims. This closes a bug where a
    // client could submit shippingCents: 1 (or a forged selectedTiers.cents)
    // and have the artist silently absorb the real shipping cost at
    // buy-shipping-label time.
    const selectedByArtist = new Map((selectedTiers ?? []).map((t) => [t.artistId, t]));
    let quoteRows: Array<{
      artist_id: string; tier: string; carrier: string; service: string;
      rate_id: string; shipment_id: string; cents: number; delivery_days: number | null;
    }> = [];

    if (artistsNeedingShipping.size > 0) {
      const { data: rows, error: quoteError } = await supabaseAdmin
        .from("shipping_quotes")
        .select("artist_id, tier, carrier, service, rate_id, shipment_id, cents, delivery_days")
        .eq("user_id", user.id)
        .gt("expires_at", now)
        .in("artist_id", Array.from(artistsNeedingShipping));

      if (quoteError) throw new Error(`Failed to verify shipping cost: ${quoteError.message}`);
      quoteRows = rows ?? [];
    }

    const verifiedShippingByArtist = new Map<string, {
      tier: string; carrier: string; service: string;
      rate_id: string; shipment_id: string; cents: number; delivery_days: number | null;
    }>();

    for (const artistId of artistsNeedingShipping) {
      const selection = selectedByArtist.get(artistId);
      if (!selection) {
        throw new Error("Missing shipping selection for this order. Please return to checkout and try again.");
      }
      const match = quoteRows.find(
        (q) =>
          q.artist_id === artistId &&
          q.rate_id === selection.rate_id &&
          q.shipment_id === selection.shipment_id &&
          q.tier === selection.tier
      );
      if (!match) {
        throw new Error("Your shipping quote has expired. Please return to checkout and try again.");
      }
      verifiedShippingByArtist.set(artistId, match);
    }

    const shippingAmount = Array.from(verifiedShippingByArtist.values())
      .reduce((sum, q) => sum + q.cents, 0);
    const grandTotal = totalAmount + shippingAmount;

    // Create Stripe payment intent — if this fails, roll back all decremented
    // stock before surfacing the error so inventory isn't silently lost.
    let paymentIntent: Stripe.PaymentIntent;
    try {
      paymentIntent = await stripe.paymentIntents.create({
        amount: grandTotal,
        currency: "usd",
        automatic_payment_methods: { enabled: true },
        metadata: {
          userId: user.id,
          orderItems: JSON.stringify(
            items.map((item) => ({ id: item.id, quantity: item.quantity }))
          ),
        },
      });
    } catch (stripeErr) {
      for (const item of decrementedItems) {
        await supabaseAdmin.rpc("increment_item_stock", {
          p_item_id: item.id,
          p_quantity: item.quantity,
        });
      }
      throw stripeErr;
    }

    // Create order record — payout_eligible_at is set later when delivery is confirmed
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert({
        user_id: user.id,
        total_amount: grandTotal,
        shipping_address: JSON.stringify(shippingInfo),
        destination_state: shippingInfo.state ?? null,
        status: "pending",
        stripe_payment_intent_id: paymentIntent.id,
        payout_status: "holding",
      })
      .select()
      .single();

    if (orderError) throw new Error(`Failed to create order: ${orderError.message}`);

    // One order_fulfillments row per artist in this order — status/shipping/
    // delivery/payout now track at (order, artist) granularity instead of on
    // the shared orders row, so one artist shipping/delivering doesn't flip
    // another artist's still-unshipped item. See 20260724000000_order_fulfillments.sql.
    const fulfillmentRows = Object.keys(itemsByArtist).map((artistId) => ({
      order_id: order.id,
      artist_id: artistId,
      status: "pending",
      payout_status: "holding",
      notes: artistNotes?.[artistId] ?? null,
    }));
    if (fulfillmentRows.length > 0) {
      await supabaseAdmin.from("order_fulfillments").insert(fulfillmentRows);
    }

    // Persist the *verified* shipping quote so Stage C (buy-shipping-label) can
    // enforce carrier/service/rate at label-purchase time. Sourced from
    // verifiedShippingByArtist (shipping_quotes), never from the raw client
    // selectedTiers payload — see the verification block above.
    for (const [artistId, q] of verifiedShippingByArtist) {
      await supabaseAdmin
        .from("order_fulfillments")
        .update({
          quoted_shipment_id: q.shipment_id,
          quoted_rate_id: q.rate_id,
          quoted_carrier: q.carrier,
          quoted_service: q.service,
          quoted_cents: q.cents,
          quoted_tier: q.tier,
        })
        .eq("order_id", order.id)
        .eq("artist_id", artistId);
    }

    // Resolve each artist's effective platform fee rate (custom rate if set and not expired).
    const orderArtistIds = Object.keys(itemsByArtist);
    const { data: artistAccounts } = await supabaseAdmin
      .from("artist_accounts")
      .select("user_id, custom_fee_percent, custom_fee_expires_at")
      .in("user_id", orderArtistIds);

    const accountMap = new Map(
      (artistAccounts ?? []).map((a: { user_id: string; custom_fee_percent: number | null; custom_fee_expires_at: string | null }) => [a.user_id, a])
    );

    // Sum each artist's fee/payout using their own effective rate, then total them for
    // the single transaction record. For multi-artist orders (rare), effective_fee_percent
    // on the transaction stores the rate of the first artist only — the per-artist math
    // above is still correct regardless of what's displayed as "the" rate on that record.
    let platformFee = 0;
    let artistPayout = 0;
    let primaryEffectiveFeePercent = PLATFORM_FEE_PERCENT;

    orderArtistIds.forEach((artistId, index) => {
      const account = accountMap.get(artistId);
      const effectiveFeePercent = resolveArtistFeePercent(
        account?.custom_fee_percent,
        account?.custom_fee_expires_at,
      );
      const artistSubtotal = itemsByArtist[artistId].reduce(
        (sum: number, item: { dbPrice: number; quantity: number }) => sum + priceToCents(item.dbPrice) * item.quantity,
        0,
      );
      platformFee += platformFeeCents(artistSubtotal, effectiveFeePercent);
      artistPayout += artistPayoutCents(artistSubtotal, effectiveFeePercent);
      if (index === 0) primaryEffectiveFeePercent = effectiveFeePercent;
    });

    // Create transaction record
    await supabaseAdmin.from("transactions").insert({
      order_id: order.id,
      customer_id: user.id,
      amount_total: grandTotal,
      platform_fee: platformFee,
      artist_payout: artistPayout,
      effective_fee_percent: primaryEffectiveFeePercent,
      status: "pending",
      stripe_payment_intent_id: paymentIntent.id,
      payout_status: "holding",
    });

    // Create order items
    const orderItems: any[] = [];
    for (const artistId in itemsByArtist) {
      for (const item of itemsByArtist[artistId]) {
        const dbItem = dbItems.find((p) => p.id === item.id);
        orderItems.push({
          order_id: order.id,
          product_id: item.id,
          artist_id: artistId,
          quantity: item.quantity,
          item_price: priceToCents(item.dbPrice),
          item_title: dbItem?.title ?? null,
          item_image_url: dbItem?.image_url ?? null,
        });
      }
    }

   if (orderItems.length > 0) {
      await supabaseAdmin.from("order_items").insert(orderItems);
    }

    // Send order confirmation emails to customer and artist(s).
    // Promise.allSettled ensures a failed email never breaks the order.
    try {
      const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
      const artistIds = [...new Set(orderItems.map((oi) => oi.artist_id))];

      // profiles.username holds the auth email (set by the original signup
      // trigger). profiles.email does not exist as a column.
      const { data: artistProfiles } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, username")
        .in("id", artistIds);

      interface ArtistProfile {
        id: string;
        full_name: string | null;
        username: string | null;
      }
      const profileMap = new Map<string, ArtistProfile>(
        (artistProfiles ?? []).map((p: ArtistProfile) => [p.id, p])
      );

      const shippingAddr =
        typeof order.shipping_address === "string"
          ? JSON.parse(order.shipping_address)
          : order.shipping_address;

      const emailPromises = artistIds.map((artistId) => {
        const artist = profileMap.get(artistId);
        if (!artist?.username) return Promise.resolve();

        const artistItems = orderItems
          .filter((oi) => oi.artist_id === artistId)
          .map((oi) => ({
            name: oi.item_title ?? "Item",
            quantity: oi.quantity,
            price: oi.item_price,
          }));

        const artistSubtotal = artistItems.reduce(
          (sum, i) => sum + i.price * i.quantity,
          0
        );

        return sendOrderEmails({
          orderId: order.id,
          customerName: shippingInfo.name,
          customerEmail: shippingInfo.email,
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
          shippingCents: shippingAmount,
          totalCents: grandTotal,
          notes: artistNotes?.[artistId] ?? undefined,
          siteUrl,
        });
      });

      await Promise.allSettled(emailPromises);

    } catch (emailError) {
      console.error("Order email error (non-fatal):", emailError);
    }

    // Return client secret to frontend
    return new Response(
      JSON.stringify({
        clientSecret: paymentIntent.client_secret,
        orderId: order.id,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );

  } catch (error) {
    await captureException(error, { function: "process-payment" });
    const message = error instanceof Error
      ? error.message
      : "An unexpected error occurred";
    console.error("process-payment error:", error);
    return new Response(
      JSON.stringify({ error: message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      }
    );
  }
}

serve(handler);