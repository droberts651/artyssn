-- Admin-only storage usage report, computed directly from storage.objects
-- rather than relying on Supabase's own project-usage dashboard (which the
-- artist has seen report an inaccurate total). storage.objects.metadata is a
-- jsonb blob Supabase Storage itself writes on every upload/replace, with a
-- 'size' field in bytes — this sums straight from that source of truth.
--
-- SECURITY DEFINER so it can read storage.objects (not exposed to regular
-- clients) while still gating on is_admin() itself, same pattern as
-- admin_purge_artist.
CREATE OR REPLACE FUNCTION public.admin_storage_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buckets jsonb;
  v_item_media_folders jsonb;
  v_top_owners jsonb;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  -- Per-bucket totals — the headline numbers to compare against Supabase's
  -- own (currently inaccurate) dashboard figure.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'bucket', bucket_id,
    'bytes', total_bytes,
    'fileCount', file_count
  ) ORDER BY total_bytes DESC), '[]'::jsonb)
  INTO v_buckets
  FROM (
    SELECT bucket_id,
           COALESCE(SUM((metadata->>'size')::bigint), 0) AS total_bytes,
           COUNT(*) AS file_count
    FROM storage.objects
    GROUP BY bucket_id
  ) b;

  -- item-media is the largest bucket in practice — break it down by its
  -- top-level folder type (the 1st path segment: images/videos/stories/
  -- story-images/story-videos — see every real upload call site in
  -- CreateItemForm.tsx, EditItemForm.tsx, AddonItemForm.tsx,
  -- ArtistStoriesPage.tsx, StoryBlockEditor.tsx).
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'folder', folder,
    'bytes', total_bytes,
    'fileCount', file_count
  ) ORDER BY total_bytes DESC), '[]'::jsonb)
  INTO v_item_media_folders
  FROM (
    SELECT (storage.foldername(name))[1] AS folder,
           COALESCE(SUM((metadata->>'size')::bigint), 0) AS total_bytes,
           COUNT(*) AS file_count
    FROM storage.objects
    WHERE bucket_id = 'item-media'
    GROUP BY (storage.foldername(name))[1]
  ) f;

  -- Top 15 owners by combined usage across item-media (folder/{ownerId}/...,
  -- 2nd path segment) and artist-banners ({ownerId}/..., 1st segment), to
  -- spot outliers driving overall usage. "Owner" rather than "artist" since
  -- the id is whatever auth.uid() was at upload time — in practice always an
  -- artist, but not guaranteed by the schema.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'ownerId', owner_id,
    'bytes', total_bytes,
    'fileCount', file_count
  ) ORDER BY total_bytes DESC), '[]'::jsonb)
  INTO v_top_owners
  FROM (
    SELECT owner_id, SUM(total_bytes) AS total_bytes, SUM(file_count) AS file_count
    FROM (
      SELECT (storage.foldername(name))[2] AS owner_id,
             COALESCE((metadata->>'size')::bigint, 0) AS total_bytes,
             1 AS file_count
      FROM storage.objects
      WHERE bucket_id = 'item-media'
      UNION ALL
      SELECT (storage.foldername(name))[1] AS owner_id,
             COALESCE((metadata->>'size')::bigint, 0) AS total_bytes,
             1 AS file_count
      FROM storage.objects
      WHERE bucket_id = 'artist-banners'
    ) combined
    WHERE owner_id IS NOT NULL
    GROUP BY owner_id
    ORDER BY SUM(total_bytes) DESC
    LIMIT 15
  ) t;

  RETURN jsonb_build_object(
    'buckets', v_buckets,
    'itemMediaFolders', v_item_media_folders,
    'topOwners', v_top_owners,
    'computedAt', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_storage_usage() TO authenticated;
