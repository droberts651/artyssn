import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ── Clients ───────────────────────────────────────────────────────────────
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    // ── Auth ──────────────────────────────────────────────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    if (!await checkRateLimit(supabaseAdmin, user.id, "get-shipping-rates")) {
      return rateLimitResponse(corsHeaders);
    }

    // ── Body ──────────────────────────────────────────────────────────────────
    // artist_id is not destructured — we use user.id from the verified JWT instead
    // of trusting the client to self-report which artist they are.
    const { order_id, weight, length, width, height } = await req.json();

    if (!order_id) {
      return new Response(JSON.stringify({ error: "Missing required field: order_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── EasyPost ──────────────────────────────────────────────────────────────
    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;

    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .select("shipping_address")
      .eq("id", order_id)
      .single();

    if (orderError || !order) throw new Error("Order not found");

    // Ownership check: caller must be an artist with items in this order.
    // This also prevents leaking the customer's shipping_address to non-participants.
    const { data: ownerCheck } = await supabaseAdmin
      .from("order_items")
      .select("id")
      .eq("order_id", order_id)
      .eq("artist_id", user.id)
      .limit(1);

    if (!ownerCheck || ownerCheck.length === 0) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: account, error: accountError } = await supabaseAdmin
      .from("artist_accounts")
      .select("ship_from_address")
      .eq("user_id", user.id)
      .single();

    if (accountError || !account?.ship_from_address) {
      throw new Error("Ship-from address not set. Please update your profile first.");
    }

    const toAddr = typeof order.shipping_address === "string"
      ? JSON.parse(order.shipping_address)
      : order.shipping_address;

    const fromAddr = account.ship_from_address;

    const res = await fetch("https://api.easypost.com/v2/shipments", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(EASYPOST_API_KEY + ":")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shipment: {
          from_address: {
            name: fromAddr.name,
            street1: fromAddr.street1,
            city: fromAddr.city,
            state: fromAddr.state,
            zip: fromAddr.zip,
            country: "US",
            phone: fromAddr.phone || "",
            email: fromAddr.email || "",
          },
          to_address: {
            name: toAddr.name,
            street1: toAddr.address,
            city: toAddr.city,
            state: toAddr.state,
            zip: toAddr.zipCode,
            country: "US",
          },
          parcel: {
            length,
            width,
            height,
            weight, // oz
          },
        },
      }),
    });

    const shipment = await res.json();
    if (!res.ok) throw new Error(shipment.error?.message || "Failed to retrieve shipping rates — please try again");

    // Persist the EasyPost shipment_id so buy-shipping-label can verify the
    // client passes the rate from the shipment actually created for this order.
    await supabaseAdmin
      .from("order_fulfillments")
      .update({ easypost_shipment_id: shipment.id })
      .eq("order_id", order_id)
      .eq("artist_id", user.id);

    const rates = (shipment.rates || [])
      .filter((r: any) => r.id && r.rate)
      .map((r: any) => ({
        rate_id: r.id,
        shipment_id: shipment.id,
        provider: r.carrier,
        servicelevel_name: r.service,
        amount: r.rate,
        currency: r.currency,
        estimated_days: r.delivery_days,
      }))
      .sort((a: any, b: any) => parseFloat(a.amount) - parseFloat(b.amount));

    return new Response(JSON.stringify({ rates }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

    // ── Shippo (kept for reference) ───────────────────────────────────────────
    // const SHIPPO_API_KEY = Deno.env.get("SHIPPO_API_KEY")!;
    //
    // const res = await fetch("https://api.goshippo.com/shipments/", {
    //   method: "POST",
    //   headers: {
    //     "Authorization": `ShippoToken ${SHIPPO_API_KEY}`,
    //     "Content-Type": "application/json",
    //   },
    //   body: JSON.stringify({
    //     address_from: {
    //       name: fromAddr.name,
    //       street1: fromAddr.street1,
    //       city: fromAddr.city,
    //       state: fromAddr.state,
    //       zip: fromAddr.zip,
    //       country: "US",
    //       phone: fromAddr.phone || "",
    //       email: fromAddr.email || "",
    //     },
    //     address_to: {
    //       name: toAddr.name,
    //       street1: toAddr.address,
    //       city: toAddr.city,
    //       state: toAddr.state,
    //       zip: toAddr.zipCode,
    //       country: "US",
    //     },
    //     parcels: [{
    //       length: String(length),
    //       width: String(width),
    //       height: String(height),
    //       distance_unit: "in",
    //       weight: String(weight),
    //       mass_unit: "oz",
    //     }],
    //     async: false,
    //   }),
    // });
    //
    // const shipment = await res.json();
    // if (!res.ok) throw new Error(JSON.stringify(shipment));
    //
    // const rates = (shipment.rates || [])
    //   .filter((r: any) => r.object_id && r.amount)
    //   .map((r: any) => ({
    //     object_id: r.object_id,
    //     provider: r.provider,
    //     servicelevel_name: r.servicelevel?.name,
    //     amount: r.amount,
    //     currency: r.currency,
    //     estimated_days: r.estimated_days,
    //   }))
    //   .sort((a: any, b: any) => parseFloat(a.amount) - parseFloat(b.amount));
    // ─────────────────────────────────────────────────────────────────────────

  } catch (err: any) {
    await captureException(err, { function: "get-shipping-rates" });
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
