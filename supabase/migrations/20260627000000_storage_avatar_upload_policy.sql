-- Avatar upload was failing with "new row violates row-level security policy"
-- because the INSERT policy on storage.objects was not present in the live DB
-- (it was documented in 20260619000000 as existing but never created via migration).
--
-- File layout in the avatars bucket (after the filename fix in ArtistProfilePage.tsx):
--   {user_id}/avatar.jpg
--
-- Policies needed:
--   INSERT  — authenticated users may upload to their own {user_id}/ prefix
--   UPDATE  — same check (required for upsert re-uploads when file already exists)
--   SELECT  — public (bucket is already marked public=true, but belt-and-suspenders)
--
-- DROP IF EXISTS before CREATE because CREATE POLICY has no IF NOT EXISTS clause.

DROP POLICY IF EXISTS "Users can upload their own avatar"  ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatar"  ON storage.objects;
DROP POLICY IF EXISTS "Public can view avatars"            ON storage.objects;

-- INSERT: user may only upload under their own user-id prefix
CREATE POLICY "Users can upload their own avatar"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- UPDATE: same check; required when upsert=true replaces an existing avatar
CREATE POLICY "Users can update their own avatar"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- SELECT: belt-and-suspenders alongside the bucket's public=true flag
CREATE POLICY "Public can view avatars"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'avatars');
