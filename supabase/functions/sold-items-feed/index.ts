import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const handler = async (req: Request) => {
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

    const orderIds = (orders || []).map((o: any) => o.id);
    const orderDateMap: Record<string, string> = Object.fromEntries(
      (orders || []).map((o: any) => [o.id, o.created_at])
    );

    let rawItems: any[] = [];
    if (orderIds.length > 0) {
      const { data, error } = await supabaseAdmin
        .from("order_items")
        .select("id, product_id, item_title, item_image_url, item_price, quantity, artist_id, order_id")
        .in("order_id", orderIds)
        .not("item_title", "is", null);
      if (error) throw error;
      rawItems = data || [];
    }

    const { data: manualItems, error: manualError } = await supabaseAdmin
      .from("items")
      .select("id, title, image_url, price, artist_id, sold_off_platform_at")
      .eq("status", "sold")
      .eq("is_addon", false)
      .not("sold_off_platform_at", "is", null)
      .order("sold_off_platform_at", { ascending: false })
      .limit(48);
    if (manualError) throw manualError;

    const manualArtistIds = [...new Set((manualItems || []).map((i: any) => i.artist_id))];
    let visibleArtists = new Set<string>();
    if (manualArtistIds.length > 0) {
      const { data, error } = await supabaseAdmin
        .from("artist_accounts")
        .select("user_id, is_shop_published, on_break, exclude_from_discovery")
        .in("user_id", manualArtistIds);
      if (error) throw error;
      visibleArtists = new Set((data || [])
        .filter((a: any) => a.is_shop_published && !a.on_break && !a.exclude_from_discovery)
        .map((a: any) => a.user_id));
    }
    const visibleManualItems = (manualItems || []).filter((i: any) => visibleArtists.has(i.artist_id));

    const productIds = [...new Set(rawItems.map((i: any) => i.product_id).filter(Boolean))];
    let products = new Map<string, { is_addon: boolean; status: string; quantity: number }>();
    if (productIds.length > 0) {
      const { data, error } = await supabaseAdmin
        .from("items")
        .select("id, is_addon, status, quantity")
        .in("id", productIds);
      if (error) throw error;
      products = new Map((data || []).map((i: any) => [i.id, i]));
    }
    const manualIds = new Set(visibleManualItems.map((i: any) => i.id));
    const items = rawItems.filter((i: any) => {
      const product = products.get(i.product_id);
      return !product?.is_addon && product?.status !== "inactive" && product?.status !== "sold" && !manualIds.has(i.product_id);
    });

    // Fetch artist names in one query
    const artistIds = [...new Set([...items, ...visibleManualItems].map((i: any) => i.artist_id).filter(Boolean))];
    let artistMap: Record<string, string | null> = {};
    if (artistIds.length > 0) {
      const { data: profiles, error } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .in("id", artistIds);
      if (error) throw error;
      artistMap = Object.fromEntries((profiles || []).map((p: any) => [p.id, p.full_name]));
    }

    const feed = items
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
        purchasable: products.get(item.product_id)?.status === "active" && (products.get(item.product_id)?.quantity ?? 0) > 0,
      }))
      .concat(visibleManualItems.map((item: any) => ({
        id: `manual-${item.id}`,
        product_id: item.id,
        item_title: item.title,
        item_image_url: item.image_url,
        item_price: Math.round(Number(item.price) * 100),
        quantity: 0,
        artist_id: item.artist_id,
        artist_name: artistMap[item.artist_id] ?? null,
        sold_at: item.sold_off_platform_at,
        purchasable: false,
      })))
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
};

serve(handler);
