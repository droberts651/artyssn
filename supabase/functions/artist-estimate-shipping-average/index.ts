import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DESTINATIONS = [
  { zip: "02108", label: "Boston, MA (Northeast)" },
  { zip: "60601", label: "Chicago, IL (Midwest)" },
  { zip: "30303", label: "Atlanta, GA (Southeast)" },
  { zip: "75201", label: "Dallas, TX (South/Central)" },
  { zip: "90012", label: "Los Angeles, CA (West Coast)" },
];

type RateResult = { carrier: string; service: string; rate: number };
type DestinationResult = {
  zip: string;
  label: string;
  rates: RateResult[] | null;
  error?: string;
};

// deno-lint-ignore no-explicit-any
type ShipFrom = any;

async function lookupRatesForDestination(
  from: ShipFrom,
  dest: { zip: string; label: string },
  parcel: { weight_oz: number; length_in: number; width_in: number; height_in: number },
  apiKey: string,
): Promise<DestinationResult> {
  try {
    const res = await fetch("https://api.easypost.com/v2/shipments", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(apiKey + ":")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shipment: {
          from_address: {
            name: from.name || "",
            street1: from.street1,
            city: from.city,
            state: from.state,
            zip: from.zip,
            country: "US",
            phone: from.phone || "",
            email: from.email || "",
          },
          to_address: { zip: dest.zip, country: "US" },
          parcel: {
            length: parcel.length_in,
            width: parcel.width_in,
            height: parcel.height_in,
            weight: parcel.weight_oz,
          },
        },
      }),
    });

    const shipment = await res.json();
    if (!res.ok || !shipment.rates?.length) {
      return { zip: dest.zip, label: dest.label, rates: null, error: shipment.error?.message || "No rates available" };
    }

    const byCarrier: Record<string, RateResult> = {};
    for (const r of shipment.rates) {
      if (!r.carrier || !r.rate) continue;
      const cents = Math.round(parseFloat(r.rate) * 100);
      if (!byCarrier[r.carrier] || cents < byCarrier[r.carrier].rate) {
        byCarrier[r.carrier] = { carrier: r.carrier, service: r.service, rate: cents };
      }
    }

    return {
      zip: dest.zip,
      label: dest.label,
      rates: Object.values(byCarrier).sort((a, b) => a.rate - b.rate),
    };
  } catch (err) {
    return {
      zip: dest.zip,
      label: dest.label,
      rates: null,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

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

    if (!await checkRateLimit(supabaseAdmin, user.id, "artist-estimate-shipping-average")) {
      return rateLimitResponse(corsHeaders);
    }

    const { weight_oz, length_in, width_in, height_in } = await req.json();
    if (!weight_oz || !length_in || !width_in || !height_in) {
      throw new Error("Missing required fields: weight_oz, length_in, width_in, height_in");
    }

    const { data: account, error: accountError } = await supabaseAdmin
      .from("artist_accounts")
      .select("ship_from_address")
      .eq("user_id", user.id)
      .single();

    if (accountError || !account?.ship_from_address) {
      return new Response(JSON.stringify({
        error: "no_ship_from_address",
        message: "Please set your ship-from address in your Profile before using the shipping estimator.",
      }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const from = account.ship_from_address;
    const apiKey = Deno.env.get("EASYPOST_API_KEY")!;

    const destinations = await Promise.all(
      DESTINATIONS.map((dest) =>
        lookupRatesForDestination(from, dest, { weight_oz, length_in, width_in, height_in }, apiKey)
      ),
    );

    const successful = destinations.filter((d) => d.rates !== null && d.rates.length > 0);
    if (successful.length === 0) {
      throw new Error("Could not retrieve shipping rates for any destination — please try again");
    }

    const sumCents = successful.reduce((sum, d) => sum + d.rates![0].rate, 0);
    const average_cheapest_rate_cents = Math.round(sumCents / successful.length);

    return new Response(JSON.stringify({ destinations, average_cheapest_rate_cents }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "artist-estimate-shipping-average" });
    const msg = err instanceof Error ? err.message : "unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
