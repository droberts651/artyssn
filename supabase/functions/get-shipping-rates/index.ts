import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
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
    const { order_id, artist_id, weight, length, width, height } = await req.json();

    // ── EasyPost ──────────────────────────────────────────────────────────────
    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("shipping_address")
      .eq("id", order_id)
      .single();

    if (orderError || !order) throw new Error("Order not found");

    const { data: account, error: accountError } = await supabase
      .from("artist_accounts")
      .select("ship_from_address")
      .eq("user_id", artist_id)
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
    if (!res.ok) throw new Error(shipment.error?.message || JSON.stringify(shipment));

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
