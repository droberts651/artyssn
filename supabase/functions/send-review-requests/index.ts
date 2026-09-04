import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendEmail } from "../_shared/resend.ts";
import { reviewRequestEmail } from "../_shared/reviewRequestEmail.ts";
import { verifyCronBearer } from "../_shared/cronAuth.ts";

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

  const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

  // Fetch eligible orders: delivered 3+ days ago, no review email sent yet
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select(`
      id, user_id, delivered_at, shipping_address,
      order_items (item_title, quantity, artist_id)
    `)
    .in("status", ["delivered", "completed"])
    .lte("delivered_at", threeDaysAgo)
    .is("review_request_sent_at", null);

  if (ordersError) {
    await captureException(ordersError, { function: "send-review-requests" });
    console.error("Failed to fetch orders:", ordersError.message);
    return new Response(JSON.stringify({ error: ordersError.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }

  if (!orders || orders.length === 0) {
    console.log("No orders eligible for review request");
    return new Response(JSON.stringify({ sent: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Fetch all existing reviews to skip orders already reviewed
  const { data: existingReviews } = await supabase
    .from("product_reviews")
    .select("user_id, artist_id");

  const reviewedPairs = new Set(
    (existingReviews || []).map((r: { user_id: string; artist_id: string }) => `${r.user_id}:${r.artist_id}`)
  );

  // Filter to orders where the customer hasn't yet reviewed the artist
  const eligible = (orders as any[]).filter((o) => {
    const artistId = o.order_items?.[0]?.artist_id;
    return artistId && !reviewedPairs.has(`${o.user_id}:${artistId}`);
  });

  if (eligible.length === 0) {
    console.log("All candidates already reviewed");
    return new Response(JSON.stringify({ sent: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Batch-fetch artist profiles and store names
  const artistIds = [...new Set(eligible.map((o) => o.order_items[0]?.artist_id).filter(Boolean))];

  const [profilesRes, accountsRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name").in("id", artistIds),
    supabase.from("artist_accounts").select("user_id, store_name").in("user_id", artistIds),
  ]);

  const profileMap = new Map<string, string | null>(
    (profilesRes.data || []).map((p: { id: string; full_name: string | null }) => [p.id, p.full_name])
  );
  const accountMap = new Map<string, string | null>(
    (accountsRes.data || []).map((a: { user_id: string; store_name: string | null }) => [a.user_id, a.store_name])
  );

  let sentCount = 0;

  for (const order of eligible) {
    try {
      const artistId: string = order.order_items[0]?.artist_id;
      if (!artistId) continue;

      const artistName = profileMap.get(artistId) || "the artist";
      const storeName = accountMap.get(artistId) ?? null;

      // Get customer email via service-role admin API
      const { data: { user: customerUser }, error: userError } = await supabase.auth.admin.getUserById(order.user_id);
      if (userError || !customerUser?.email) {
        console.warn("Could not fetch customer email for order", order.id, userError?.message);
        continue;
      }

      const customerEmail = customerUser.email;
      const shippingAddress = typeof order.shipping_address === "string"
        ? JSON.parse(order.shipping_address)
        : order.shipping_address;
      const customerName = shippingAddress?.name || "there";
      const itemName = order.order_items[0]?.item_title || "your purchase";
      const shopName = storeName || artistName;

      await sendEmail({
        to: customerEmail,
        subject: `How was your order from ${shopName}?`,
        html: reviewRequestEmail({
          customerName,
          artistName,
          storeName,
          itemName,
          artistId,
          orderId: order.id,
          siteUrl,
        }),
      });

      // Mark order so it's never re-sent
      await supabase
        .from("orders")
        .update({ review_request_sent_at: new Date().toISOString() })
        .eq("id", order.id);

      sentCount++;
      console.log(`Review request sent for order ${order.id} to ${customerEmail}`);
    } catch (err) {
      // Log but continue — one failure shouldn't block the rest
      await captureException(err, { function: "send-review-requests", orderId: order.id });
      console.error("Failed for order", order.id, err);
    }
  }

  console.log(`Done — sent ${sentCount} review request(s)`);
  return new Response(JSON.stringify({ sent: sentCount }), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
