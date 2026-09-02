-- is_admin() previously checked only profiles.role = 'admin' — a bare
-- password-only (aal1) session already had full admin capability through
-- every one of the 23 RLS policies that call this function, and a
-- password-only attacker doesn't need anything more than the password to
-- reach it. Same fix as the admin-* edge functions (decodeAal.ts) — this
-- is the RLS-level equivalent.
--
-- Deliberately deferred until now: applying this before the site's own
-- admin account had MFA enrolled would have locked the owner out of every
-- admin-only table/row the instant it deployed. Verified live before this
-- migration that a real, verified TOTP factor now exists for that account.
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) and coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2';
$$;
