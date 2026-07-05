CREATE OR REPLACE FUNCTION public.convert_to_artist(invite_code_input TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_invite RECORD;
BEGIN
  -- Verify the invite code exists and has capacity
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

  -- Convert the calling user's role to artist
  UPDATE public.profiles
  SET role = 'artist'
  WHERE id = auth.uid();

  -- Create the artist_accounts row if it doesn't exist yet
  -- (store_name defaults to empty string — artist sets it in their dashboard)
  INSERT INTO public.artist_accounts (user_id, store_name, payout_enabled)
  VALUES (auth.uid(), '', false)
  ON CONFLICT (user_id) DO NOTHING;

  -- Consume one use of the invite
  UPDATE public.invite_codes
  SET use_count = use_count + 1
  WHERE id = v_invite.id;
END;
$$;
