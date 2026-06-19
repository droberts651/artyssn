-- Capture and enforce storage bucket configuration.
--
-- All three buckets were created directly in the Supabase dashboard and previously had
-- no migration tracking. Using ON CONFLICT DO UPDATE makes this safe to re-run and also
-- initialises buckets in fresh/staging environments from scratch.
--
-- ┌─────────────────────────────────────────────────────────────────────────────────────┐
-- │ Bucket layout                                                                       │
-- ├──────────────┬──────────────────────────────────────────────────────────────────────┤
-- │ item-media   │ Images and videos for item listings, separated by sub-folder:        │
-- │              │   images/{artist_id}/...  — client enforces ≤ 25 MB before upload   │
-- │              │   videos/{artist_id}/...  — client enforces ≤ 50 MB raw source and  │
-- │              │                             ≤ 20 MB / 20 s on the processed clip     │
-- │              │ A single 50 MB bucket limit covers the larger video cap.             │
-- │              │ The tighter 25 MB image cap is enforced client-side only             │
-- │              │ (CreateItemForm.tsx handleImageUpload). Splitting into two buckets   │
-- │              │ (item-images / item-videos) would allow separate limits but the      │
-- │              │ folder-based layout already provides logical separation with no RLS  │
-- │              │ or code changes required — not worth the disruption.                 │
-- ├──────────────┼──────────────────────────────────────────────────────────────────────┤
-- │ avatars      │ Profile photos. 5 MB cap, images only.                               │
-- ├──────────────┼──────────────────────────────────────────────────────────────────────┤
-- │return-photos │ Photos attached to return requests. Previously had no file_size_limit │
-- │              │ or allowed_mime_types — this migration adds a 25 MB cap and          │
-- │              │ restricts to image MIME types, consistent with item images.           │
-- └──────────────┴──────────────────────────────────────────────────────────────────────┘
--
-- Video duration enforcement — UI-only, intentionally not duplicated server-side:
--
--   The 20-second clip limit is enforced client-side only via VideoTrimmer.tsx, which
--   uses FFmpeg WASM to trim the video before upload. There is no edge function involved
--   in listing creation (images and videos are uploaded directly to Storage from the
--   browser, then the item row is inserted client-side). Accordingly there is no
--   server-side hook where duration can currently be validated.
--
--   A bucket file_size_limit cannot substitute for a duration check: a heavily-compressed
--   video could be long but small. However, at typical phone capture bitrates (5–8 Mbps)
--   a 20-second clip sits well under the 50 MB cap, so a duration-only bypass that also
--   slips under the size limit is unlikely in practice.
--
--   To harden this in future without a full listing-finalization edge function:
--     1. Add a Supabase Edge Function (or pg_net background job) triggered after INSERT
--        on public.items when image_url is set.
--     2. Download the video object from Storage, read the MP4/MOV container header
--        (duration lives in the moov atom — no full decode required), and set
--        items.status = 'rejected' with an error message if duration > 20 s.
--   Until then, the VideoTrimmer MAX_SECONDS constant is the sole enforcement point.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'item-media',
    'item-media',
    true,
    52428800,  -- 50 MB (50 * 1024 * 1024); videos may approach this cap; images are held
               -- to 25 MB by the client before this limit is ever reached
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime']
  ),
  (
    'avatars',
    'avatars',
    true,
    5242880,   -- 5 MB (5 * 1024 * 1024)
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'return-photos',
    'return-photos',
    true,
    26214400,  -- 25 MB (25 * 1024 * 1024); previously NULL — adding limit to prevent
               -- unbounded uploads and to match the image cap applied elsewhere
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public             = EXCLUDED.public,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies exist on storage.objects (created in the dashboard).
-- Documented here for reference — not recreated because they already exist and
-- CREATE POLICY does not support IF NOT EXISTS in the Postgres version in use.
--
-- item-media:
--   "Public can view item media"                SELECT  qual: bucket_id = 'item-media'
--   "Artists can upload item media"             INSERT  with_check: bucket_id = 'item-media'
--                                                         AND auth.role() = 'authenticated'
--   "Artists can delete their own item media"   DELETE  qual: bucket_id = 'item-media'
--                                                         AND auth.uid() = owner
--
-- avatars:
--   "Public can view avatars"                   SELECT  qual: bucket_id = 'avatars'
--   "Users can upload their own avatar"         INSERT  with_check: bucket_id = 'avatars'
--                                                         AND auth.role() = 'authenticated'
--
-- return-photos:
--   "return_photos_read"                        SELECT  qual: bucket_id = 'return-photos'
--   "return_photos_upload"                      INSERT  with_check: bucket_id = 'return-photos'
--                                                         AND auth.role() = 'authenticated'
--
-- Note: "Artists can upload item media" allows any authenticated user (not just artists)
-- to write to item-media. This is a mild over-grant — customers could in theory upload
-- files there. Tightening it to check profiles.role = 'artist' or to validate the object
-- path prefix (images/{auth.uid()} / videos/{auth.uid()}) would be a separate hardening
-- migration and is not addressed here.
