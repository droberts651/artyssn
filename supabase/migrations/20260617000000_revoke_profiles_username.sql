-- Column-level protection for profiles.username, which stores each user's
-- auth email address. This was set by the original handle_new_user trigger
-- (before 20260611120000_role_security.sql replaced it) and is still
-- populated for all existing users.
--
-- The "profiles are publicly readable" RLS SELECT policy (USING true) means
-- any HTTP request — including unauthenticated ones — can read every row.
-- RLS is row-level only; it cannot hide individual columns. Column-level
-- REVOKE is the correct mechanism to prevent username from being returned
-- to anon and authenticated callers via PostgREST.
--
-- After this migration:
--   • Unauthenticated (anon) requests cannot SELECT username.
--   • Authenticated client-side requests cannot SELECT username from any row,
--     including their own profile. auth.ts fetchProfile is updated to use an
--     explicit column list that omits username so the select('*') route is gone.
--   • Service-role callers (all Edge Functions) are unaffected — PostgreSQL
--     REVOKE does not apply to superusers or the service_role bypass path.
--
-- terms_agreed_at is also revoked: it is only read by ArtistDashboard.tsx
-- on the artist's own profile, but it is not meaningful to expose to other
-- callers, and it is not part of any public artist-page display.

REVOKE SELECT (username)        ON public.profiles FROM anon, authenticated;
REVOKE SELECT (terms_agreed_at) ON public.profiles FROM anon, authenticated;

-- Re-grant read access for each user to see their own sensitive columns via
-- a SECURITY DEFINER function. This lets fetchProfile (or any own-row read)
-- still retrieve username and terms_agreed_at without re-exposing them to
-- arbitrary callers.
CREATE OR REPLACE FUNCTION public.get_own_profile()
RETURNS SETOF public.profiles
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT * FROM public.profiles WHERE id = auth.uid();
$$;
