ALTER TABLE public.artist_applications
  DROP CONSTRAINT IF EXISTS artist_applications_status_check;

ALTER TABLE public.artist_applications
  ADD CONSTRAINT artist_applications_status_check
  CHECK (status IN ('pending', 'info_requested', 'approved', 'declined'));

ALTER TABLE public.artist_applications
  ADD COLUMN IF NOT EXISTS info_request_question TEXT,
  ADD COLUMN IF NOT EXISTS info_requested_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS info_requested_by     UUID REFERENCES auth.users(id);
