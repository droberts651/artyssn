-- Stage 4: narrows authenticated's column-level access to profiles the same
-- way 93020e3 already did for anon. Prerequisites (see commit history):
--   - 20260901000001/2: admin_profiles_directory RPC — admin dashboard no
--     longer reads username/forum_ban*/terms_* directly.
--   - (app-side) get_own_profile() wired into every own-row read.
--   - 20260901000003: record_terms_agreement / admin_set_forum_ban RPCs —
--     nothing client-side writes terms_agreed_at or the forum_ban* columns
--     directly any more, and since record_terms_agreement is SECURITY
--     DEFINER, nothing needs direct UPDATE on terms_version or
--     terms_reagreement_notified_at either any more — excluded from the
--     UPDATE grant below for that reason, not just terms_agreed_at.
--
-- SELECT list is the bucket-(a) union from the Stage 1 inventory — same
-- columns already granted to anon. UPDATE list is the audited union of
-- every remaining direct client-side profiles .update() (own-row only —
-- the two admin writes-to-someone-else's-row went behind
-- admin_set_forum_ban instead).
--
-- The 20260707000001 / 20260709000000 column UPDATE grants (terms_version,
-- terms_reagreement_notified_at) become redundant here — both are being
-- actively REVOKEd, not carried forward. Left in migration history as-is.
--
-- New profiles column that clients read or write? Add it to the matching
-- list here AND the anon list in 93020e3, or PostgREST returns 42501.
revoke select on public.profiles from authenticated;
revoke update on public.profiles from authenticated;

grant select (
  id,
  role,
  full_name,
  avatar_url,
  bio,
  bio_blocks,
  is_bio_published,
  location,
  accepts_custom_orders
) on public.profiles to authenticated;

grant update (
  full_name,
  avatar_url,
  bio,
  bio_blocks,
  is_bio_published,
  location,
  accepts_custom_orders,
  updated_at
) on public.profiles to authenticated;
