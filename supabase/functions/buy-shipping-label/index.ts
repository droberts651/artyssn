import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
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
    const { rate_object_id, order_id } = await req.json();

    const SHIPPO_API_KEY = Deno.env.get("SHIPPO_API_KEY")!;
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const res = await fetch("https://api.goshippo.com/transactions/", {
      method: "POST",
      headers: {
        "Authorization": `ShippoToken ${SHIPPO_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        rate: rate_object_id,
        label_file_type: "PDF",
        async: false,
      }),
    });

    const transaction = await res.json();

    if (!res.ok || transaction.status !== "SUCCESS") {
      const msg = transaction.messages?.[0]?.text || transaction.detail || "Label purchase failed";
      throw new Error(msg);
    }

    const { error: updateError } = await supabase
      .from("orders")
      .update({
        tracking_number: transaction.tracking_number,
        label_url: transaction.label_url,
        shipped_at: new Date().toISOString(),
        status: "shipped",
        updated_at: new Date().toISOString(),
      })
      .eq("id", order_id);

    if (updateError) throw new Error(updateError.message);

    return new Response(
      JSON.stringify({
        label_url: transaction.label_url,
        tracking_number: transaction.tracking_number,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
