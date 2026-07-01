ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS is_shop_published BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.artist_accounts.is_shop_published IS
  'When false, the public shop page at /artists/:id/shop redirects away.
   Artist must complete the onboarding checklist before the publish button is enabled.
   Defaults to false so new artists cannot accidentally go live with empty shops.';
