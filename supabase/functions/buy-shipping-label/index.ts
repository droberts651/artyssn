import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ── Auth ──────────────────────────────────────────────────────────────────
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Parse & validate body ─────────────────────────────────────────────────
    const { rate_id, shipment_id, order_id, carrier, declared_value } = await req.json();
    console.log("Input:", { rate_id, shipment_id, order_id, carrier, declared_value });

    if (!order_id || !rate_id || !shipment_id) {
      return new Response(JSON.stringify({ error: "Missing required fields: order_id, rate_id, shipment_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;

    // ── Ownership check ───────────────────────────────────────────────────────
    // SECURITY TODO (pre-launch): shipment_id/rate_id are not verified to belong
    // to this order. A malicious artist could pass a rate from a cheaper/different
    // shipment. Fix: store the EasyPost shipment_id on the order when rates are
    // fetched (in calculate-shipping), then verify it matches here before purchasing.
    // Risk is financial (Artyssn pays for the label) not data integrity.
    // Confirm the caller is an artist who has items in this order.
    const { data: ownerCheck } = await supabase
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

    const res = await fetch(`https://api.easypost.com/v2/shipments/${shipment_id}/buy`, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(EASYPOST_API_KEY + ":")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        rate: { id: rate_id },
      }),
    });

    const shipment = await res.json();
    console.log("EasyPost buy status:", res.status);
    console.log("EasyPost tracking_code:", shipment.tracking_code);
    console.log("EasyPost label_url:", shipment.postage_label?.label_url);

    if (!res.ok) {
      const msg = shipment.error?.message || JSON.stringify(shipment);
      console.log("EasyPost error:", msg);
      throw new Error(msg);
    }

    const labelUrl = shipment.postage_label?.label_url;
    const trackingNumber = shipment.tracking_code;
    const carrierName = carrier ||
      (shipment.selected_rate
        ? `${shipment.selected_rate.carrier} ${shipment.selected_rate.service}`
        : null);

    // Record the actual label cost so it can be deducted from artist payout
    const labelCostCents = shipment.selected_rate?.rate
      ? Math.round(parseFloat(shipment.selected_rate.rate) * 100)
      : 0;

    let insuranceId: string | null = null;
    let insuranceAmountCents = 0;
    if (declared_value && declared_value > 0) {
      try {
        const insRes = await fetch("https://api.easypost.com/v2/insurances", {
          method: "POST",
          headers: {
            "Authorization": `Basic ${btoa(EASYPOST_API_KEY + ":")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            insurance: {
              to_address: { id: shipment.to_address?.id },
              from_address: { id: shipment.from_address?.id },
              tracking_code: trackingNumber,
              carrier: shipment.selected_rate?.carrier ?? (carrier?.split(" ")[0] ?? ""),
              amount: declared_value,
            },
          }),
        });
        const ins = await insRes.json();
        if (insRes.ok) {
          insuranceId = ins.id ?? null;
          insuranceAmountCents = Math.round(parseFloat(ins.amount ?? "0") * 100);
          console.log("EasyPost insurance:", ins.id, "for", ins.amount);
        } else {
          console.log("EasyPost insurance error:", JSON.stringify(ins));
        }
      } catch (insErr: any) {
        console.log("Insurance call failed:", insErr.message);
      }
    }

    const shippedAt = new Date().toISOString();

    // Write to this artist's fulfillment row — per-artist source of truth.
    const fulfillmentPayload: any = {
      status: "shipped",
      tracking_number: trackingNumber,
      shipped_at: shippedAt,
      label_cost_cents: labelCostCents,
      updated_at: shippedAt,
    };
    if (labelUrl) fulfillmentPayload.label_url = labelUrl;
    if (carrierName) fulfillmentPayload.carrier = carrierName;
    if (insuranceId) {
      fulfillmentPayload.insurance_id = insuranceId;
      fulfillmentPayload.insurance_amount_cents = insuranceAmountCents;
    }

    const { error: fulfillmentError } = await supabase
      .from("order_fulfillments")
      .update(fulfillmentPayload)
      .eq("order_id", order_id)
      .eq("artist_id", user.id);

    if (fulfillmentError) {
      console.log("Fulfillment update error:", fulfillmentError.message);
      throw new Error(fulfillmentError.message);
    }

    // Aggregate: only flip orders.status to "shipped" once every artist
    // in this order has shipped. Mixed orders stay at their current status.
    const { data: allFulfillments } = await supabase
      .from("order_fulfillments")
      .select("status")
      .eq("order_id", order_id);

    const ADVANCED = ["shipped", "delivered", "completed"];
    const allShipped = allFulfillments?.every((f: { status: string }) => ADVANCED.includes(f.status)) ?? false;

    const ordersPayload: any = {
      tracking_number: trackingNumber,
      shipped_at: shippedAt,
    };
    if (labelUrl) ordersPayload.label_url = labelUrl;
    if (carrierName) ordersPayload.carrier = carrierName;
    if (allShipped) ordersPayload.status = "shipped";

    const { error: updateError } = await supabase
      .from("orders")
      .update(ordersPayload)
      .eq("id", order_id);

    if (updateError) {
      console.log("DB update error:", updateError.message);
      throw new Error(updateError.message);
    }

    // Record this artist's label cost on their first order_item row for this order.
    // Writing to only the first row (ownerCheck[0].id) ensures the cost isn't
    // duplicated across multiple items from the same artist — process-payouts sums
    // all label_cost_cents for the artist and would over-count if each row held the value.
    if (labelCostCents > 0 && ownerCheck && ownerCheck.length > 0) {
      const { error: itemsUpdateError } = await supabase
        .from("order_items")
        .update({ label_cost_cents: labelCostCents })
        .eq("id", ownerCheck[0].id);

      if (itemsUpdateError) {
        console.error("Failed to record label cost on order_items:", itemsUpdateError.message);
        await captureException(itemsUpdateError, { function: "buy-shipping-label", order_id, artist_id: user.id });
      }
    }

    // Fire-and-forget shipment notification — don't let email failure block the response
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    fetch(`${supabaseUrl}/functions/v1/notify-shipment`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ order_id }),
    }).catch((e) => console.log("notify-shipment fire-and-forget error:", e.message));

    return new Response(
      JSON.stringify({ label_url: labelUrl, tracking_number: trackingNumber, label_cost_cents: labelCostCents, ...(insuranceAmountCents > 0 && { insurance_amount_cents: insuranceAmountCents }) }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

    // ── Shippo (kept for reference) ───────────────────────────────────────────
    // const { rate_object_id, order_id, carrier } = await req.json();
    // const SHIPPO_API_KEY = Deno.env.get("SHIPPO_API_KEY")!;
    //
    // const res = await fetch("https://api.goshippo.com/transactions/", {
    //   method: "POST",
    //   headers: {
    //     "Authorization": `ShippoToken ${SHIPPO_API_KEY}`,
    //     "Content-Type": "application/json",
    //   },
    //   body: JSON.stringify({
    //     rate: rate_object_id,
    //     label_file_type: "PDF",
    //     async: false,
    //   }),
    // });
    //
    // const transaction = await res.json();
    // if (!res.ok || transaction.status !== "SUCCESS") {
    //   throw new Error(transaction.messages?.[0]?.text || transaction.detail || JSON.stringify(transaction));
    // }
    //
    // const updatePayload: any = {
    //   tracking_number: transaction.tracking_number,
    //   shipped_at: new Date().toISOString(),
    //   status: "shipped",
    // };
    // if (transaction.label_url) updatePayload.label_url = transaction.label_url;
    // if (carrier) updatePayload.carrier = carrier;
    // ─────────────────────────────────────────────────────────────────────────

  } catch (err: any) {
    await captureException(err, { function: "buy-shipping-label" });
    console.log("Caught error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

serve(handler);
