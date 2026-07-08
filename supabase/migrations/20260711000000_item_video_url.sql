ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS video_url TEXT;

COMMENT ON COLUMN public.items.video_url IS
  'Optional product video (trimmed to 20s, audio stripped client-side via VideoTrimmer,
   uploaded to item-media/videos/{artistId}/...). NULL when no video was added.';
