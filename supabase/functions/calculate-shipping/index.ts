import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FALLBACK_SHIPPING_CENTS = 700; // $7.00 fallback per artist group when rates unavailable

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

    if (!await checkRateLimit(supabaseAdmin, user.id, "calculate-shipping")) {
      return rateLimitResponse(corsHeaders);
    }

    // ── Body ──────────────────────────────────────────────────────────────────
    const { items, shippingInfo } = await req.json();
    if (!items || items.length === 0) throw new Error("No items provided");
    if (!shippingInfo) throw new Error("No shipping info provided");

    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;

    // Fetch item dimensions from DB
    const itemIds = items.map((i: any) => i.id);
    const { data: dbItems, error: itemsError } = await supabaseAdmin
      .from("items")
      .select("id, artist_id, free_shipping, weight_oz, length_in, width_in, height_in")
      .in("id", itemIds);

    if (itemsError || !dbItems) throw new Error("Failed to fetch item dimensions");

    // Group items by artist_id, accumulating parcel dimensions
    type ArtistGroup = {
      allFree: boolean;
      totalWeight: number;
      maxLength: number;
      maxWidth: number;
      maxHeight: number;
    };
    const byArtist: Record<string, ArtistGroup> = {};

    for (const cartItem of items) {
      const dbItem = dbItems.find((d: any) => d.id === cartItem.id);
      if (!dbItem) continue;

      if (!byArtist[dbItem.artist_id]) {
        byArtist[dbItem.artist_id] = { allFree: true, totalWeight: 0, maxLength: 0, maxWidth: 0, maxHeight: 0 };
      }
      const group = byArtist[dbItem.artist_id];
      if (!dbItem.free_shipping) group.allFree = false;
      const qty = cartItem.quantity || 1;
      group.totalWeight += (dbItem.weight_oz || 16) * qty;
      group.maxLength = Math.max(group.maxLength, dbItem.length_in || 12);
      group.maxWidth = Math.max(group.maxWidth, dbItem.width_in || 9);
      group.maxHeight = Math.max(group.maxHeight, dbItem.height_in || 4);
    }

    let totalShippingCents = 0;

    for (const artistId of Object.keys(byArtist)) {
      const group = byArtist[artistId];

      // All items from this artist offer free shipping — customer pays nothing
      if (group.allFree) {
        console.log(`Artist ${artistId} offers free shipping on all items in cart`);
        continue;
      }

      const { data: account, error: accountError } = await supabaseAdmin
        .from("artist_accounts")
        .select("ship_from_address")
        .eq("user_id", artistId)
        .single();

      if (accountError || !account?.ship_from_address) {
        console.log(`No ship_from_address for artist ${artistId}, using fallback`);
        totalShippingCents += FALLBACK_SHIPPING_CENTS;
        continue;
      }

      const fromAddr = account.ship_from_address;

      try {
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
                name: shippingInfo.name,
                street1: shippingInfo.address,
                city: shippingInfo.city,
                state: shippingInfo.state,
                zip: shippingInfo.zipCode,
                country: "US",
              },
              parcel: {
                length: group.maxLength,
                width: group.maxWidth,
                height: group.maxHeight,
                weight: group.totalWeight,
              },
            },
          }),
        });

        const shipment = await res.json();
        console.log(`EasyPost rates for artist ${artistId}:`, res.status, shipment.rates?.length ?? 0, "rates");

        if (!res.ok || !shipment.rates || shipment.rates.length === 0) {
          totalShippingCents += FALLBACK_SHIPPING_CENTS;
          continue;
        }

        const cheapest = shipment.rates
          .filter((r: any) => r.rate)
          .sort((a: any, b: any) => parseFloat(a.rate) - parseFloat(b.rate))[0];

        if (!cheapest) {
          totalShippingCents += FALLBACK_SHIPPING_CENTS;
          continue;
        }

        totalShippingCents += Math.round(parseFloat(cheapest.rate) * 100);
      } catch (err: any) {
        console.log(`EasyPost call failed for artist ${artistId}:`, err.message);
        totalShippingCents += FALLBACK_SHIPPING_CENTS;
      }
    }

    return new Response(
      JSON.stringify({ shippingCents: totalShippingCents }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err: any) {
    await captureException(err, { function: "calculate-shipping" });
    console.log("calculate-shipping error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
