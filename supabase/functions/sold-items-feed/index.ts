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
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );

    // Fetch recent paid/completed orders (service role bypasses RLS)
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from("orders")
      .select("id, created_at")
      .in("status", ["paid", "processing", "completed", "delivered", "shipped"])
      .order("created_at", { ascending: false })
      .limit(60);

    if (ordersError) throw ordersError;

    if (!orders || orders.length === 0) {
      return new Response(JSON.stringify([]), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const orderIds = orders.map((o: any) => o.id);
    const orderDateMap: Record<string, string> = Object.fromEntries(
      orders.map((o: any) => [o.id, o.created_at])
    );

    // Fetch order items for those orders
    const { data: rawItems, error: itemsError } = await supabaseAdmin
      .from("order_items")
      .select("id, product_id, item_title, item_image_url, item_price, quantity, artist_id, order_id")
      .in("order_id", orderIds)
      .not("item_title", "is", null);

    if (itemsError) throw itemsError;

    // Add-ons are suggestion-only and must never appear as their own purchasable
    // card in this public "recently sold" feed — filter out any order line whose
    // product is flagged is_addon.
    const productIds = [...new Set((rawItems || []).map((i: any) => i.product_id).filter(Boolean))];
    let addonIds = new Set<string>();
    if (productIds.length > 0) {
      const { data: addonFlags } = await supabaseAdmin
        .from("items")
        .select("id")
        .in("id", productIds)
        .eq("is_addon", true);
      addonIds = new Set((addonFlags || []).map((i: any) => i.id));
    }
    const items = (rawItems || []).filter((i: any) => !addonIds.has(i.product_id));

    // Fetch artist names in one query
    const artistIds = [...new Set((items || []).map((i: any) => i.artist_id).filter(Boolean))];
    let artistMap: Record<string, string | null> = {};
    if (artistIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .in("id", artistIds);
      artistMap = Object.fromEntries((profiles || []).map((p: any) => [p.id, p.full_name]));
    }

    const feed = (items || [])
      .map((item: any) => ({
        id: item.id,
        product_id: item.product_id,
        item_title: item.item_title,
        item_image_url: item.item_image_url,
        item_price: item.item_price,
        quantity: item.quantity,
        artist_id: item.artist_id,
        artist_name: artistMap[item.artist_id] ?? null,
        sold_at: orderDateMap[item.order_id] ?? new Date().toISOString(),
      }))
      .sort(
        (a: any, b: any) =>
          new Date(b.sold_at).getTime() - new Date(a.sold_at).getTime()
      )
      .slice(0, 48);

    return new Response(JSON.stringify(feed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    await captureException(error, { function: "sold-items-feed" });
    console.error("sold-items-feed error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
