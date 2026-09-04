-- Two storage findings from the same report:
--
-- 1. item-media INSERT only checked `auth.role() = 'authenticated'` — any
--    logged-in account (not just artists) got free hosting on a public 50MB
--    bucket under the site's domain, with the mime allow-list as the only
--    filter. Flagged as deferred hardening in the function's introducing
--    migration (20260619000000). Fix: require public.is_artist() AND that
--    the path's own uid segment matches the caller — same
--    (storage.foldername(name))[2] convention the SELECT-listing policy
--    already uses (20260812000000), since item-media paths are always
--    images/{artist_id}/... or videos/{artist_id}/....
--
-- 2. return-photos is public = true — return-damage photos are
--    world-readable by anyone who has (or guesses) the URL. The INSERT
--    policy has the same "any authenticated user" gap as item-media, except
--    worse here: with upsert:true on the client, any authenticated caller
--    could overwrite another customer's or artist's return photo outright.
--    Fix: flip the bucket private, and replace both policies with a
--    can_access_return_photo() check — customer (order owner), artist (on
--    that order), or admin. Paths aren't per-uid folders here (they're
--    customer/{order_id}.ext or artist/{return_request_id}.ext — the return
--    flow uploads a customer's damage photo before a return_requests row
--    necessarily exists yet), so this needs an actual lookup, not a folder
--    match. orders/return_requests currently have zero rows in this
--    project, so there's no existing data to migrate — safe to change the
--    upload contract (path instead of full public URL) in the same pass;
--    see the accompanying app-code change renaming customer_photo_url /
--    artist_condition_photo_url to _path.

-- ── item-media: restrict upload to the artist's own folder ─────────────────
DROP POLICY IF EXISTS "Artists can upload item media" ON storage.objects;
CREATE POLICY "Artists can upload item media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'item-media'
    AND public.is_artist()
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- ── return-photos: private bucket, ownership-checked access ────────────────
UPDATE storage.buckets SET public = false WHERE id = 'return-photos';

CREATE OR REPLACE FUNCTION public.can_access_return_photo(object_name text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix   text;
  v_id_text  text;
  v_id       uuid;
  v_order_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_admin() THEN
    RETURN true;
  END IF;

  -- Paths are always {prefix}/{uuid}.{ext} — customer/{order.id}.ext
  -- (uploaded before a return_requests row necessarily exists) or
  -- artist/{return_requests.id}.ext.
  v_prefix  := split_part(object_name, '/', 1);
  v_id_text := split_part(split_part(object_name, '/', 2), '.', 1);

  BEGIN
    v_id := v_id_text::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  IF v_prefix = 'customer' THEN
    v_order_id := v_id;
  ELSIF v_prefix = 'artist' THEN
    SELECT order_id INTO v_order_id FROM public.return_requests WHERE id = v_id;
  ELSE
    RETURN false;
  END IF;

  IF v_order_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.orders o WHERE o.id = v_order_id AND o.user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.order_items oi WHERE oi.order_id = v_order_id AND oi.artist_id = auth.uid()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.can_access_return_photo(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.can_access_return_photo(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.can_access_return_photo(text) TO authenticated;

-- Both columns held full public URLs, which no longer resolve once the
-- bucket is private — the app now stores/resolves bare storage paths and
-- signs them on demand at render time (see ReturnPhotoImage.tsx). Renamed
-- so a _path column never gets mistaken for something directly usable as an
-- <img src>. Safe: zero rows in return_requests right now.
ALTER TABLE public.return_requests RENAME COLUMN customer_photo_url TO customer_photo_path;
ALTER TABLE public.return_requests RENAME COLUMN artist_condition_photo_url TO artist_condition_photo_path;

DROP POLICY IF EXISTS "return_photos_read" ON storage.objects;
CREATE POLICY "return_photos_read" ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'return-photos' AND public.can_access_return_photo(name));

DROP POLICY IF EXISTS "return_photos_upload" ON storage.objects;
CREATE POLICY "return_photos_upload" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'return-photos' AND public.can_access_return_photo(name));

-- Both upload call sites use { upsert: true } to replace an existing photo
-- (a customer/artist re-submitting) — there was no UPDATE policy at all
-- before this, so add one with the same check rather than leave upsert's
-- behavior on an existing object undefined by RLS.
DROP POLICY IF EXISTS "return_photos_update" ON storage.objects;
CREATE POLICY "return_photos_update" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'return-photos' AND public.can_access_return_photo(name))
  WITH CHECK (bucket_id = 'return-photos' AND public.can_access_return_photo(name));
