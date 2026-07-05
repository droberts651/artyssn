-- Add version tracking to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS terms_version INTEGER;

-- All existing artists who have agreed are on version 1
UPDATE public.profiles
  SET terms_version = 1
  WHERE terms_agreed_at IS NOT NULL;

COMMENT ON COLUMN public.profiles.terms_version IS
  'Version of the artist agreement the user has agreed to.
   NULL = never agreed. Compare against CURRENT_TERMS_VERSION in the app.
   When CURRENT_TERMS_VERSION is incremented, artists with lower versions
   see a re-agreement banner on their dashboard.';

-- Grant the same column-level access as terms_agreed_at
-- (terms_version is equally sensitive — internal record, not public)
GRANT SELECT (terms_version) ON public.profiles TO authenticated;
GRANT UPDATE (terms_version) ON public.profiles TO authenticated;
