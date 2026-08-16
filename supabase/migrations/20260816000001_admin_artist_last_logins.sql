-- Admin-only lookup of each artist's most recent login. auth.users isn't
-- exposed to the anon/authenticated roles (see the admin_views migration's
-- own note on this), so this is a SECURITY DEFINER function gated by
-- is_admin() — same pattern as admin_storage_usage() and admin_purge_artist.
--
-- last_sign_in_at is a single most-recent timestamp, not a full login
-- history — Supabase's own Auth Logs would give real per-event history, but
-- on the Free plan those only retain 1 day, so this is the practical option
-- for "when was this artist last active".
CREATE OR REPLACE FUNCTION public.admin_artist_last_logins()
RETURNS TABLE (id uuid, last_sign_in_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN QUERY
  SELECT u.id, u.last_sign_in_at
  FROM auth.users u
  JOIN public.profiles p ON p.id = u.id
  WHERE p.role = 'artist';
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_artist_last_logins() TO authenticated;
