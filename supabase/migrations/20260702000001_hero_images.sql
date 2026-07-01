-- Hero image manager: lets admins upload/reorder/toggle the landing page hero rotation
-- instead of the hardcoded array in src/components/Hero.tsx.

CREATE TABLE IF NOT EXISTS public.hero_images (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url           TEXT NOT NULL,
  storage_path  TEXT NOT NULL,       -- e.g. "hero-images/filename.jpg", or "local/..." for
                                     -- the pre-existing images shipped under /public/images
  label         TEXT,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.hero_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "hero images public read" ON public.hero_images
  FOR SELECT USING (true);

CREATE POLICY "hero images admin" ON public.hero_images
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- Seed with the images currently hardcoded in Hero.tsx so the rotation is unchanged
-- until an admin uploads/reorders via the dashboard.
INSERT INTO public.hero_images (url, storage_path, label, sort_order, is_active) VALUES
  ('/images/IMG_2611.jpg', 'local/IMG_2611.jpg', 'IMG_2611', 0, true),
  ('/images/IMG_2612.jpg', 'local/IMG_2612.jpg', 'IMG_2612', 1, true),
  ('/images/IMG_2613.jpg', 'local/IMG_2613.jpg', 'IMG_2613', 2, true),
  ('/images/IMG_2614.jpg', 'local/IMG_2614.jpg', 'IMG_2614', 3, true),
  ('/images/IMG_2615.jpg', 'local/IMG_2615.jpg', 'IMG_2615', 4, true),
  ('/images/IMG_2619.jpg', 'local/IMG_2619.jpg', 'IMG_2619', 5, true);

-- Storage bucket for new admin uploads (public read, admin write).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'hero-images',
  'hero-images',
  true,
  10485760, -- 10 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public             = EXCLUDED.public,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "hero images storage read" ON storage.objects
  FOR SELECT USING (bucket_id = 'hero-images');

CREATE POLICY "hero images storage admin" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'hero-images' AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
