import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { baseTemplate, divider } from "../_shared/emailBase.ts";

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
      { auth: { persistSession: false } },
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    // Auth — admin only
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role !== "admin") throw new Error("Admin access required");

    const { artistId, message } = await req.json();
    if (!artistId || !message || !message.trim()) {
      throw new Error("Missing artistId or message");
    }

    // profiles.username holds the auth email (set by the original signup trigger).
    // profiles.email does not exist as a column.
    const { data: artistProfile, error: artistError } = await supabaseAdmin
      .from("profiles")
      .select("full_name, username")
      .eq("id", artistId)
      .single();
    if (artistError || !artistProfile?.username) {
      throw new Error("Artist email not found");
    }

    const content = `
      <h2 style="margin:0 0 16px;font-size:22px;color:#1A4A5C;">A message from the Artyssn team</h2>
      <p style="margin:0 0 16px;font-size:15px;color:#666666;">Hi ${artistProfile.full_name ?? "there"},</p>
      <p style="margin:0;font-size:14px;color:#2C3E4C;white-space:pre-wrap;">${message.trim()}</p>
      ${divider()}
      <p style="margin:0;font-size:13px;color:#666666;">Reply to this email and it'll reach us directly.</p>
    `;

    await sendEmail({
      to: artistProfile.username,
      subject: "A message from the Artyssn team",
      html: baseTemplate(content, "A message from the Artyssn team"),
      replyTo: "support@artyssn.com",
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "notify-admin-message" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
