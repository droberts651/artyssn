import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { DEFAULT_SHIPPING_CENTS } from "../_shared/currency.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// $7.00 per artist group when EasyPost/ship-from-address is unavailable.
// Shared with process-payment's verification (via shipping_quotes) so the
// two never drift.
const FALLBACK_SHIPPING_CENTS = DEFAULT_SHIPPING_CENTS;

// ── Tier collapsing ───────────────────────────────────────────────────────────
//
// EasyPost returns many rates per shipment. We collapse them into up to 3 tiers
// so the customer sees a meaningful choice without drowning in options.
//
// Speed buckets (0 = slow, 1 = medium, 2 = fast):
//   When delivery_days is available:  ≤1 → 2, ≤3 → 1, >3 → 0
//   When delivery_days is null: inferred from service name keywords.
//
// Tier rules:
//   standard — cheapest rate overall
//   faster   — cheapest rate in a higher speed bucket than standard (omit if none)
//   express  — cheapest rate in the highest speed bucket, only if it is a
//               genuinely higher bucket than faster (omit to avoid 3 near-dupes)

type RawRate = {
  id: string;
  rate: string;
  carrier: string;
  service: string;
  delivery_days: number | null;
  currency: string;
};

export type ShippingTier = {
  tier: "standard" | "faster" | "express";
  carrier: string;
  service: string;
  rate_id: string;
  shipment_id: string;
  cents: number;
  delivery_days: number | null;
};

export type ShippingGroup = {
  artistId: string;
  tiers: ShippingTier[];
};

const FAST_KEYWORDS   = ["EXPRESS", "OVERNIGHT", "NEXTDAY", "NEXT_DAY", "2DAY", "2_DAY", "SECONDDAY", "SECOND_DAY", "PRIORITY_EXPRESS", "PRIORITYEXPRESS"];
const SLOW_KEYWORDS   = ["GROUND", "PARCEL_SELECT", "PARCELSELECT", "MEDIA_MAIL", "MEDIAMAIL", "SELECT", "STANDARD", "ECONOMY"];

function speedBucketFromName(service: string): number {
  const s = service.toUpperCase().replace(/\s+/g, "_");
  if (FAST_KEYWORDS.some((k) => s.includes(k))) return 2;
  if (SLOW_KEYWORDS.some((k) => s.includes(k))) return 0;
  return 1;
}

function speedBucket(rate: RawRate): number {
  if (rate.delivery_days != null) {
    if (rate.delivery_days <= 1) return 2;
    if (rate.delivery_days <= 3) return 1;
    return 0;
  }
  return speedBucketFromName(rate.service);
}

export function collapseTiers(rates: RawRate[], shipmentId: string): ShippingTier[] {
  const valid = rates.filter((r) => r.id && r.rate && parseFloat(r.rate) > 0);
  if (valid.length === 0) return [];

  // Annotate each rate with its speed bucket, then sort cheapest-first within bucket
  const annotated = valid
    .map((r) => ({ ...r, bucket: speedBucket(r) }))
    .sort((a, b) => parseFloat(a.rate) - parseFloat(b.rate));

  const toTier = (r: typeof annotated[0], tier: ShippingTier["tier"]): ShippingTier => ({
    tier,
    carrier: r.carrier,
    service: r.service,
    rate_id: r.id,
    shipment_id: shipmentId,
    cents: Math.round(parseFloat(r.rate) * 100),
    delivery_days: r.delivery_days,
  });

  // standard: cheapest overall
  const stdRate = annotated[0];
  const tiers: ShippingTier[] = [toTier(stdRate, "standard")];

  // faster: cheapest in a strictly higher bucket than standard
  const fasterRate = annotated.find((r) => r.bucket > stdRate.bucket) ?? null;
  if (fasterRate) tiers.push(toTier(fasterRate, "faster"));

  // express: cheapest in the highest available bucket — only if strictly
  // higher bucket than faster (so we never produce two tiers in the same bucket)
  const maxBucket = Math.max(...annotated.map((r) => r.bucket));
  const refBucket = fasterRate?.bucket ?? stdRate.bucket;
  if (maxBucket > refBucket) {
    const expressRate = annotated.find((r) => r.bucket === maxBucket)!;
    tiers.push(toTier(expressRate, "express"));
  }

  return tiers;
}

// ── Handler ───────────────────────────────────────────────────────────────────

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    if (!await checkRateLimit(supabaseAdmin, user.id, "calculate-shipping")) {
      return rateLimitResponse(corsHeaders);
    }

    const { items, shippingInfo } = await req.json();
    if (!items || items.length === 0) throw new Error("No items provided");
    if (!shippingInfo) throw new Error("No shipping info provided");

    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;

    const itemIds = items.map((i: any) => i.id);
    const { data: dbItems, error: itemsError } = await supabaseAdmin
      .from("items")
      .select("id, artist_id, free_shipping, weight_oz, length_in, width_in, height_in")
      .in("id", itemIds);

    if (itemsError || !dbItems) throw new Error("Failed to fetch item dimensions");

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
      group.maxWidth  = Math.max(group.maxWidth,  dbItem.width_in  || 9);
      group.maxHeight = Math.max(group.maxHeight, dbItem.height_in || 4);
    }

    const shippingGroups: ShippingGroup[] = [];

    for (const artistId of Object.keys(byArtist)) {
      const group = byArtist[artistId];

      if (group.allFree) {
        shippingGroups.push({ artistId, tiers: [] });
        continue;
      }

      const { data: account } = await supabaseAdmin
        .from("artist_accounts")
        .select("ship_from_address")
        .eq("user_id", artistId)
        .single();

      if (!account?.ship_from_address) {
        shippingGroups.push({
          artistId,
          tiers: [{ tier: "standard", carrier: "fallback", service: "Standard", rate_id: "", shipment_id: "", cents: FALLBACK_SHIPPING_CENTS, delivery_days: null }],
        });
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
                width:  group.maxWidth,
                height: group.maxHeight,
                weight: group.totalWeight,
              },
            },
          }),
        });

        const shipment = await res.json();

        if (!res.ok || !shipment.rates || shipment.rates.length === 0) {
          shippingGroups.push({
            artistId,
            tiers: [{ tier: "standard", carrier: "fallback", service: "Standard", rate_id: "", shipment_id: "", cents: FALLBACK_SHIPPING_CENTS, delivery_days: null }],
          });
          continue;
        }

        const tiers = collapseTiers(shipment.rates as RawRate[], shipment.id as string);

        // Fallback guard: collapseTiers should always return at least one tier
        // from a non-empty rate list, but defend against unexpected empty results.
        if (tiers.length === 0) {
          shippingGroups.push({
            artistId,
            tiers: [{ tier: "standard", carrier: "fallback", service: "Standard", rate_id: "", shipment_id: "", cents: FALLBACK_SHIPPING_CENTS, delivery_days: null }],
          });
          continue;
        }

        shippingGroups.push({ artistId, tiers });
      } catch (err: any) {
        console.log(`EasyPost call failed for artist ${artistId}:`, err.message);
        shippingGroups.push({
          artistId,
          tiers: [{ tier: "standard", carrier: "fallback", service: "Standard", rate_id: "", shipment_id: "", cents: FALLBACK_SHIPPING_CENTS, delivery_days: null }],
        });
      }
    }

    // Persist every quoted tier so process-payment can verify the customer's
    // selection against a server-computed cost instead of trusting the
    // request body. Free-shipping groups (tiers: []) need no row — process-
    // payment never requires a quote for an artist whose items are all
    // free_shipping. Best-effort: a failed insert here surfaces later as a
    // clear "quote expired" error at checkout rather than a silent bypass.
    const quoteRows = shippingGroups.flatMap((g) =>
      g.tiers.map((t) => ({
        user_id: user.id,
        artist_id: g.artistId,
        tier: t.tier,
        carrier: t.carrier,
        service: t.service,
        rate_id: t.rate_id,
        shipment_id: t.shipment_id,
        cents: t.cents,
        delivery_days: t.delivery_days,
      }))
    );
    if (quoteRows.length > 0) {
      const { error: quoteInsertError } = await supabaseAdmin.from("shipping_quotes").insert(quoteRows);
      if (quoteInsertError) {
        console.error("Failed to persist shipping quotes:", quoteInsertError.message);
        await captureException(new Error(`shipping_quotes insert failed: ${quoteInsertError.message}`), {
          function: "calculate-shipping",
        });
      }
    }

    // Backward-compat: sum the standard tier across all groups so the existing
    // checkout UI (Stage A) still gets a single shippingCents number to display.
    const shippingCents = shippingGroups.reduce((sum, g) => {
      const std = g.tiers.find((t) => t.tier === "standard");
      return sum + (std?.cents ?? 0);
    }, 0);

    return new Response(
      JSON.stringify({ shippingCents, shippingGroups }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );

  } catch (err: any) {
    await captureException(err, { function: "calculate-shipping" });
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

serve(handler);
