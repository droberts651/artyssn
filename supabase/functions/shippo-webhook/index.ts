// ── Shippo webhook (inactive — replaced by easypost-webhook) ─────────────────
// To reactivate: uncomment everything below and redeploy this function.
// Register the webhook URL in your Shippo dashboard under Settings → Webhooks.
// ─────────────────────────────────────────────────────────────────────────────

// import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
// import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
//
// const corsHeaders = {
//   "Access-Control-Allow-Origin": "*",
//   "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
// };
//
// serve(async (req) => {
//   if (req.method === "OPTIONS") {
//     return new Response(null, { headers: corsHeaders });
//   }
//
//   try {
//     const body = await req.json();
//     console.log("Shippo webhook event:", body.event, "| status:", body.data?.tracking_status?.status, "| tracking:", body.data?.tracking_number);
//
//     if (body.event !== "track_updated") {
//       return new Response(JSON.stringify({ received: true }), {
//         headers: { ...corsHeaders, "Content-Type": "application/json" },
//       });
//     }
//
//     const trackingStatus = body.data?.tracking_status?.status;
//     const trackingNumber = body.data?.tracking_number;
//
//     if (!trackingNumber || trackingStatus !== "DELIVERED") {
//       return new Response(JSON.stringify({ received: true }), {
//         headers: { ...corsHeaders, "Content-Type": "application/json" },
//       });
//     }
//
//     const supabase = createClient(
//       Deno.env.get("SUPABASE_URL")!,
//       Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
//       { auth: { persistSession: false } }
//     );
//
//     const { error } = await supabase
//       .from("orders")
//       .update({
//         status: "delivered",
//         delivered_at: new Date().toISOString(),
//       })
//       .eq("tracking_number", trackingNumber);
//
//     if (error) {
//       console.log("DB update error:", error.message);
//       throw new Error(error.message);
//     }
//
//     console.log("Order marked as delivered for tracking:", trackingNumber);
//
//     return new Response(JSON.stringify({ received: true }), {
//       headers: { ...corsHeaders, "Content-Type": "application/json" },
//     });
//   } catch (err: any) {
//     console.log("Webhook error:", err.message);
//     return new Response(JSON.stringify({ error: err.message }), {
//       status: 500,
//       headers: { ...corsHeaders, "Content-Type": "application/json" },
//     });
//   }
// });
