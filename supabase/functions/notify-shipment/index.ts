import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { verifyServiceRole } from "../_shared/verifyServiceRole.ts";
import { escapeHtml } from "../_shared/escapeHtml.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function trackingUrl(carrier: string, trackingNumber: string): string {
  const c = carrier.toLowerCase();
  if (c.includes("usps")) return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${trackingNumber}`;
  if (c.includes("ups")) return `https://www.ups.com/track?tracknum=${trackingNumber}`;
  if (c.includes("fedex")) return `https://www.fedex.com/fedextrack/?trknbr=${trackingNumber}`;
  if (c.includes("dhl")) return `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${trackingNumber}`;
  return `https://www.17track.net/en/track#nums=${trackingNumber}`;
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Internal-only — called by buy-shipping-label with the service-role key
  // as its bearer token, never directly by a customer/artist request. Not
  // in config.toml, so verify_jwt=true (the gateway default) applies, but
  // that only checks for *some* valid Supabase JWT — the public anon key
  // passes it. Require the service-role key specifically so an arbitrary
  // caller can't re-trigger this (and re-send the shipped email) for any
  // order id at will.
  if (!verifyServiceRole(req)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { order_id, artist_id } = await req.json();
    if (!order_id) throw new Error("Missing order_id");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Fetch order for customer info and shipping address
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, user_id, shipping_address")
      .eq("id", order_id)
      .single();

    if (orderError || !order) throw new Error("Order not found");

    // Fetch this artist's fulfillment row for tracking/carrier info.
    // Fall back to the orders row if artist_id not provided (pre-Stage-4 data).
    let trackingNumber: string | null = null;
    let carrierName: string | null = null;
    let storeName: string | null = null;

    if (artist_id) {
      const { data: fulfillment } = await supabase
        .from("order_fulfillments")
        .select("tracking_number, carrier")
        .eq("order_id", order_id)
        .eq("artist_id", artist_id)
        .maybeSingle();

      trackingNumber = fulfillment?.tracking_number ?? null;
      carrierName = fulfillment?.carrier ?? null;

      const { data: account } = await supabase
        .from("artist_accounts")
        .select("store_name")
        .eq("user_id", artist_id)
        .maybeSingle();

      storeName = account?.store_name ?? null;
    } else {
      // Legacy path — no artist_id means single-artist order on old schema
      const { data: legacyOrder } = await supabase
        .from("orders")
        .select("tracking_number, carrier")
        .eq("id", order_id)
        .single();
      trackingNumber = legacyOrder?.tracking_number ?? null;
      carrierName = legacyOrder?.carrier ?? null;
    }

    if (!trackingNumber) throw new Error("No tracking number on fulfillment");

    // Fetch only this artist's items, or all items if no artist scoping
    const itemsQuery = supabase
      .from("order_items")
      .select("item_title, item_image_url, quantity, item_price")
      .eq("order_id", order_id);

    if (artist_id) itemsQuery.eq("artist_id", artist_id);

    const { data: orderItems } = await itemsQuery;

    // Get customer email
    const { data: { user: customer } } = await supabase.auth.admin.getUserById(order.user_id);
    if (!customer?.email) throw new Error("No customer email");

    const shippingAddress = typeof order.shipping_address === "string"
      ? JSON.parse(order.shipping_address)
      : order.shipping_address;

    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
    const trackUrl = trackingUrl(carrierName || "", trackingNumber);
    const fromLabel = storeName || "Artyssn";

    // All of the above (store name, carrier/tracking as entered at
    // label-purchase time, item titles, the customer's own shipping
    // address) is user-controlled content — escape before interpolating
    // into HTML.
    const safeFromLabel = escapeHtml(fromLabel);
    const safeCarrierName = escapeHtml(carrierName || "Carrier");
    const safeTrackingNumber = escapeHtml(trackingNumber);
    const safeTrackUrl = escapeHtml(trackUrl);
    const safeShipName = escapeHtml(shippingAddress?.name || "");
    const safeShipAddress = escapeHtml(shippingAddress?.address || "");
    const safeShipCity = escapeHtml(shippingAddress?.city || "");
    const safeShipState = escapeHtml(shippingAddress?.state || "");
    const safeShipZip = escapeHtml(shippingAddress?.zipCode || "");

    const itemRows = (orderItems || []).map((item: any) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;">
          <div style="font-size:14px;font-weight:600;color:#111;">${escapeHtml(item.item_title || "Item")}</div>
          <div style="font-size:13px;color:#6b7280;">Qty: ${item.quantity}</div>
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;text-align:right;font-size:14px;color:#111;">
          $${((item.item_price / 100) * item.quantity).toFixed(2)}
        </td>
      </tr>
    `).join("");

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Artyssn <orders@artyssn.com>",
        reply_to: "support@artyssn.com",
        to: [customer.email],
        subject: `Your order from ${fromLabel} has shipped!`,
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#333;">
            <div style="background:#4A90A4;padding:24px 32px;border-radius:8px 8px 0 0;">
              <h1 style="color:white;margin:0;font-size:22px;">Your order is on its way!</h1>
            </div>
            <div style="background:#fff;padding:24px 32px;border:1px solid #e5e7eb;border-top:none;">
              <p style="margin:0 0 20px;font-size:15px;color:#374151;">
                Great news — your items from <strong>${safeFromLabel}</strong> have shipped. Here's your tracking information:
              </p>

              <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px 20px;margin-bottom:24px;">
                <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Carrier</div>
                <div style="font-size:15px;font-weight:600;color:#111;margin-bottom:14px;">${safeCarrierName}</div>
                <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Tracking Number</div>
                <div style="font-size:15px;font-weight:600;color:#111;font-family:monospace;">${safeTrackingNumber}</div>
              </div>

              <a href="${safeTrackUrl}" style="display:inline-block;background:#4A90A4;color:white;padding:12px 28px;border-radius:6px;text-decoration:none;font-weight:600;font-size:15px;margin-bottom:28px;">
                Track Your Package
              </a>

              ${itemRows.length > 0 ? `
              <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
                <thead>
                  <tr>
                    <th style="text-align:left;font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;padding-bottom:8px;border-bottom:2px solid #e5e7eb;">Items</th>
                    <th style="text-align:right;font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;padding-bottom:8px;border-bottom:2px solid #e5e7eb;">Price</th>
                  </tr>
                </thead>
                <tbody>${itemRows}</tbody>
              </table>
              ` : ""}

              <div style="margin-bottom:20px;">
                <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">Shipping To</div>
                <div style="font-size:14px;color:#374151;">
                  ${safeShipName}<br/>
                  ${safeShipAddress}<br/>
                  ${safeShipCity}, ${safeShipState} ${safeShipZip}
                </div>
              </div>

              <a href="${siteUrl}/account/orders" style="font-size:14px;color:#4A90A4;text-decoration:none;">View your orders on Artyssn &rarr;</a>
            </div>
            <div style="padding:16px 32px;font-size:12px;color:#9ca3af;">
              You're receiving this because you placed an order on Artyssn.
            </div>
          </div>
        `,
      }),
    });

    if (!emailRes.ok) {
      console.log("Resend error:", await emailRes.text());
    } else {
      console.log("Shipment notification sent to:", customer.email, "for artist:", artist_id);
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err: any) {
    await captureException(err, { function: "notify-shipment" });
    console.log("notify-shipment error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

serve(handler);
