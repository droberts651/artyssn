-- Two findings, one about convert_to_artist directly and one uncovered while
-- checking the report's own premise:
--
-- 1. convert_to_artist was the only SECURITY DEFINER function in public
--    missing SET search_path = public (confirmed live — every other
--    definer function already has it; this was the sole gap, not a
--    project-wide pattern). Standard Supabase linter warning: without a
--    pinned search_path, a caller who can create objects earlier in their
--    session's resolution path could shadow an unqualified reference.
--
-- 2. increment_invite_use(uuid) no longer exists — it was dropped entirely
--    in the Sep 2 2026 fix (commit bad7029) that made convert_to_artist the
--    sole invite-redemption path, so the REVOKE the report suggests for it
--    would just error ("function does not exist"). But checking live grants
--    on convert_to_artist itself (the function that fix relied on being the
--    properly-gated sole path) found it's callable by anon — not just
--    authenticated. auth.uid() is null for an anon caller, so:
--      - the profiles UPDATE matches zero rows (harmless no-op)
--      - the artist_accounts INSERT succeeds with user_id = NULL (nullable
--        column, confirmed live) — a garbage row per anon call, since a
--        UNIQUE constraint doesn't dedupe NULLs against each other
--      - the invite_codes.use_count increment happens regardless
--    So a fully unauthenticated caller could still grief every invite code
--    to its max_uses, exactly the exploit this function was supposed to
--    have closed off. No garbage rows exist live yet (checked before
--    writing this fix), so nothing to clean up.
--
--    Also closed while in here: an already-converted artist calling this
--    again (with any other still-valid code) burns that code for no
--    benefit to themselves — the function never checked the caller wasn't
--    already an artist.

CREATE OR REPLACE FUNCTION public.convert_to_artist(invite_code_input text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'artist') THEN
    RAISE EXCEPTION 'This account is already an artist account';
  END IF;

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

REVOKE EXECUTE ON FUNCTION public.convert_to_artist(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.convert_to_artist(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.convert_to_artist(text) TO authenticated;
