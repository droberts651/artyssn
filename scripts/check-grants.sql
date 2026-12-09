-- expected_profile_grants.sql — fails loudly if grants drift
--
-- Run after every `supabase db push` that touches profiles' grants, RLS, or
-- the RPCs that write to it (convert_to_artist, create_artist_account,
-- record_terms_agreement,
-- admin_set_forum_ban, admin_profiles_directory) — the anon email-leak this
-- guards against happened because nothing checked the grant state after a
-- deploy. A clean run produces no output at all (the DO block only speaks
-- on failure); a failed run raises an exception and this tool's `db query`
-- call exits non-zero, so silence == still safe, any output == regression.
--
-- Invoke: npm run check-grants
-- (or directly: supabase db query --linked -f scripts/check-grants.sql)
--
-- Checks profiles' column-level SELECT/UPDATE grants and the artist-signup
-- RPC execute grants. It remains a narrower
-- guardrail than a full schema diff, but it's the exact class of bug that
-- actually happened twice on this table (missing grant, then an over-broad
-- one), so it's the one worth running on every push, not just once.
--
-- Two things deliberately excluded, found by actually running the first cut
-- of this check against the live grant state and verifying each result:
--   - `role` isn't in the sensitive-column list below. It has to stay
--     SELECT-granted — public queries filter .eq("role","artist"), and
--     Postgres requires column-level SELECT for filter columns too, not
--     just projected ones. Including it here would fail on every run.
--   - INSERT and REFERENCES aren't checked, only SELECT/UPDATE. Every table
--     in this project (not just profiles) grants both broadly by Supabase's
--     own default — REFERENCES has no exploitable surface via PostgREST at
--     all, and profiles has no permissive RLS INSERT policy for anon/
--     authenticated (only admins, via a separate ALL policy, and the
--     handle_new_user trigger's own SECURITY DEFINER insert) — confirmed
--     live: a raw INSERT attempt with a forged role/username as a non-admin
--     JWT gets blocked with 42501 regardless of the column grant. Checking
--     them here would flag something already independently blocked by RLS,
--     not a real regression.
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(grantee || ':' || privilege_type || ':' || column_name, ', ')
  INTO bad
  FROM information_schema.column_privileges
  WHERE table_schema = 'public' AND table_name = 'profiles'
    AND grantee IN ('anon', 'authenticated')
    AND privilege_type IN ('SELECT', 'UPDATE')
    AND column_name IN ('username', 'terms_agreed_at', 'terms_version',
                        'terms_reagreement_notified_at', 'forum_banned',
                        'forum_ban_reason', 'forum_banned_by', 'forum_banned_at');
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Sensitive profiles columns granted to client roles: %', bad;
  END IF;

  IF has_function_privilege('anon', 'public.create_artist_account()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous callers must not be able to create artist accounts';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.create_artist_account()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated callers must be able to create artist accounts';
  END IF;

  IF NOT has_function_privilege('anon', 'public.get_artist_signup_mode()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous callers must be able to read artist signup mode';
  END IF;
END $$;
