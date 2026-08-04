import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

// Self-reported delivery confirmation has been discontinued — all fulfillment
// must go through Artyssn's EasyPost integration going forward (policy
// change, not a temporary outage). This function is kept in place, rather
// than deleted, purely so any stale/cached client still pointing at it gets
// a clear, permanent error instead of a 404 or a silent no-op. It no longer
// reads or writes anything.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  return new Response(
    JSON.stringify({
      error: "Self-reported shipping is no longer supported. All orders must ship through Artyssn's EasyPost integration.",
    }),
    { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
