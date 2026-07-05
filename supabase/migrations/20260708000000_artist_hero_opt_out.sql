ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS hero_opt_out BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.artist_accounts.hero_opt_out IS
  'When true, none of this artist''s listing/bio/story images are shown in the
   admin hero image browser or eligible for the landing page hero rotation.
   Set by admin on request per the Content Use clause opt-out in the Artist Agreement.';
