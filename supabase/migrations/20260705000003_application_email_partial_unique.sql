-- Drop the hard unique constraint that prevents reapplication after decline
ALTER TABLE public.artist_applications
  DROP CONSTRAINT IF EXISTS artist_applications_email_key;

-- Replace with a partial unique index — only one active application per email
-- Declined and approved applications don't block reapplication
CREATE UNIQUE INDEX IF NOT EXISTS artist_applications_active_email_unique
  ON public.artist_applications(email)
  WHERE status IN ('pending', 'info_requested');
