-- Run this once in the Supabase SQL editor (Dashboard → SQL Editor).
-- Replace YOUR_PROJECT_REF and YOUR_CRON_SECRET before running.
--
-- YOUR_PROJECT_REF: the string before .supabase.co in your project URL
-- YOUR_CRON_SECRET: any random string you generate — also add it as a
--   Supabase secret:  supabase secrets set CRON_SECRET=<same value>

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

-- To verify it was created:
-- select * from cron.job;

-- To remove it later:
-- select cron.unschedule('flag-overdue-shipments-daily');


-- ─────────────────────────────────────────────────────────────────────────
-- Sold-out media cleanup — recompresses images and drops video for items
-- that are genuinely done selling (see archive-sold-out-media for the full
-- eligibility rules). Runs daily; each run is capped at 20 items so it stays
-- well within the function's execution budget — anything left over is
-- picked up on the next run.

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

-- To verify it was created:
-- select * from cron.job where jobname = 'archive-sold-out-media-daily';

-- To remove it later:
-- select cron.unschedule('archive-sold-out-media-daily');
