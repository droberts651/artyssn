-- ─────────────────────────────────────────────────────────────────────────────
-- Notify admins by email when a new artist application arrives, so it doesn't
-- sit unnoticed in the dashboard (it previously had no notification at all).
--
-- Uses a direct AFTER INSERT trigger + net.http_post rather than a Dashboard-
-- configured Database Webhook, so the wiring lives in version control. The
-- shared secret is pulled from the existing evaluate-artist-performance cron
-- job's stored command (same technique that job itself used to avoid
-- hardcoding it twice) rather than requiring you to paste it in here.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.notify_new_artist_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT split_part(split_part(command, $$'x-cron-secret','$$, 2), $$'$$, 1)
  INTO v_secret
  FROM cron.job
  WHERE jobname = 'evaluate-artist-performance-daily'
  LIMIT 1;

  IF v_secret IS NOT NULL AND v_secret <> '' THEN
    PERFORM net.http_post(
      url     := 'https://xxlqgljqtwmygexgwmny.supabase.co/functions/v1/notify-new-application',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body    := jsonb_build_object('record', to_jsonb(NEW))
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN others THEN
  -- Never block the application insert over a notification failure.
  RAISE NOTICE 'notify_new_artist_application failed (%): %', SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$func$;

DROP TRIGGER IF EXISTS on_artist_application_created ON public.artist_applications;
CREATE TRIGGER on_artist_application_created
  AFTER INSERT ON public.artist_applications
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_artist_application();
