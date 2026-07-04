import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { order_id } = await req.json();
    if (!order_id) throw new Error("Missing order_id");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Fetch order details
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, user_id, tracking_number, carrier, shipped_at, shipping_address")
      .eq("id", order_id)
      .single();

    if (orderError || !order) throw new Error("Order not found");
    if (!order.tracking_number) throw new Error("No tracking number on order");

    // Fetch order items
    const { data: orderItems } = await supabase
      .from("order_items")
      .select("item_title, item_image_url, quantity, item_price")
      .eq("order_id", order_id);

    // Get customer email
    const { data: { user: customer } } = await supabase.auth.admin.getUserById(order.user_id);
    if (!customer?.email) throw new Error("No customer email");

    const shippingAddress = typeof order.shipping_address === "string"
      ? JSON.parse(order.shipping_address)
      : order.shipping_address;

    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
    const trackUrl = trackingUrl(order.carrier || "", order.tracking_number);

    // Build items rows HTML
    const itemRows = (orderItems || []).map((item: any) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;">
          <div style="font-size:14px;font-weight:600;color:#111;">${item.item_title || "Item"}</div>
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
        subject: "Your order has shipped!",
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#333;">
            <div style="background:#4A90A4;padding:24px 32px;border-radius:8px 8px 0 0;">
              <h1 style="color:white;margin:0;font-size:22px;">Your order is on its way!</h1>
            </div>
            <div style="background:#fff;padding:24px 32px;border:1px solid #e5e7eb;border-top:none;">
              <p style="margin:0 0 20px;font-size:15px;color:#374151;">
                Great news — your Artyssn order has shipped. Here's your tracking information:
              </p>

              <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px 20px;margin-bottom:24px;">
                <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Carrier</div>
                <div style="font-size:15px;font-weight:600;color:#111;margin-bottom:14px;">${order.carrier || "Carrier"}</div>
                <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Tracking Number</div>
                <div style="font-size:15px;font-weight:600;color:#111;font-family:monospace;">${order.tracking_number}</div>
              </div>

              <a href="${trackUrl}" style="display:inline-block;background:#4A90A4;color:white;padding:12px 28px;border-radius:6px;text-decoration:none;font-weight:600;font-size:15px;margin-bottom:28px;">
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
                  ${shippingAddress?.name || ""}<br/>
                  ${shippingAddress?.address || ""}<br/>
                  ${shippingAddress?.city || ""}, ${shippingAddress?.state || ""} ${shippingAddress?.zipCode || ""}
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
      console.log("Shipment notification sent to:", customer.email);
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
});
