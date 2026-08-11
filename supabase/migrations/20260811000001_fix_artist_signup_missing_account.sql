-- Bug: an artist who signs up fresh via invite code (AuthPage.tsx's artist
-- signup path) never gets an artist_accounts row created. handle_new_user()
-- only ever inserted into profiles; the invite-redemption step that follows
-- (increment_invite_use) only bumps the invite code's use_count. The only
-- path that creates artist_accounts is the *separate* convert_to_artist()
-- RPC, used when an existing customer converts to an artist later — so any
-- brand-new artist account is silently missing it.
--
-- Symptom this caused: setting a custom fee % for such an artist in
-- AdminArtistsTab appears to succeed (the UPDATE matches zero rows and
-- Supabase doesn't error on that) but nothing is actually saved, because
-- there's no artist_accounts row to update. Same gap would affect store
-- name, on_break, hero_opt_out, and everything else scoped to that table.
--
-- Fix: handle_new_user() now creates the artist_accounts row itself for any
-- account it assigns the 'artist' role to, so every artist has one
-- regardless of which signup path they came through. convert_to_artist()
-- already does this with ON CONFLICT (user_id) DO NOTHING, so this doesn't
-- conflict with that path.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role text;
  assigned_role   user_role;
BEGIN
  requested_role := NEW.raw_user_meta_data->>'role';

  IF requested_role = 'artist' THEN
    assigned_role := 'artist';
  ELSE
    assigned_role := 'customer';
  END IF;

  INSERT INTO public.profiles (id, full_name, username, role, created_at, updated_at)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name'   -- Google OAuth uses 'name'
    ),
    NEW.email,
    assigned_role,
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  IF assigned_role = 'artist' THEN
    INSERT INTO public.artist_accounts (user_id, store_name, payout_enabled)
    VALUES (NEW.id, '', false)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- Backfill any existing artist profiles missing the row (Fiona Jungmann's
-- account, and any other artist who signed up the same way).
INSERT INTO public.artist_accounts (user_id, store_name, payout_enabled)
SELECT p.id, '', false
FROM public.profiles p
WHERE p.role = 'artist'
  AND NOT EXISTS (SELECT 1 FROM public.artist_accounts aa WHERE aa.user_id = p.id);
