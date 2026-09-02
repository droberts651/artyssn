-- Prerequisite for Stage 4 of narrowing authenticated on profiles. The
-- planned UPDATE column grant explicitly excludes terms_agreed_at and the
-- forum_ban* columns (self-service tampering risk — a customer could
-- otherwise fabricate their own terms_agreed_at, or any authenticated user
-- unban themselves from the forum). But two real write paths currently set
-- those columns via a direct client-side .update(): ArtistAgreementPage.tsx
-- (terms_agreed_at) and AdminArtistsTab.tsx / AdminForumTab.tsx (the
-- forum_ban* columns, admin writing to someone ELSE's row — the same
-- admin-vs-authenticated problem admin_profiles_directory solved for reads).
-- Applying the planned grant without moving these behind RPCs first would
-- break the agreement-recording flow and forum ban/unban outright.

-- Records the CALLING user's own agreement to the given terms version.
-- Stamps terms_agreed_at server-side (now()) rather than trusting a
-- client-supplied timestamp — the whole point of excluding that column
-- from the client UPDATE grant.
create or replace function public.record_terms_agreement(new_terms_version integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.profiles
  set terms_agreed_at = now(),
      terms_version = new_terms_version,
      terms_reagreement_notified_at = null
  where id = auth.uid();
end;
$$;

revoke execute on function public.record_terms_agreement(integer) from public;
grant execute on function public.record_terms_agreement(integer) to authenticated;

-- Admin-only: bans or unbans a forum author. Mirrors admin_profiles_directory's
-- is_admin() gate. forum_banned_by is stamped from auth.uid() server-side
-- (never trusts a client-supplied admin id) when banning, and cleared on unban.
create or replace function public.admin_set_forum_ban(target_user_id uuid, banned boolean, reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not is_admin() then
    raise exception 'Admin access required';
  end if;

  update public.profiles
  set forum_banned = banned,
      forum_ban_reason = case when banned then reason else null end,
      forum_banned_by = case when banned then auth.uid() else null end,
      forum_banned_at = case when banned then now() else null end
  where id = target_user_id;
end;
$$;

revoke execute on function public.admin_set_forum_ban(uuid, boolean, text) from public;
grant execute on function public.admin_set_forum_ban(uuid, boolean, text) to authenticated;
