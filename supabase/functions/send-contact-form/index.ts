import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { baseTemplate, metaRow, divider } from "../_shared/emailBase.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPPORT_EMAIL = "support@artyssn.com";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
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
