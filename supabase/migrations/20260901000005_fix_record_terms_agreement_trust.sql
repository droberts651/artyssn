-- record_terms_agreement(new_terms_version integer) trusted a client-supplied
-- version number — a raw REST call could set terms_version to an old value
-- and permanently dodge the re-agreement banner. A milder version of exactly
-- the forgery this RPC was built to prevent for terms_agreed_at.
--
-- No server-side source of truth for "the current version" existed anywhere
-- in the DB before this — src/lib/termsVersion.ts's CURRENT_TERMS_VERSION was
-- (and until now, had to be) the only place it lived. current_terms_version()
-- below is that source of truth now; record_terms_agreement() reads from it
-- instead of trusting a parameter. See the updated comment in
-- termsVersion.ts for the manual-sync step this adds when the version bumps.
create or replace function public.current_terms_version()
returns integer
language sql
immutable
as $$
  select 3;
$$;

-- Drop the old (integer) overload entirely — CREATE OR REPLACE can't change
-- a function's argument list, so leaving it in place would leave the
-- vulnerable version still callable alongside the new one.
drop function if exists public.record_terms_agreement(integer);

create or replace function public.record_terms_agreement()
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.profiles
  set terms_agreed_at = now(),
      terms_version = public.current_terms_version(),
      terms_reagreement_notified_at = null
  where id = auth.uid();
end;
$$;

revoke execute on function public.record_terms_agreement() from public;
grant execute on function public.record_terms_agreement() to authenticated;

-- current_terms_version() itself is safe to expose broadly — it's a
-- read-only constant, not a document a client could misuse.
grant execute on function public.current_terms_version() to anon, authenticated;
