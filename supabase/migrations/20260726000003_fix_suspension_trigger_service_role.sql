-- The protect_admin_suspension_fields trigger was blocking the admin-deactivate-artist
-- edge function because service-role connections have auth.uid() = NULL, so is_admin()
-- returns false even though service_role is the mechanism for all server-side admin ops.
-- Service role bypasses RLS but not triggers — fix the guard to also allow service_role.
CREATE OR REPLACE FUNCTION public.protect_admin_suspension_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service-role callers (edge functions) and admin users may change these fields.
  IF auth.role() = 'service_role' OR is_admin() THEN
    RETURN NEW;
  END IF;

  IF (
    NEW.admin_suspended         IS DISTINCT FROM OLD.admin_suspended         OR
    NEW.admin_suspended_reason  IS DISTINCT FROM OLD.admin_suspended_reason  OR
    NEW.admin_suspended_at      IS DISTINCT FROM OLD.admin_suspended_at      OR
    NEW.admin_suspended_by      IS DISTINCT FROM OLD.admin_suspended_by      OR
    NEW.account_deactivated_at  IS DISTINCT FROM OLD.account_deactivated_at  OR
    NEW.account_deactivated_by  IS DISTINCT FROM OLD.account_deactivated_by
  ) THEN
    RAISE EXCEPTION 'Only admins can change shop suspension status';
  END IF;

  RETURN NEW;
END;
$$;
