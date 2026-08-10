import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { newApplicationEmail } from "../_shared/newApplicationEmail.ts";

serve(async (req) => {
  // Called by a DB trigger (net.http_post) on artist_applications insert, not
  // a real user request — authenticated by its own shared secret, same as the
  // cron-triggered functions. verify_jwt must stay false (see config.toml).
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret !== Deno.env.get("CRON_SECRET")) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const payload = await req.json();
    const application = payload.record;
    if (!application) throw new Error("Missing record in payload");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const { data: admins } = await supabaseAdmin
      .from("profiles")
      .select("username")
      .eq("role", "admin");

    const recipients = (admins ?? [])
      .map((a) => a.username)
      .filter((email): email is string => !!email);

    if (recipients.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: "no admin emails found" }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
    const html = newApplicationEmail({
      fullName: application.full_name || "Unknown applicant",
      email: application.email || "unknown",
      location: application.location ?? null,
      craftType: application.craft_type ?? null,
      craftSummary: application.craft_summary ?? null,
      adminUrl: `${siteUrl}/admin`,
    });

    await Promise.allSettled(
      recipients.map((to) =>
        sendEmail({
          to,
          subject: `New artist application: ${application.full_name || "Unknown applicant"}`,
          html,
        })
      ),
    );

    return new Response(JSON.stringify({ sent: recipients.length }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "notify-new-application" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), { status: 400 });
  }
});
