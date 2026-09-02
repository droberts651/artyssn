-- Drift found via a manual live-vs-migrations diff (supabase db pull/dump both
-- need Docker, unavailable here, so this was done with direct pg_policies
-- queries against the linked project instead of an automated schema diff).
-- 11 of 20 storage.objects policies and 1 profiles-adjacent RLS policy exist
-- only in the live project — created via the dashboard at some point, never
-- captured in a migration. Confirms the storage-drift concern directly:
-- rebuilding this project from supabase/migrations/ alone would silently
-- drop artist item-media/banner/logo upload-update-delete access and return-
-- photo access entirely.
--
-- Every function (28/28) and every other RLS policy (97/98) IS already
-- tracked — this was the full extent of the drift found, not a symptom of a
-- wider pattern. Also checked: RLS is enabled on every public table (no
-- table is unprotected), and the "anon has DELETE/INSERT/UPDATE/SELECT on
-- almost everything" result that shows up if you query role_table_grants
-- directly is Supabase's own standard baseline (present on every table
-- verified, not just profiles) — RLS is the actual gate, not the grant.
--
-- Purely a backfill: DROP IF EXISTS + CREATE reproduces exactly what's
-- already live, so applying this to the linked project is a no-op (each
-- policy is dropped and immediately recreated identically, inside one
-- statement each — no window where it doesn't exist). The point is making
-- supabase/migrations/ the accurate source of truth going forward, and safe
-- to replay on the staging project whenever that gets built.

-- ── storage.objects: artist-logos bucket ────────────────────────────────────
DROP POLICY IF EXISTS "Artist logos public read 1cj652a_0" ON storage.objects;
CREATE POLICY "Artist logos public read 1cj652a_0" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'artist-logos');

DROP POLICY IF EXISTS "Artists can upload own logo 1cj652a_0" ON storage.objects;
CREATE POLICY "Artists can upload own logo 1cj652a_0" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'artist-logos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Artists can update own logo 1cj652a_0" ON storage.objects;
CREATE POLICY "Artists can update own logo 1cj652a_0" ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'artist-logos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Artists can delete own logo 1cj652a_0" ON storage.objects;
CREATE POLICY "Artists can delete own logo 1cj652a_0" ON storage.objects
  FOR DELETE
  USING (bucket_id = 'artist-logos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ── storage.objects: artist-banners bucket ──────────────────────────────────
DROP POLICY IF EXISTS "Artists can upload their own banner" ON storage.objects;
CREATE POLICY "Artists can upload their own banner" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'artist-banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Artists can update their own banner" ON storage.objects;
CREATE POLICY "Artists can update their own banner" ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'artist-banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Artists can delete their own banner" ON storage.objects;
CREATE POLICY "Artists can delete their own banner" ON storage.objects
  FOR DELETE
  USING (bucket_id = 'artist-banners' AND auth.uid()::text = (storage.foldername(name))[1]);

-- ── storage.objects: item-media bucket ──────────────────────────────────────
DROP POLICY IF EXISTS "Artists can upload item media" ON storage.objects;
CREATE POLICY "Artists can upload item media" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'item-media' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Artists can delete their own item media" ON storage.objects;
CREATE POLICY "Artists can delete their own item media" ON storage.objects
  FOR DELETE
  USING (bucket_id = 'item-media' AND auth.uid() = owner);

-- ── storage.objects: return-photos bucket ───────────────────────────────────
DROP POLICY IF EXISTS "return_photos_read" ON storage.objects;
CREATE POLICY "return_photos_read" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'return-photos');

DROP POLICY IF EXISTS "return_photos_upload" ON storage.objects;
CREATE POLICY "return_photos_upload" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'return-photos' AND auth.role() = 'authenticated');

-- ── public.artist_accounts ───────────────────────────────────────────────────
DROP POLICY IF EXISTS "Public can read artist accounts" ON public.artist_accounts;
CREATE POLICY "Public can read artist accounts" ON public.artist_accounts
  FOR SELECT
  USING (true);
