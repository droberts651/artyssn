-- 20260611120000_role_security.sql rewrote handle_new_user() to add role
-- clamping but dropped the `username` assignment that the original trigger
-- had (see 20260617000000_revoke_profiles_username.sql's own comment: "This
-- was set by the original handle_new_user trigger ... before
-- 20260611120000_role_security.sql replaced it"). Every account created
-- since then has gotten username = NULL, silently breaking anything that
-- resolves a user by email via profiles.username (admin messaging, the
-- admin MFA-reset lookup tools, etc).

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role text;
  assigned_role   user_role;
BEGIN
  requested_role := NEW.raw_user_meta_data->>'role';

  IF requested_role = 'artist' THEN
    assigned_role := 'artist';
  ELSE
    assigned_role := 'customer';
  END IF;

  INSERT INTO public.profiles (id, full_name, username, role, created_at, updated_at)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name'   -- Google OAuth uses 'name'
    ),
    NEW.email,
    assigned_role,
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Backfill rows created during the regression window (username IS NULL).
UPDATE public.profiles p
SET username = u.email
FROM auth.users u
WHERE p.id = u.id AND p.username IS NULL;
