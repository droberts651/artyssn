-- Supabase's dashboard flags these two SELECT policies as overly broad: any
-- client (including anonymous, since roles = public) can LIST every file in
-- item-media and artist-banners via storage.objects, not just fetch a known
-- URL. Public buckets serve individual files through a separate CDN
-- passthrough endpoint that doesn't consult these policies at all, so
-- getPublicUrl() access is completely unaffected by this change — only
-- bucket-wide enumeration (.list()) is being closed off.
--
-- artist-banners stores every upload as ${user.id}/filename (owner uid is
-- the 1st path segment) — item-media stores as images/${user.id}/filename
-- (owner uid is the 2nd segment, since every path starts with the literal
-- "images/" prefix). The only real .list() call in the app
-- (ArtistDashboard.tsx, fetching an artist's own custom banner uploads)
-- already scopes to .list(user.id, ...) against artist-banners, so
-- restricting to the caller's own folder — indexed correctly per bucket —
-- is a clean fit with no functional loss.

DROP POLICY IF EXISTS "Public can view item media" ON storage.objects;
DROP POLICY IF EXISTS "Public read access for artist banners" ON storage.objects;

CREATE POLICY "Artists can list their own item media and banners"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    (bucket_id = 'artist-banners' AND (storage.foldername(name))[1] = auth.uid()::text)
    OR (bucket_id = 'item-media' AND (storage.foldername(name))[2] = auth.uid()::text)
  );
