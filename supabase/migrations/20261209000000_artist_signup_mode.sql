CREATE TABLE public.artist_signup_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  mode TEXT NOT NULL DEFAULT 'open' CHECK (mode IN ('open', 'application'))
);

INSERT INTO public.artist_signup_settings (singleton, mode)
VALUES (TRUE, 'open')
ON CONFLICT (singleton) DO NOTHING;

COMMENT ON COLUMN public.artist_signup_settings.mode IS
  'Use open for self-service artist creation; switch to application to restore invite-only onboarding.';

ALTER TABLE public.artist_signup_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.artist_signup_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.artist_signup_settings TO service_role;

CREATE OR REPLACE FUNCTION public.get_artist_signup_mode()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT mode FROM public.artist_signup_settings WHERE singleton = TRUE),
    'application'
  );
$$;

REVOKE ALL ON FUNCTION public.get_artist_signup_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_artist_signup_mode() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_artist_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role public.user_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.get_artist_signup_mode() IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'Direct artist signup is closed';
  END IF;

  SELECT role INTO v_role
  FROM public.profiles
  WHERE id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF v_role = 'artist' THEN
    INSERT INTO public.artist_accounts (user_id, store_name, payout_enabled)
    VALUES (auth.uid(), '', FALSE)
    ON CONFLICT (user_id) DO NOTHING;
    RETURN;
  END IF;

  IF v_role <> 'customer' THEN
    RAISE EXCEPTION 'Only customer accounts can become artist accounts';
  END IF;

  PERFORM set_config('app.converting_to_artist', 'true', TRUE);

  UPDATE public.profiles
  SET role = 'artist'
  WHERE id = auth.uid() AND role = 'customer';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Artist account could not be created';
  END IF;

  INSERT INTO public.artist_accounts (user_id, store_name, payout_enabled)
  VALUES (auth.uid(), '', FALSE)
  ON CONFLICT (user_id) DO NOTHING;

  PERFORM set_config('app.converting_to_artist', 'false', TRUE);
END;
$$;

REVOKE ALL ON FUNCTION public.create_artist_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_artist_account() TO authenticated;