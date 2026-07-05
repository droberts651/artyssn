-- Update prevent_role_escalation to allow convert_to_artist RPC
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    -- Allow service_role calls (edge functions, admin scripts)
    IF auth.role() = 'service_role' THEN
      RETURN NEW;
    END IF;
    -- Allow the convert_to_artist RPC (identified by session variable)
    IF current_setting('app.converting_to_artist', true) = 'true' THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Changing the role column is not permitted';
  END IF;
  RETURN NEW;
END;
$$;

-- Update convert_to_artist to set the session variable before updating role
CREATE OR REPLACE FUNCTION public.convert_to_artist(invite_code_input TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_invite RECORD;
BEGIN
  SELECT id, use_count, max_uses, expires_at INTO v_invite
  FROM public.invite_codes
  WHERE code = invite_code_input;

  IF v_invite IS NULL THEN
    RAISE EXCEPTION 'Invalid invite code';
  END IF;

  IF v_invite.use_count >= v_invite.max_uses THEN
    RAISE EXCEPTION 'This invite code has already been used the maximum number of times';
  END IF;

  IF v_invite.expires_at IS NOT NULL AND v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'This invite code has expired';
  END IF;

  -- Signal to the trigger that this role change is authorised
  PERFORM set_config('app.converting_to_artist', 'true', true);

  -- Convert role
  UPDATE public.profiles
  SET role = 'artist'
  WHERE id = auth.uid();

  -- Create artist_accounts row if it doesn't exist
  INSERT INTO public.artist_accounts (user_id, store_name, payout_enabled)
  VALUES (auth.uid(), '', false)
  ON CONFLICT (user_id) DO NOTHING;

  -- Consume the invite
  UPDATE public.invite_codes
  SET use_count = use_count + 1
  WHERE id = v_invite.id;

  -- Clear the session variable
  PERFORM set_config('app.converting_to_artist', 'false', true);
END;
$$;
