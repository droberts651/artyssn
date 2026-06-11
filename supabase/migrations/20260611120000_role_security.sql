-- =====================================================================
-- ROLE SECURITY
-- 1. Server-side profile creation on signup (clamped role)
-- 2. Trigger blocking role column changes from user-level calls
-- 3. RLS policies on profiles
-- =====================================================================


-- 1. Creates the profile row when a new auth.users record is inserted.
--    Reads `role` from signup metadata but clamps it: only 'artist' is
--    an accepted opt-in value. 'admin' and anything else become 'customer'.
--    SECURITY DEFINER so the function runs as its owner and bypasses RLS
--    on the profiles table during the insert.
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

  INSERT INTO public.profiles (id, full_name, role, created_at, updated_at)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name'   -- Google OAuth uses 'name'
    ),
    assigned_role,
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- 2. Blocks any attempt to change the role column from an authenticated
--    (user-level) request. auth.role() returns 'authenticated' for anon/user
--    JWT calls and 'service_role' for server-side calls — service-role calls
--    bypass this check so Edge Functions and admin scripts can still promote
--    users when needed.
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND auth.role() = 'authenticated' THEN
    RAISE EXCEPTION 'Changing the role column is not permitted';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_role_immutable ON public.profiles;
CREATE TRIGGER enforce_role_immutable
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_escalation();


-- 3. RLS policies on profiles.
--    Drop any pre-existing policies first to avoid name conflicts.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile"       ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile"            ON public.profiles;
DROP POLICY IF EXISTS "profiles are publicly readable"          ON public.profiles;
DROP POLICY IF EXISTS "users can update own profile"            ON public.profiles;

-- Anyone can read profiles (artist pages, order details, etc. all need this)
CREATE POLICY "profiles are publicly readable"
  ON public.profiles FOR SELECT
  USING (true);

-- Users can update their own profile row; role changes are blocked by the
-- trigger above regardless of what columns this policy allows
CREATE POLICY "users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
