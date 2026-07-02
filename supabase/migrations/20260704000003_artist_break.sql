ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS on_break          BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS break_started_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS break_returns_at  TIMESTAMPTZ,     -- optional expected return date
  ADD COLUMN IF NOT EXISTS break_message     TEXT;            -- optional note shown on shop page

COMMENT ON COLUMN public.artist_accounts.on_break IS
  'When true, the artist shop is temporarily paused. Listings are hidden from
   browse/search/homepage but the shop page itself remains accessible with a
   break notice. Existing in-progress orders are unaffected.
   Separate from is_shop_published — break is a temporary pause of a live shop.';
