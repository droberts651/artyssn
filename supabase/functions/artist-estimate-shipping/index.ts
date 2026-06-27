import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    // Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    if (!await checkRateLimit(supabaseAdmin, user.id, "artist-estimate-shipping")) {
      return rateLimitResponse(corsHeaders);
    }

    const { weight_oz, length_in, width_in, height_in, to_zip } = await req.json();
    if (!weight_oz || !length_in || !width_in || !height_in || !to_zip) {
      throw new Error("Missing required fields: weight_oz, length_in, width_in, height_in, to_zip");
    }

    // Fetch artist's ship_from_address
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
    const EASYPOST_API_KEY = Deno.env.get("EASYPOST_API_KEY")!;

    const res = await fetch("https://api.easypost.com/v2/shipments", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(EASYPOST_API_KEY + ":")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shipment: {
          from_address: {
            name: from.name,
            street1: from.street1,
            city: from.city,
            state: from.state,
            zip: from.zip,
            country: "US",
            phone: from.phone || "",
            email: from.email || "",
          },
          to_address: {
            zip: to_zip,
            country: "US",
          },
          parcel: {
            length: length_in,
            width: width_in,
            height: height_in,
            weight: weight_oz,
          },
        },
      }),
    });

    const shipment = await res.json();
    if (!res.ok || !shipment.rates?.length) {
      throw new Error("EasyPost returned no rates for these dimensions");
    }

    // Return cheapest rate per carrier
    const byCarrier: Record<string, { carrier: string; service: string; rate: number }> = {};
    for (const r of shipment.rates) {
      if (!r.carrier || !r.rate) continue;
      const cents = Math.round(parseFloat(r.rate) * 100);
      if (!byCarrier[r.carrier] || cents < byCarrier[r.carrier].rate) {
        byCarrier[r.carrier] = { carrier: r.carrier, service: r.service, rate: cents };
      }
    }

    return new Response(JSON.stringify({
      rates: Object.values(byCarrier).sort((a, b) => a.rate - b.rate),
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (err: unknown) {
    await captureException(err, { function: "artist-estimate-shipping" });
    const msg = err instanceof Error ? err.message : "unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
