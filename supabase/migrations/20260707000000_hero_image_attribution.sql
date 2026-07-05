ALTER TABLE public.hero_images
  ADD COLUMN IF NOT EXISTS attribution_name TEXT,   -- artist/photographer name shown publicly
  ADD COLUMN IF NOT EXISTS attribution_url  TEXT;   -- optional link (artist shop or bio page)

COMMENT ON COLUMN public.hero_images.attribution_name IS
  'Public-facing credit shown on the landing page hero (e.g. "Sarah K" or "Sarah K Ceramics").
   Distinct from label which is the internal admin note. Leave null for no attribution shown.';

COMMENT ON COLUMN public.hero_images.attribution_url IS
  'Optional URL for the attribution link — typically /artists/:id or /artists/:id/shop.
   Only used if attribution_name is set.';
