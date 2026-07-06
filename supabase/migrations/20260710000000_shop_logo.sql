ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS shop_logo_url TEXT;

COMMENT ON COLUMN public.artist_accounts.shop_logo_url IS
  'Optional shop logo uploaded by the artist. Distinct from profiles.avatar_url
   (personal photo). Used in shop header and story bylines. Renders with
   object-contain to preserve logo proportions without cropping.';

-- Storage bucket is created via Supabase dashboard, not SQL, matching the
-- existing artist-banners bucket (also dashboard-created, not committed here).
-- Bucket name: artist-logos
-- Public: true
-- Allowed MIME types: image/jpeg, image/png, image/webp, image/svg+xml
-- RLS: public SELECT; authenticated INSERT/UPDATE/DELETE where
--      (storage.foldername(name))[1] = auth.uid()::text
