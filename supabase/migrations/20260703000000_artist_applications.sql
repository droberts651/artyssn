-- Artist application system: public multi-step form at /artist/apply feeds a
-- new admin review queue. Approving generates an invite_codes row (reusing the
-- existing invite -> signup flow unchanged) and emails the applicant.

CREATE TABLE IF NOT EXISTS public.artist_applications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Contact
  full_name       TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  location        TEXT,                    -- city/state, optional
  -- Craft
  craft_type      TEXT NOT NULL,           -- e.g. "Ceramics", "Woodworking", "Jewelry"
  craft_summary   TEXT NOT NULL,           -- one paragraph: what they make
  process_description TEXT NOT NULL,       -- how they make it — the handmade verification
  -- Links
  website_url     TEXT,
  instagram_url   TEXT,
  other_url       TEXT,                    -- Etsy, portfolio, etc.
  -- Work photos (stored in Supabase Storage, up to 6)
  photo_urls      TEXT[] NOT NULL DEFAULT '{}',
  -- Admin workflow
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'declined')),
  admin_notes     TEXT,                    -- internal notes, never shown to applicant
  invite_code_id  UUID REFERENCES public.invite_codes(id),
  reviewed_at     TIMESTAMPTZ,
  reviewed_by     UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS artist_applications_status_idx ON public.artist_applications(status);
CREATE INDEX IF NOT EXISTS artist_applications_email_idx  ON public.artist_applications(email);

ALTER TABLE public.artist_applications ENABLE ROW LEVEL SECURITY;

-- Public insert (anyone can apply — applicants don't have accounts yet)
CREATE POLICY "anyone can apply" ON public.artist_applications
  FOR INSERT WITH CHECK (true);

-- Admin full access
CREATE POLICY "admin manages applications" ON public.artist_applications
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- Storage bucket for applicant work photos.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'application-photos',
  'application-photos',
  true,
  10485760, -- 10 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public             = EXCLUDED.public,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Anyone can upload (applicant hasn't created an account yet)
CREATE POLICY "public upload application photos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'application-photos');

-- Public read
CREATE POLICY "public read application photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'application-photos');

-- Admin delete
CREATE POLICY "admin delete application photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'application-photos' AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
