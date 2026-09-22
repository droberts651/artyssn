-- ═════════════════════════════════════════════════════════════════════════
-- Cron job setup / rotation — the single source of truth for every
-- pg_cron job that triggers a CRON_SECRET-gated edge function.
--
-- cron.schedule() upserts by job name, so this file is safe to run in full
-- any time — for first-time setup, or to rotate CRON_SECRET later. Each
-- job's stored command is a static string (it does NOT read the Supabase
-- secret dynamically), so if you rotate CRON_SECRET without re-running this
-- file, the jobs silently start failing auth against the function they call
-- — that's the exact bug this consolidation exists to prevent.
--
-- HOW TO USE
-- 1. Replace YOUR_PROJECT_REF below (the string before .supabase.co in your
--    project URL) — safe to leave as-is once set, it won't change.
-- 2. To rotate CRON_SECRET: generate a new value (e.g. `openssl rand -hex
--    32`), run `supabase secrets set CRON_SECRET=<new-value>`, then replace
--    every YOUR_CRON_SECRET below with that same value and run this whole
--    file — via the Supabase SQL editor, or:
--      supabase db query --linked -f supabase/cron_setup.sql
-- 3. Verify: select jobname, schedule from cron.job order by jobname;
--
-- Two header conventions are in use across these functions — match
-- whichever a given function actually checks (see its index.ts):
--   Authorization: Bearer <secret>   — flag-overdue-shipments, archive-sold-out-media
--   x-cron-secret: <secret>          — process-payouts, evaluate-artist-performance
-- ═════════════════════════════════════════════════════════════════════════

select cron.schedule(
  'flag-overdue-shipments-daily',
  '0 9 * * *',  -- 9 AM UTC every day
  $$
  select
    net.http_post(
      url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/flag-overdue-shipments',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer YOUR_CRON_SECRET'
      ),
      body    := '{}'::jsonb
    );
  $$
);

select cron.schedule(
  'release-payouts-daily',
  '0 8 * * *',  -- 8 AM UTC every day
  $$
  select
    net.http_post(
      url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/process-payouts',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'x-cron-secret', 'YOUR_CRON_SECRET'
      ),
      body    := '{}'::jsonb
    );
  $$
);

select cron.schedule(
  'evaluate-artist-performance-daily',
  '30 10 * * *',  -- 10:30 AM UTC every day
  $$
  select
    net.http_post(
      url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/evaluate-artist-performance',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'x-cron-secret', 'YOUR_CRON_SECRET'
      ),
      body    := '{}'::jsonb
    );
  $$
);

-- Sold-out media cleanup — recompresses images and drops video for items
-- that are genuinely done selling (see archive-sold-out-media for the full
-- eligibility rules). Each run is capped at 20 items so it stays well within
-- the function's execution budget — anything left over is picked up on the
-- next run.
select cron.schedule(
  'archive-sold-out-media-daily',
  '0 10 * * *',  -- 10 AM UTC every day
  $$
  select
    net.http_post(
      url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/archive-sold-out-media',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer YOUR_CRON_SECRET'
      ),
      body    := '{}'::jsonb
    );
  $$
);

-- Invite code expiration reminders — emails the applicant when their
-- application-approval invite code has REMINDER_WINDOW_DAYS (see the
-- function's own constant) or less left before it expires, once per code.
select cron.schedule(
  'send-invite-code-reminders-daily',
  '0 11 * * *',  -- 11 AM UTC every day
  $$
  select
    net.http_post(
      url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-invite-code-reminders',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer YOUR_CRON_SECRET'
      ),
      body    := '{}'::jsonb
    );
  $$
);

-- Custom fee rate expiration reminders — warns an artist 7 days and 2 days
-- before their custom_fee_percent reverts to the platform default, then
-- confirms same-day once it actually has (see resolveArtistFeePercent in
-- _shared/currency.ts for the revert logic itself; this function only
-- notifies). Each of the three touchpoints is tracked independently so a
-- daily run never re-sends one that already went out.
select cron.schedule(
  'send-fee-expiration-reminders-daily',
  '0 12 * * *',  -- 12 PM UTC every day
  $$
  select
    net.http_post(
      url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-fee-expiration-reminders',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer YOUR_CRON_SECRET'
      ),
      body    := '{}'::jsonb
    );
  $$
);

-- To verify all were created/updated:
-- select jobname, schedule from cron.job order by jobname;

-- To remove one later:
-- select cron.unschedule('archive-sold-out-media-daily');
