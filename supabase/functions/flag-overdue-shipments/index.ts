import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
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
  username: string | null; // holds auth email for existing artists
}

interface OrderItem {
  artist_id: string;
  item_title: string | null;
  quantity: number;
  item_price: number;
}

interface Order {
  id: string;
  created_at: string;
  shipping_address: string | Record<string, string>;
  order_items: OrderItem[];
}

serve(async (req) => {
  // Protect endpoint — only the cron job (or an admin) should call this
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (cronSecret) {
    const auth = req.headers.get("Authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // Fetch paid orders with no tracking, no prior overdue notice, at least 3
  // calendar days old (the business-day filter happens below in TypeScript)
  const cutoff = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

  const { data: orders, error } = await supabase
    .from("orders")
    .select(`
      id,
      created_at,
      shipping_address,
      order_items (
        artist_id,
        item_title,
        quantity,
        item_price
      )
    `)
    .eq("status", "paid")
    .is("tracking_number", null)
    .is("overdue_notified_at", null)
    .lt("created_at", cutoff);

  if (error) {
    await captureException(error, { function: "flag-overdue-shipments" });
    console.error("Failed to fetch candidate orders:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }

  if (!orders || orders.length === 0) {
    console.log("No overdue orders found");
    return new Response(JSON.stringify({ flagged: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Apply the real business-day check — an order is overdue only when today
  // is strictly past its 3-business-day ship-by deadline
  const overdueOrders = (orders as Order[]).filter(
    (o) => new Date() > addBusinessDays(new Date(o.created_at), 3)
  );

  if (overdueOrders.length === 0) {
    console.log("No orders past their business-day deadline yet");
    return new Response(JSON.stringify({ flagged: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Collect all unique artist IDs so we can batch-fetch their profiles
  const artistIds = [
    ...new Set(
      overdueOrders.flatMap((o) => o.order_items.map((i) => i.artist_id))
    ),
  ];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, username")
    .in("id", artistIds);

  const profileMap = new Map<string, ArtistProfile>(
    (profiles ?? []).map((p: ArtistProfile) => [p.id, p])
  );

  let flaggedCount = 0;

  for (const order of overdueOrders) {
    const shippingAddress =
      typeof order.shipping_address === "string"
        ? JSON.parse(order.shipping_address)
        : order.shipping_address;

    // Group items by artist so each artist gets one email per order
    const itemsByArtist = new Map<string, OrderItem[]>();
    for (const item of order.order_items) {
      if (!itemsByArtist.has(item.artist_id)) {
        itemsByArtist.set(item.artist_id, []);
      }
      itemsByArtist.get(item.artist_id)!.push(item);
    }

    const emailPromises: Promise<void>[] = [];

    for (const [artistId, items] of itemsByArtist) {
      const artist = profileMap.get(artistId);
      if (!artist?.username) continue;

      emailPromises.push(
        sendEmail({
          to: artist.username,
          subject: `Action Required — Order #${order.id.replace(/-/g, "").slice(0, 8).toUpperCase()} needs to ship`,
          html: overdueShipmentEmail({
            orderId: order.id,
            artistName: artist.full_name ?? "Artist",
            items: items.map((i) => ({
              name: i.item_title ?? "Item",
              quantity: i.quantity,
              price: i.item_price,
            })),
            shippingAddress,
          }),
        })
      );
    }

    await Promise.allSettled(emailPromises);

    // Stamp the order so it is never re-alerted
    await supabase
      .from("orders")
      .update({ overdue_notified_at: new Date().toISOString() })
      .eq("id", order.id);

    flaggedCount++;
    console.log(`Flagged overdue order ${order.id}`);
  }

  console.log(`Done — flagged ${flaggedCount} overdue order(s)`);
  return new Response(JSON.stringify({ flagged: flaggedCount }), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
