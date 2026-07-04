-- Distinguishes a full "deactivate this artist" (listings removed + login banned)
-- from the lighter standalone "suspend shop visibility" action, which both set
-- admin_suspended — without this, the admin UI can't tell which one was used.
ALTER TABLE public.artist_accounts
  ADD COLUMN IF NOT EXISTS account_deactivated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS account_deactivated_by UUID REFERENCES auth.users(id);

COMMENT ON COLUMN public.artist_accounts.account_deactivated_at IS
  'Set only by the admin-deactivate-artist edge function''s "deactivate" action
   (listings soft-deleted + auth login banned), not by the standalone shop-suspend
   toggle. NULL means the account is not deactivated.';

-- Same protection as admin_suspended* — only an admin session may change these.
CREATE OR REPLACE FUNCTION public.protect_admin_suspension_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() AND (
    NEW.admin_suspended IS DISTINCT FROM OLD.admin_suspended OR
    NEW.admin_suspended_reason IS DISTINCT FROM OLD.admin_suspended_reason OR
    NEW.admin_suspended_at IS DISTINCT FROM OLD.admin_suspended_at OR
    NEW.admin_suspended_by IS DISTINCT FROM OLD.admin_suspended_by OR
    NEW.account_deactivated_at IS DISTINCT FROM OLD.account_deactivated_at OR
    NEW.account_deactivated_by IS DISTINCT FROM OLD.account_deactivated_by
  ) THEN
    RAISE EXCEPTION 'Only admins can change shop suspension status';
  END IF;
  RETURN NEW;
END;
$$;
