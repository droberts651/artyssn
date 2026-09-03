-- notify-new-listing, notify-new-message, and notify-shipment had no
-- authentication of their own. They aren't in config.toml, so the platform
-- gateway's default verify_jwt=true applies — but that only checks for
-- *some* valid Supabase JWT, and the public anon key satisfies it. Anyone
-- could call them directly with attacker-chosen content: notify-new-listing
-- emails every follower of any artist, notify-new-message delivers
-- attacker-chosen HTML to a real conversation participant, notify-shipment
-- re-sends the shipped email for any order id. notify-new-application
-- already had the right pattern (a shared x-cron-secret, verified by the
-- function itself) — this brings the other three in line with it.
--
-- Investigating this also found that notify-new-listing/notify-new-message's
-- existing Dashboard-configured "Database Webhook" triggers were sending a
-- *stale* service-role JWT as their Authorization header — this project has
-- since moved to the new sb_secret_.../sb_publishable_... API key format, so
-- that old JWT no longer matches the live SUPABASE_SERVICE_ROLE_KEY at all.
-- Switching these two to the same x-cron-secret pattern (rather than trying
-- to keep a bearer token in sync with Supabase's key rotation) sidesteps
-- that class of drift entirely, and lets the trigger fetch the secret live
-- from cron.job rather than a literal value baked into a migration.

-- ── Shared helper — pulls the already-configured x-cron-secret value out of
-- an existing pg_cron job's command text, so no migration ever needs to
-- embed the secret itself as a literal string. Centralizes what
-- notify_new_artist_application() already did inline.
CREATE OR REPLACE FUNCTION public.get_cron_secret()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
STABLE
AS $function$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT split_part(split_part(command, $$'x-cron-secret','$$, 2), $$'$$, 1)
  INTO v_secret
  FROM cron.job
  WHERE jobname = 'evaluate-artist-performance-daily'
  LIMIT 1;

  RETURN v_secret;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_cron_secret() FROM PUBLIC;
-- No grants to anon/authenticated at all — only SECURITY DEFINER trigger
-- functions (which run as this function's owner) should ever call this.

CREATE OR REPLACE FUNCTION public.notify_new_artist_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_secret TEXT;
BEGIN
  v_secret := public.get_cron_secret();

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
$function$;

-- ── items → notify-new-listing ──────────────────────────────────────────
-- Replaces the Dashboard-configured "Database Webhook" trigger (which sent
-- a now-stale service-role JWT) with a custom function in the same style as
-- notify_new_artist_application, so the secret is fetched live rather than
-- baked into the trigger's stored arguments.
CREATE OR REPLACE FUNCTION public.notify_new_listing_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_secret TEXT;
BEGIN
  v_secret := public.get_cron_secret();

  IF v_secret IS NOT NULL AND v_secret <> '' THEN
    PERFORM net.http_post(
      url     := 'https://xxlqgljqtwmygexgwmny.supabase.co/functions/v1/notify-new-listing',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body    := jsonb_build_object(
        'record', to_jsonb(NEW),
        'old_record', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END
      )
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'notify_new_listing_webhook failed (%): %', SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS "notify-new-listing" ON public.items;

CREATE TRIGGER notify_new_listing_webhook
  AFTER INSERT OR UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_listing_webhook();

-- ── messages → notify-new-message ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_new_message_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_secret TEXT;
BEGIN
  v_secret := public.get_cron_secret();

  IF v_secret IS NOT NULL AND v_secret <> '' THEN
    PERFORM net.http_post(
      url     := 'https://xxlqgljqtwmygexgwmny.supabase.co/functions/v1/notify-new-message',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body    := jsonb_build_object('record', to_jsonb(NEW))
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'notify_new_message_webhook failed (%): %', SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS "on-new-message" ON public.messages;

CREATE TRIGGER notify_new_message_webhook
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_message_webhook();
