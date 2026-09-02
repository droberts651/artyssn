-- Stage 2 of narrowing authenticated's column-level access to profiles (see
-- 93020e3 for the equivalent anon fix). useAdminData.ts's artist-directory
-- query currently reads username (the artist's auth email), forum_banned,
-- forum_ban_reason, terms_version, and terms_reagreement_notified_at
-- directly off profiles as `authenticated` — none of which any non-admin
-- authenticated user should be able to read for someone else's row. Moving
-- this behind a SECURITY DEFINER RPC (same pattern as admin_storage_usage /
-- admin_artist_last_logins) means the admin dashboard no longer depends on
-- a broad table/column grant, so that grant can be narrowed in a later
-- migration without breaking it.
--
-- Flattens the artist_accounts embed into top-level columns — RETURNS TABLE
-- can't express PostgREST's nested-object embedding, and useAdminData.ts's
-- own Artist type is already flat, so this is a net simplification on the
-- client side, not just a security move.
create or replace function public.admin_profiles_directory()
returns table(
  id uuid,
  full_name text,
  email text,
  created_at timestamptz,
  forum_banned boolean,
  forum_ban_reason text,
  terms_version integer,
  terms_reagreement_notified_at timestamptz,
  store_name text,
  on_break boolean,
  break_returns_at timestamptz,
  custom_fee_percent integer,
  custom_fee_expires_at timestamptz,
  admin_suspended boolean,
  admin_suspended_reason text,
  admin_suspended_at timestamptz,
  account_deactivated_at timestamptz,
  hero_opt_out boolean
)
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    p.id, p.full_name, p.username as email, p.created_at,
    p.forum_banned, p.forum_ban_reason,
    p.terms_version, p.terms_reagreement_notified_at,
    a.store_name, a.on_break, a.break_returns_at,
    a.custom_fee_percent, a.custom_fee_expires_at,
    a.admin_suspended, a.admin_suspended_reason, a.admin_suspended_at,
    a.account_deactivated_at, a.hero_opt_out
  from public.profiles p
  left join public.artist_accounts a on a.user_id = p.id
  where p.role = 'artist'
  order by p.created_at desc;
end;
$$;

revoke execute on function public.admin_profiles_directory() from anon;
grant execute on function public.admin_profiles_directory() to authenticated;
