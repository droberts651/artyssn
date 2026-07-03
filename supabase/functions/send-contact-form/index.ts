import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { baseTemplate, metaRow, divider } from "../_shared/emailBase.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPPORT_EMAIL = "support@artyssn.com";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Rate-limit by IP — no authenticated user on this public endpoint.
    const ip =
      req.headers.get("CF-Connecting-IP") ||
      req.headers.get("X-Forwarded-For")?.split(",")[0].trim() ||
      "unknown";

    if (!await checkRateLimit(supabaseAdmin, `ip:${ip}`, "send-contact-form")) {
      return rateLimitResponse(corsHeaders);
    }

    const { name, email, subject, message } = await req.json();
    if (!name || !email || !subject || !message) {
      throw new Error("Missing name, email, subject, or message");
    }

    const content = `
      <h2 style="margin:0 0 16px;font-size:22px;color:#1A4A5C;">New contact form message</h2>
      ${metaRow("From", name)}
      ${metaRow("Email", email)}
      ${metaRow("Subject", subject)}
      ${divider()}
      <p style="margin:0;font-size:14px;color:#2C3E4C;white-space:pre-wrap;">${message}</p>
    `;

    await sendEmail({
      to: SUPPORT_EMAIL,
      subject: `Contact form: ${subject}`,
      html: baseTemplate(content, `New message from ${name}`),
      replyTo: email,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "send-contact-form" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
