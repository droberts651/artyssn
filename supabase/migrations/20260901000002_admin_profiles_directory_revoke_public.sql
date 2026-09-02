-- Postgres grants EXECUTE on every new function to PUBLIC by default —
-- REVOKE ... FROM anon in the previous migration only removed a redundant
-- direct grant; anon (like every role) is implicitly a member of PUBLIC, so
-- it still had EXECUTE through that until now. Verified: admin_storage_usage
-- and admin_artist_last_logins have this same gap and were never tightened
-- (harmless there only because their own is_admin() gate still fires first —
-- the same is true here regardless), but since this migration's whole point
-- is actually revoking anon's access rather than leaving a no-op REVOKE that
-- looks like it worked, close it properly.
revoke execute on function public.admin_profiles_directory() from public;
grant execute on function public.admin_profiles_directory() to authenticated;
