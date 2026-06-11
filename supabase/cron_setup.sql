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
