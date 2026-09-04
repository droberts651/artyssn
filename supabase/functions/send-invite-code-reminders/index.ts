import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { inviteCodeReminderEmail } from "../_shared/inviteCodeReminderEmail.ts";
import { verifyCronBearer } from "../_shared/cronAuth.ts";

// How far ahead of expiration to warn someone — tune this single constant to
// change the reminder window. Runs daily, so a code crosses into this window
// on some day's run and gets reminder_sent_at stamped immediately, so it
// isn't picked up again on subsequent days.
const REMINDER_WINDOW_DAYS = 5;

interface InviteCodeRow {
  id: string;
  code: string;
  expires_at: string;
  use_count: number;
  max_uses: number;
  reminder_sent_at: string | null;
}

interface ApplicationRow {
  id: string;
  full_name: string;
  email: string;
  // PostgREST embeds a to-one relation as an object when the FK column has a
  // single match, same shape used elsewhere in this codebase (e.g.
  // artist_accounts on profiles) — but comes back as an array here since the
  // relationship is declared from the "many" side (applications -> code),
  // so it's typed as an array defensively and unwrapped below.
  invite_codes: InviteCodeRow[] | InviteCodeRow | null;
}

serve(async (req) => {
  // Fails closed: a missing CRON_SECRET rejects every request rather than
  // leaving this open.
  if (!(await verifyCronBearer(req))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const now = new Date();
    const windowEnd = new Date(now.getTime() + REMINDER_WINDOW_DAYS * 24 * 60 * 60 * 1000);

    // Only application-approved codes carry an email to send to — codes
    // created manually from the admin Invite Codes tab (e.g. for a craft
    // fair) have no linked applicant and are naturally excluded by the
    // inner join below.
    const { data: applications, error } = await supabase
      .from("artist_applications")
      .select("id, full_name, email, invite_codes!inner(id, code, expires_at, use_count, max_uses, reminder_sent_at)")
      .not("invite_code_id", "is", null)
      .lte("invite_codes.expires_at", windowEnd.toISOString())
      .gt("invite_codes.expires_at", now.toISOString())
      .is("invite_codes.reminder_sent_at", null);

    if (error) throw error;

    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
    let sentCount = 0;

    for (const app of (applications ?? []) as ApplicationRow[]) {
      const code = Array.isArray(app.invite_codes) ? app.invite_codes[0] : app.invite_codes;
      if (!code) continue;
      if (code.use_count >= code.max_uses) continue; // already used, nothing to remind about

      const daysLeft = Math.max(1, Math.ceil((new Date(code.expires_at).getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));

      await sendEmail({
        to: app.email,
        subject: `Your Artyssn invite code expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
        html: inviteCodeReminderEmail({
          applicantName: app.full_name || "there",
          inviteCode: code.code,
          daysLeft,
          siteUrl,
        }),
      });

      const { error: stampError } = await supabase
        .from("invite_codes")
        .update({ reminder_sent_at: now.toISOString() })
        .eq("id", code.id);
      if (stampError) console.error(`Failed to stamp reminder_sent_at for code ${code.id}:`, stampError.message);

      sentCount++;
      console.log(`Sent expiration reminder for code ${code.code} to ${app.email} (${daysLeft}d left)`);
    }

    console.log(`Done — sent ${sentCount} invite code reminder(s)`);
    return new Response(JSON.stringify({ sent: sentCount }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err) {
    await captureException(err, { function: "send-invite-code-reminders" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("send-invite-code-reminders failed:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
});
