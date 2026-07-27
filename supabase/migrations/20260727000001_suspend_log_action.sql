-- Extend account_deletion_log to cover shop suspend/unsuspend events.
-- These were previously unlogged; the reason field was already captured on
-- artist_accounts.admin_suspended_reason but had no audit trail entry.

ALTER TABLE public.account_deletion_log
  DROP CONSTRAINT IF EXISTS account_deletion_log_action_check;
ALTER TABLE public.account_deletion_log
  ADD CONSTRAINT account_deletion_log_action_check
  CHECK (action IN ('soft_delete', 'reactivate', 'hard_delete', 'suspend', 'unsuspend'));
