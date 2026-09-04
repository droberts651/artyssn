import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const RETURN_WINDOW_DAYS = 14;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { order_id, reason, is_damaged_in_transit, customer_photo_path } = await req.json();
    if (!order_id || !reason) throw new Error("order_id and reason are required");
    const isDamageClaim = is_damaged_in_transit === true;
    if (isDamageClaim && !customer_photo_path) {
      return new Response(
        JSON.stringify({ error: "A photo is required for damage-in-transit claims" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Verify caller identity from JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (authError || !user) throw new Error("Unauthorized");

    if (!await checkRateLimit(supabase, user.id, "create-return-label")) {
      return rateLimitResponse(corsHeaders);
    }

    // Fetch the order
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, user_id, total_amount, shipping_address, status, created_at, shipped_at")
      .eq("id", order_id)
      .single();

    if (orderError || !order) throw new Error("Order not found");
    if (order.user_id !== user.id) throw new Error("Unauthorized");

    // Prevent duplicate return requests
    const { data: existing } = await supabase
      .from("return_requests")
      .select("id")
      .eq("order_id", order_id)
      .maybeSingle();
    if (existing) throw new Error("A return has already been requested for this order");

    // Fetch order items with product dimensions and artist
    const { data: orderItems, error: itemsError } = await supabase
      .from("order_items")
      .select("product_id, quantity, items:product_id(artist_id, weight_oz, length_in, width_in, height_in)")
      .eq("order_id", order_id);

    if (itemsError || !orderItems?.length) throw new Error("Order items not found");

    // Aggregate weight; use first item's dimensions; default if missing
    const firstItemData = (orderItems[0].items as any);
    const artistId = firstItemData?.artist_id;
    if (!artistId) throw new Error("Could not determine artist for this order");

    // Use the artist's own fulfillment row for delivery status and dates —
    // in a multi-artist order each artist's delivery confirmation is independent.
    const { data: fulfillment, error: fulfillmentError } = await supabase
      .from("order_fulfillments")
      .select("id, status, delivered_at, shipped_at")
      .eq("order_id", order_id)
      .eq("artist_id", artistId)
      .maybeSingle();

    // Fall back to the order row for legacy orders that pre-date Stage 4.
    const fulfillmentStatus = fulfillment?.status ?? order.status;
    if (!["delivered", "completed"].includes(fulfillmentStatus)) {
      throw new Error("Only delivered or completed orders are eligible for return");
    }

    const referenceDate =
      fulfillment?.delivered_at ?? fulfillment?.shipped_at ?? order.shipped_at ?? order.created_at;
    const daysSince = (Date.now() - new Date(referenceDate).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSince > RETURN_WINDOW_DAYS) {
      throw new Error(`Return window has expired (${RETURN_WINDOW_DAYS} days from delivery)`);
    }

    const totalWeightOz = orderItems.reduce((sum: number, oi: any) => {
      return sum + ((oi.items?.weight_oz ?? 8) * (oi.quantity ?? 1));
    }, 0);
    const length = firstItemData?.length_in ?? 6;
    const width  = firstItemData?.width_in  ?? 6;
    const height = firstItemData?.height_in ?? 4;

    // Fetch artist's return address (ship_from_address becomes the "to" for the return)
    const { data: account, error: accountError } = await supabase
      .from("artist_accounts")
      .select("ship_from_address")
      .eq("user_id", artistId)
      .single();

    if (accountError || !account?.ship_from_address) {
      throw new Error("Artist return address is not available");
    }

    const toAddr   = account.ship_from_address; // artist receives the return
    const fromRaw  = typeof order.shipping_address === "string"
      ? JSON.parse(order.shipping_address)
      : order.shipping_address; // customer sends the return

    // Create EasyPost return shipment (customer → artist)
    const shipmentRes = await fetch("https://api.easypost.com/v2/shipments", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(EASYPOST_API_KEY + ":")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shipment: {
          from_address: {
            name:    fromRaw.name,
            street1: fromRaw.address,
            city:    fromRaw.city,
            state:   fromRaw.state,
            zip:     fromRaw.zipCode,
            country: "US",
          },
          to_address: {
            name:    toAddr.name,
            street1: toAddr.street1,
            city:    toAddr.city,
            state:   toAddr.state,
            zip:     toAddr.zip,
            country: "US",
            phone:   toAddr.phone || "",
            email:   toAddr.email || "",
          },
          parcel: { length, width, height, weight: totalWeightOz },
          options: { is_return: true },
        },
      }),
    });

    const shipment = await shipmentRes.json();
    if (!shipmentRes.ok) throw new Error(shipment.error?.message || "Failed to create return shipment");

    const rates = (shipment.rates || []).filter((r: any) => r.id && r.rate);
    if (!rates.length) throw new Error("No return shipping rates available for this address");

    // Prefer cheapest ground/standard rate, fall back to overall cheapest
    const sorted = [...rates].sort((a: any, b: any) => parseFloat(a.rate) - parseFloat(b.rate));
    const groundRate = sorted.find((r: any) => /ground|first|priority/i.test(r.service)) ?? sorted[0];

    // Purchase the label
    const buyRes = await fetch(`https://api.easypost.com/v2/shipments/${shipment.id}/buy`, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(EASYPOST_API_KEY + ":")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ rate: { id: groundRate.id } }),
    });

    const bought = await buyRes.json();
    if (!buyRes.ok) throw new Error(bought.error?.message || "Failed to purchase return label");

    const labelUrl       = bought.postage_label?.label_url ?? null;
    const trackingNumber = bought.tracking_code ?? null;
    const rawLabelCostCents = bought.selected_rate?.rate
      ? Math.round(parseFloat(bought.selected_rate.rate) * 100)
      : Math.round(parseFloat(groundRate.rate) * 100);

    // Damage claims go to pending_review — the label is provided free of charge
    // but refund_amount_cents is left null until an admin approves the claim.
    // The claimed amount is stored separately so admins can see what's being requested.
    // Standard returns settle immediately: refund = order total minus label cost.
    const labelCostCents          = isDamageClaim ? 0 : rawLabelCostCents;
    const claimedRefundAmountCents = isDamageClaim ? order.total_amount : null;
    const refundAmountCents        = isDamageClaim
      ? null
      : Math.max(0, order.total_amount - rawLabelCostCents);
    const returnStatus             = isDamageClaim ? "pending_review" : "label_issued";

    // Save return request record — include artist_id so process-refund can
    // cancel the correct fulfillment row without re-scanning order_items.
    const { error: insertError } = await supabase
      .from("return_requests")
      .insert({
        order_id,
        artist_id: artistId,
        user_id: user.id,
        reason,
        status: returnStatus,
        return_label_url: labelUrl,
        return_tracking_number: trackingNumber,
        label_cost_cents: labelCostCents,
        refund_amount_cents: refundAmountCents,
        claimed_refund_amount_cents: claimedRefundAmountCents,
        is_full_refund: isDamageClaim,
        carrier_claim_needed: isDamageClaim,
        customer_photo_path: customer_photo_path ?? null,
      });

    if (insertError) throw new Error("Failed to save return request — please try again");

    // Mark only this artist's fulfillment row as return_requested.
    // Other artists in the same order are unaffected.
    if (fulfillment?.id) {
      await supabase
        .from("order_fulfillments")
        .update({ status: "return_requested" })
        .eq("id", fulfillment.id);
    } else {
      // Legacy fallback for orders that pre-date order_fulfillments
      await supabase.from("orders").update({ status: "return_requested" }).eq("id", order_id);
    }

    return new Response(
      JSON.stringify({
        label_url: labelUrl,
        tracking_number: trackingNumber,
        label_cost_cents: labelCostCents,
        refund_amount_cents: refundAmountCents,
        claimed_refund_amount_cents: claimedRefundAmountCents,
        is_full_refund: isDamageClaim,
        carrier_claim_needed: isDamageClaim,
        pending_review: isDamageClaim,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err: any) {
    await captureException(err, { function: "create-return-label" });
    console.error("create-return-label error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
