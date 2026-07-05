-- Tracks when an artist was first shown the re-agreement banner for the
-- current terms version, so admin has a fair, per-artist clock to judge
-- "enough time has passed" before manually suspending a shop that hasn't
-- re-agreed. There is no automatic enforcement — this column only powers
-- an admin-facing signal.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS terms_reagreement_notified_at TIMESTAMPTZ;

COMMENT ON COLUMN public.profiles.terms_reagreement_notified_at IS
  'Timestamp of the first dashboard visit where this artist was shown the
   re-agreement banner for a terms_version newer than what they last agreed
   to. Set once per version bump (cleared back to NULL when the artist
   re-agrees), so admin can see how long someone has been on notice.
   Purely informational — no automated action is taken on it.';

GRANT SELECT (terms_reagreement_notified_at) ON public.profiles TO authenticated;
GRANT UPDATE (terms_reagreement_notified_at) ON public.profiles TO authenticated;
