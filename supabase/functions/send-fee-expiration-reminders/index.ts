import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { verifyCronBearer } from "../_shared/cronAuth.ts";
import { PLATFORM_FEE_PERCENT } from "../_shared/currency.ts";
import { feeExpirationReminder7DayEmail } from "../_shared/feeExpirationReminder7DayEmail.ts";
import { feeExpirationReminder2DayEmail } from "../_shared/feeExpirationReminder2DayEmail.ts";
import { feeExpirationReminderExpiredEmail } from "../_shared/feeExpirationReminderExpiredEmail.ts";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface ArtistAccountRow {
  user_id: string;
  store_name: string | null;
  custom_fee_percent: number;
  custom_fee_expires_at: string;
  fee_reminder_7day_sent_at: string | null;
  fee_reminder_2day_sent_at: string | null;
  fee_reminder_expired_sent_at: string | null;
}

interface ArtistProfile {
  id: string;
  full_name: string | null;
  username: string | null;
}

serve(async (req) => {
  // Protect endpoint — only the cron job should call this. Fails closed: a
  // missing CRON_SECRET rejects every request rather than leaving this open.
  if (!(await verifyCronBearer(req))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const { data: accounts, error: accountsError } = await supabase
    .from("artist_accounts")
    .select(`
      user_id, store_name, custom_fee_percent, custom_fee_expires_at,
      fee_reminder_7day_sent_at, fee_reminder_2day_sent_at, fee_reminder_expired_sent_at
    `)
    .not("custom_fee_percent", "is", null)
    .not("custom_fee_expires_at", "is", null);

  if (accountsError) {
    await captureException(accountsError, { function: "send-fee-expiration-reminders" });
    console.error("Failed to fetch artist accounts:", accountsError.message);
    return new Response(JSON.stringify({ error: accountsError.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }

  const rows = (accounts ?? []) as ArtistAccountRow[];

  if (rows.length === 0) {
    console.log("No artists with a custom fee rate found");
    return new Response(JSON.stringify({ sent7day: 0, sent2day: 0, sentExpired: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const now = new Date();

  // Classify each artist into whichever of the three independent stages
  // they're currently due for. An artist can only match one stage per run
  // (the windows below don't overlap), but this is expressed as three
  // separate passes so each stage's eligibility is easy to reason about
  // and test in isolation.
  const due7day: ArtistAccountRow[] = [];
  const due2day: ArtistAccountRow[] = [];
  const dueExpired: ArtistAccountRow[] = [];

  for (const account of rows) {
    const daysUntilExpiry =
      (new Date(account.custom_fee_expires_at).getTime() - now.getTime()) / MS_PER_DAY;

    if (
      account.fee_reminder_7day_sent_at == null &&
      daysUntilExpiry <= 7 &&
      daysUntilExpiry >= 6
    ) {
      due7day.push(account);
    }

    if (
      account.fee_reminder_2day_sent_at == null &&
      daysUntilExpiry <= 2 &&
      daysUntilExpiry >= 1
    ) {
      due2day.push(account);
    }

    if (
      account.fee_reminder_expired_sent_at == null &&
      daysUntilExpiry <= 0 &&
      daysUntilExpiry >= -1
    ) {
      dueExpired.push(account);
    }
  }

  if (due7day.length === 0 && due2day.length === 0 && dueExpired.length === 0) {
    console.log("No artists due for a fee expiration reminder");
    return new Response(JSON.stringify({ sent7day: 0, sent2day: 0, sentExpired: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const artistIds = [
    ...new Set([...due7day, ...due2day, ...dueExpired].map((a) => a.user_id)),
  ];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, username")
    .in("id", artistIds);

  const profileMap = new Map<string, ArtistProfile>(
    (profiles ?? []).map((p: ArtistProfile) => [p.id, p])
  );

  const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
  let sent7day = 0;
  let sent2day = 0;
  let sentExpired = 0;

  for (const account of due7day) {
    try {
      const profile = profileMap.get(account.user_id);
      if (!profile?.username) continue;

      await sendEmail({
        to: profile.username,
        subject: `Your custom rate ends in a week`,
        html: feeExpirationReminder7DayEmail({
          artistName: profile.full_name ?? "Artist",
          storeName: account.store_name,
          customFeePercent: account.custom_fee_percent,
          standardFeePercent: PLATFORM_FEE_PERCENT,
          expiresAt: account.custom_fee_expires_at,
          siteUrl,
        }),
      });

      const { error: stampError } = await supabase
        .from("artist_accounts")
        .update({ fee_reminder_7day_sent_at: now.toISOString() })
        .eq("user_id", account.user_id);
      if (stampError) throw stampError;

      sent7day++;
      console.log(`Sent 7-day fee expiration reminder to artist ${account.user_id}`);
    } catch (err) {
      await captureException(err, {
        function: "send-fee-expiration-reminders",
        stage: "7day",
        artistId: account.user_id,
      });
      console.error(`Failed 7-day reminder for artist ${account.user_id}:`, err);
    }
  }

  for (const account of due2day) {
    try {
      const profile = profileMap.get(account.user_id);
      if (!profile?.username) continue;

      await sendEmail({
        to: profile.username,
        subject: `Your custom rate ends in 2 days`,
        html: feeExpirationReminder2DayEmail({
          artistName: profile.full_name ?? "Artist",
          storeName: account.store_name,
          customFeePercent: account.custom_fee_percent,
          standardFeePercent: PLATFORM_FEE_PERCENT,
          expiresAt: account.custom_fee_expires_at,
          siteUrl,
        }),
      });

      const { error: stampError } = await supabase
        .from("artist_accounts")
        .update({ fee_reminder_2day_sent_at: now.toISOString() })
        .eq("user_id", account.user_id);
      if (stampError) throw stampError;

      sent2day++;
      console.log(`Sent 2-day fee expiration reminder to artist ${account.user_id}`);
    } catch (err) {
      await captureException(err, {
        function: "send-fee-expiration-reminders",
        stage: "2day",
        artistId: account.user_id,
      });
      console.error(`Failed 2-day reminder for artist ${account.user_id}:`, err);
    }
  }

  for (const account of dueExpired) {
    try {
      const profile = profileMap.get(account.user_id);
      if (!profile?.username) continue;

      await sendEmail({
        to: profile.username,
        subject: `Your rate is back to standard`,
        html: feeExpirationReminderExpiredEmail({
          artistName: profile.full_name ?? "Artist",
          storeName: account.store_name,
          previousFeePercent: account.custom_fee_percent,
          standardFeePercent: PLATFORM_FEE_PERCENT,
          expiredAt: account.custom_fee_expires_at,
          siteUrl,
        }),
      });

      const { error: stampError } = await supabase
        .from("artist_accounts")
        .update({ fee_reminder_expired_sent_at: now.toISOString() })
        .eq("user_id", account.user_id);
      if (stampError) throw stampError;

      sentExpired++;
      console.log(`Sent expired fee confirmation to artist ${account.user_id}`);
    } catch (err) {
      await captureException(err, {
        function: "send-fee-expiration-reminders",
        stage: "expired",
        artistId: account.user_id,
      });
      console.error(`Failed expired confirmation for artist ${account.user_id}:`, err);
    }
  }

  console.log(
    `Done — sent7day=${sent7day} sent2day=${sent2day} sentExpired=${sentExpired}`
  );
  return new Response(JSON.stringify({ sent7day, sent2day, sentExpired }), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
