import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { captureException } from "../_shared/sentry.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// USPS Ground Advantage average cost across zones, by weight bracket (2024).
// These are intentionally rough — the label says "Estimate" and final cost
// is confirmed at checkout by calculate-shipping + EasyPost.
const WEIGHT_TIERS: { maxOz: number; cents: number }[] = [
  { maxOz: 4,        cents: 599  },  // $5.99
  { maxOz: 8,        cents: 749  },  // $7.49
  { maxOz: 16,       cents: 949  },  // $9.49
  { maxOz: 32,       cents: 1199 },  // $11.99
  { maxOz: 64,       cents: 1599 },  // $15.99
  { maxOz: Infinity, cents: 1999 },  // $19.99
];

const FALLBACK_CENTS = 700; // $7.00 — matches calculate-shipping fallback

function estimateFromWeight(weightOz: number): number {
  for (const tier of WEIGHT_TIERS) {
    if (weightOz <= tier.maxOz) return tier.cents;
  }
  return WEIGHT_TIERS[WEIGHT_TIERS.length - 1].cents;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Rate-limit by IP — no authenticated user on this public endpoint.
    // The "ip:" prefix keeps IP keys namespaced away from user-id keys in the
    // rate_limit_log table so they never collide even if an IP looks like a UUID.
    const ip =
      req.headers.get("CF-Connecting-IP") ||
      req.headers.get("X-Forwarded-For")?.split(",")[0].trim() ||
      "unknown";

    if (!await checkRateLimit(supabaseAdmin, `ip:${ip}`, "estimate-shipping")) {
      return rateLimitResponse(corsHeaders);
    }

    const { item_id, zip } = await req.json();

    if (!item_id || typeof item_id !== "string") {
      return new Response(
        JSON.stringify({ error: "item_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!zip || !/^\d{5}$/.test(zip)) {
      return new Response(
        JSON.stringify({ error: "A valid 5-digit zip is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: item, error: itemErr } = await supabaseAdmin
      .from("items")
      .select("free_shipping, weight_oz")
      .eq("id", item_id)
      .single();

    if (itemErr || !item) {
      return new Response(
        JSON.stringify({ error: "Item not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (item.free_shipping) {
      return new Response(
        JSON.stringify({ estimatedCents: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const estimatedCents = item.weight_oz
      ? estimateFromWeight(item.weight_oz)
      : FALLBACK_CENTS;

    return new Response(
      JSON.stringify({ estimatedCents }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err: unknown) {
    await captureException(err, { function: "estimate-shipping" });
    const msg = err instanceof Error ? err.message : "unknown error";
    console.error("estimate-shipping error:", msg);
    return new Response(
      JSON.stringify({ error: "Failed to estimate shipping" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
