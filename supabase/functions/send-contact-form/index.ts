import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.22.4";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { baseTemplate, metaRow, divider } from "../_shared/emailBase.ts";
import { escapeHtml } from "../_shared/escapeHtml.ts";
import { checkRateLimit, rateLimitResponse, getClientIp } from "../_shared/rateLimiter.ts";
import { verifyTurnstileToken } from "../_shared/turnstile.ts";

// Public, unauthenticated endpoint — the message body especially needs a
// real bound, not just a truthiness check. email is validated so it's safe
// to trust as replyTo (and as what's shown to the admin as "from").
// turnstileToken is optional at the schema level — verifyTurnstileToken()
// itself decides whether it's actually required (only once
// TURNSTILE_SECRET_KEY is configured server-side).
const ContactFormSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(5000),
  turnstileToken: z.string().optional(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// This form is presented to users as going to support@artyssn.com (see
// ShippingPolicyPage, FAQPage, etc.) — kept here as a "purpose" label so the
// admin can tell why they received it, even though the actual send target
// below is every admin profile's own email.
const INTENDED_ADDRESS = "support@artyssn.com";

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Rate-limit by IP — no authenticated user on this public endpoint.
    const ip = getClientIp(req);

    if (!await checkRateLimit(supabaseAdmin, `ip:${ip}`, "send-contact-form")) {
      return rateLimitResponse(corsHeaders);
    }

    const parseResult = ContactFormSchema.safeParse(await req.json());
    if (!parseResult.success) {
      return new Response(
        JSON.stringify({ error: "Invalid form data", details: parseResult.error.flatten().fieldErrors }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const { name, email, subject, message, turnstileToken } = parseResult.data;

    if (!await verifyTurnstileToken(turnstileToken, ip)) {
      return new Response(
        JSON.stringify({ error: "Verification failed. Please refresh the page and try again." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const content = `
      <h2 style="margin:0 0 16px;font-size:22px;color:#1A4A5C;">New contact form message</h2>
      ${metaRow("Sent to", INTENDED_ADDRESS)}
      ${metaRow("From", name)}
      ${metaRow("Email", email)}
      ${metaRow("Subject", subject)}
      ${divider()}
      <p style="margin:0;font-size:14px;color:#2C3E4C;white-space:pre-wrap;">${escapeHtml(message)}</p>
    `;

    const { data: admins } = await supabaseAdmin
      .from("profiles")
      .select("username")
      .eq("role", "admin");
    const adminEmails = (admins ?? [])
      .map((a: { username: string | null }) => a.username)
      .filter((e): e is string => !!e);

    await Promise.allSettled(
      adminEmails.map((to) =>
        sendEmail({
          to,
          subject: `[Contact Form] ${subject}`,
          html: baseTemplate(content, `New message from ${escapeHtml(name)}`),
          replyTo: email,
        })
      ),
    );

    try {
      await supabaseAdmin.from("admin_inbox").insert({
        type: "contact_form",
        subject,
        from_name: name,
        from_email: email,
        body: message,
        metadata: { intendedAddress: INTENDED_ADDRESS },
      });
    } catch (logErr) {
      await captureException(logErr, { function: "send-contact-form", context: "admin_inbox insert" });
    }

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
}

serve(handler);
