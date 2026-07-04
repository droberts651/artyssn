-- Lets an applicant reply to an admin's "request more info" question without
-- an account. The email sent to them includes a link with a per-application
-- secret token; the reply page (public, no auth) uses it to prove it's really
-- that applicant before writing back to this row. Keeps the whole Q&A inside
-- the application record instead of split between the app and an email inbox.

ALTER TABLE public.artist_applications
  ADD COLUMN IF NOT EXISTS info_reply_token     TEXT,
  ADD COLUMN IF NOT EXISTS applicant_reply      TEXT,
  ADD COLUMN IF NOT EXISTS applicant_replied_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS artist_applications_info_reply_token_idx
  ON public.artist_applications(info_reply_token)
  WHERE info_reply_token IS NOT NULL;

COMMENT ON COLUMN public.artist_applications.info_reply_token IS
  'Per-application secret included in the "request more info" email reply link.
   Only that link can write applicant_reply for this row (checked in the
   submit-application-reply edge function, not via RLS — applicants have no session).';
