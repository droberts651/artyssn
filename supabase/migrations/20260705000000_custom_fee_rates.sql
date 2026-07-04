ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS custom_fee_percent  INTEGER
    CHECK (custom_fee_percent IS NULL OR (custom_fee_percent >= 0 AND custom_fee_percent <= 50)),
  ADD COLUMN IF NOT EXISTS custom_fee_expires_at TIMESTAMPTZ;

COMMENT ON COLUMN public.artist_accounts.custom_fee_percent IS
  'Custom platform fee percentage for this artist. NULL = use platform default (15%).
   Applied at payment time and payout time. Reverts to default after custom_fee_expires_at
   if set. Must be between 0 and 50.';

COMMENT ON COLUMN public.artist_accounts.custom_fee_expires_at IS
  'When the custom fee rate expires and reverts to the platform default.
   NULL = custom rate never expires.';

-- Store the effective rate used on each transaction for audit trail
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS effective_fee_percent INTEGER;

COMMENT ON COLUMN public.transactions.effective_fee_percent IS
  'The actual fee percentage applied to this transaction. Captured at payment time
   so financial records are accurate even if the artist rate changes later.';
