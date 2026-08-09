import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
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
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_ANON_KEY") || ""
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    if (!await checkRateLimit(supabaseAdmin, user.id, "stripe-dashboard-link")) {
      return rateLimitResponse(corsHeaders);
    }

    const { data: artistAccount } = await supabaseAdmin
      .from("artist_accounts")
      .select("stripe_connect_id")
      .eq("user_id", user.id)
      .single();

    if (!artistAccount?.stripe_connect_id) {
      throw new Error("No connected Stripe account found — connect Stripe first.");
    }

    // Single-use, short-lived link into the artist's own Express Dashboard.
    // Stripe does not allow these to be cached, stored, or reused — generate
    // a fresh one on every request.
    const loginLink = await stripe.accounts.createLoginLink(artistAccount.stripe_connect_id);

    return new Response(
      JSON.stringify({ url: loginLink.url }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    await captureException(error, { function: "stripe-dashboard-link" });
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});
