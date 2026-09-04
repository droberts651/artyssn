import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { verifyCronBearer } from "../_shared/cronAuth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendEmail } from "../_shared/resend.ts";
import { overdueShipmentEmail } from "../_shared/overdueShipmentEmail.ts";

// Returns the date that is `days` business days after `start` (skips Sat/Sun)
function addBusinessDays(start: Date, days: number): Date {
  const result = new Date(start);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return result;
}

interface ArtistProfile {
  id: string;
  full_name: string | null;
  username: string | null;
}

interface OrderItem {
  order_id: string;
  artist_id: string;
  item_title: string | null;
  quantity: number;
  item_price: number;
}

serve(async (req) => {
  // Protect endpoint — only the cron job should call this. Fails closed: a
  // missing CRON_SECRET rejects every request rather than leaving this open.
  if (!(await verifyCronBearer(req))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // Find per-artist fulfillment rows that are unshipped and not yet alerted.
  // A 3-day calendar cutoff pre-filters candidates; the business-day check
  // below is the real gate.
  const cutoff = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

  const { data: fulfillments, error: fulfillmentsError } = await supabase
    .from("order_fulfillments")
    .select("id, order_id, artist_id")
    .in("status", ["pending", "paid", "processing"])
    .is("tracking_number", null)
    .is("overdue_notified_at", null);

  if (fulfillmentsError) {
    await captureException(fulfillmentsError, { function: "flag-overdue-shipments" });
    console.error("Failed to fetch candidate fulfillments:", fulfillmentsError.message);
    return new Response(JSON.stringify({ error: fulfillmentsError.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }

  if (!fulfillments || fulfillments.length === 0) {
    console.log("No overdue fulfillments found");
    return new Response(JSON.stringify({ flagged: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Batch-fetch the orders and items we need
  const orderIds = [...new Set(fulfillments.map((f: any) => f.order_id))];

  const [ordersRes, itemsRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, created_at, shipping_address")
      .in("id", orderIds)
      .lt("created_at", cutoff),
    supabase
      .from("order_items")
      .select("order_id, artist_id, item_title, quantity, item_price")
      .in("order_id", orderIds),
  ]);

  if (ordersRes.error) {
    await captureException(ordersRes.error, { function: "flag-overdue-shipments" });
    return new Response(JSON.stringify({ error: ordersRes.error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }

  const ordersMap = new Map<string, { created_at: string; shipping_address: string | Record<string, string> }>(
    (ordersRes.data || []).map((o: any) => [o.id, o])
  );
  const allItems: OrderItem[] = (itemsRes.data || []) as OrderItem[];

  // Apply the real business-day check — only alert when strictly past deadline
  const overdueFulfillments = fulfillments.filter((f: any) => {
    const order = ordersMap.get(f.order_id);
    if (!order) return false; // order not in cutoff window yet
    return new Date() > addBusinessDays(new Date(order.created_at), 3);
  });

  if (overdueFulfillments.length === 0) {
    console.log("No fulfillments past their business-day deadline yet");
    return new Response(JSON.stringify({ flagged: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Batch-fetch artist profiles
  const artistIds = [...new Set(overdueFulfillments.map((f: any) => f.artist_id))];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, username")
    .in("id", artistIds);

  const profileMap = new Map<string, ArtistProfile>(
    (profiles ?? []).map((p: ArtistProfile) => [p.id, p])
  );

  const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
  let flaggedCount = 0;

  for (const fulfillment of overdueFulfillments) {
    const order = ordersMap.get(fulfillment.order_id);
    if (!order) continue;

    const artist = profileMap.get(fulfillment.artist_id);
    if (!artist?.username) continue;

    const shippingAddress =
      typeof order.shipping_address === "string"
        ? JSON.parse(order.shipping_address)
        : order.shipping_address;

    const artistItems = allItems.filter(
      (i) => i.order_id === fulfillment.order_id && i.artist_id === fulfillment.artist_id
    );

    if (artistItems.length === 0) continue;

    await sendEmail({
      to: artist.username,
      subject: `Action Required — Order #${fulfillment.order_id.replace(/-/g, "").slice(0, 8).toUpperCase()} needs to ship`,
      html: overdueShipmentEmail({
        orderId: fulfillment.order_id,
        artistName: artist.full_name ?? "Artist",
        items: artistItems.map((i) => ({
          name: i.item_title ?? "Item",
          quantity: i.quantity,
          price: i.item_price,
        })),
        shippingAddress,
        siteUrl,
      }),
    });

    // Stamp this artist's fulfillment row so they aren't re-alerted
    await supabase
      .from("order_fulfillments")
      .update({ overdue_notified_at: new Date().toISOString() })
      .eq("id", fulfillment.id);

    flaggedCount++;
    console.log(`Flagged overdue fulfillment ${fulfillment.id} (order ${fulfillment.order_id}, artist ${fulfillment.artist_id})`);
  }

  console.log(`Done — flagged ${flaggedCount} overdue fulfillment(s)`);
  return new Response(JSON.stringify({ flagged: flaggedCount }), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
