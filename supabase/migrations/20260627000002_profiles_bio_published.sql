ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_bio_published BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_bio_published IS
  'When false, the public bio page at /artists/:id redirects to the shop.
   Artist must explicitly publish their bio from the profile editor.
   Defaults to false so new artists are not exposed with empty bios.';
