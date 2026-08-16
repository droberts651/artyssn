-- Tracks whether the send-invite-code-reminders cron job has already
-- emailed this code's holder — without this, a code sitting in the
-- "expiring soon" window would get re-emailed on every daily run until it
-- expires or gets used.
ALTER TABLE public.invite_codes
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN public.invite_codes.reminder_sent_at IS
  'Set by send-invite-code-reminders once an expiration-reminder email has
   gone out for this code. NULL means no reminder sent yet. Only codes
   linked to an artist_applications row get reminders (that''s the only
   place we have an email address to send to) — manually-created codes from
   the admin Invite Codes tab are skipped.';
