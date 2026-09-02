-- Three independent gaps, any one of which was enough to become a fully
-- functional artist (listings + eventual payouts) without ever going
-- through the invite-code/curation flow at all.

-- 1. handle_new_user() trusted client-supplied signup metadata for role —
--    a direct supabase.auth.signUp({options:{data:{role:'artist'}}}) call,
--    bypassing AuthPage.tsx's JS-only invite-code gate entirely, got a
--    fully-functional artist account (role AND the artist_accounts row,
--    both set atomically by this same trigger). Every signup becomes a
--    customer now, full stop; the only path to becoming an artist is
--    convert_to_artist(), which re-validates the invite code server-side.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.profiles (id, full_name, username, role, created_at, updated_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.email,
    'customer',
    now(),
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 2. invite_codes had a public, unrestricted SELECT policy — any
--    completely anonymous GET could list every code, including which ones
--    are currently unused (confirmed live before writing this fix: a
--    plain anon-key request returned real, valid, never-used codes).
--    Replaced with a function that only ever answers true/false for one
--    specific code, never lists anything.
drop policy "public can validate codes" on public.invite_codes;

create or replace function public.validate_invite_code(p_code text)
returns boolean
language sql
security definer
set search_path to 'public'
stable
as $$
  select exists (
    select 1 from public.invite_codes
    where code = p_code
      and use_count < max_uses
      and (expires_at is null or expires_at > now())
  );
$$;

-- 3. increment_invite_use() did zero validation of its own — it blindly
--    incremented whatever id it was handed — and was independently
--    exposed to anon/authenticated/PUBLIC. Combined with #2 (which
--    exposed every code's id, not just its code string, to the same
--    anonymous request), anyone could have exhausted a real invite code's
--    use_count before its intended recipient ever got to use it, with no
--    benefit to themselves — pure griefing. Its only legitimate caller
--    (the old direct-signup path in AuthPage.tsx) is being replaced by
--    convert_to_artist(), which already does this same increment
--    atomically as part of its own validated transaction. Drop rather
--    than leave dead, still-dangerous surface behind.
drop function if exists public.increment_invite_use(uuid);

-- 4. items' INSERT policy checked only row ownership (auth.uid() =
--    artist_id), never role — any authenticated user, including a plain
--    customer, could set artist_id to their own id and publish a fully
--    functional listing directly via PostgREST, skipping the entire
--    artist-application/curation model. is_artist() is the same helper
--    already used elsewhere for exactly this kind of check.
alter policy "artists can insert own items" on public.items
  with check (auth.uid() = artist_id and public.is_artist());
