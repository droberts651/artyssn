-- Tracks whether send-fee-expiration-reminders has already emailed this
-- artist for each of the three touchpoints around a custom fee rate's
-- expiration — without these, a rate sitting in the "expiring soon" window
-- would get re-emailed on every daily run until it actually expires.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS fee_reminder_7day_sent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_reminder_2day_sent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_reminder_expired_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN public.artist_accounts.fee_reminder_7day_sent_at IS
  'Set by send-fee-expiration-reminders once the 7-day-out warning has gone
   out for the artist''s current custom_fee_expires_at. NULL means not sent
   yet. Reset to NULL whenever an admin sets a new custom_fee_expires_at
   (see AdminArtistsTab.tsx''s save-fee action) so a re-used or extended
   expiration date gets its own full set of reminders.';

COMMENT ON COLUMN public.artist_accounts.fee_reminder_2day_sent_at IS
  'Same as fee_reminder_7day_sent_at, for the 2-day-out warning.';

COMMENT ON COLUMN public.artist_accounts.fee_reminder_expired_sent_at IS
  'Same as fee_reminder_7day_sent_at, for the same-day confirmation sent
   once the rate has actually reverted to the platform default.';
