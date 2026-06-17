-- The previous migration (20260617000000) attempted REVOKE SELECT (username)
-- but PostgreSQL's column-level revoke does not override a pre-existing
-- table-level SELECT grant. Supabase grants SELECT on all tables to anon
-- and authenticated at the table level, so username remained readable.
--
-- Fix: revoke the table-level SELECT, then re-grant only the safe columns.
-- This is the canonical way to achieve column-level restrictions when a
-- broader table-level grant already exists.
--
-- Columns excluded from anon / authenticated:
--   username      — stores the user's auth email address (set by original trigger)
--   terms_agreed_at — internal record, not part of any public display
--
-- authenticated users additionally cannot SELECT username but CAN select
-- terms_agreed_at (needed by ArtistDashboard and ArtistAgreementPage for
-- the artist's own profile).

-- Step 1: remove the table-level SELECT that was overriding the column revoke
REVOKE SELECT ON public.profiles FROM anon, authenticated;

-- Step 2: re-grant specific columns to anon (unauthenticated public requests)
GRANT SELECT (
  id,
  full_name,
  avatar_url,
  role,
  bio,
  location,
  accepts_custom_orders,
  created_at,
  updated_at
) ON public.profiles TO anon;

-- Step 3: re-grant specific columns to authenticated (logged-in users)
-- Includes terms_agreed_at (needed by the artist's own dashboard/agreement page)
-- but still excludes username / email.
GRANT SELECT (
  id,
  full_name,
  avatar_url,
  role,
  bio,
  location,
  accepts_custom_orders,
  terms_agreed_at,
  created_at,
  updated_at
) ON public.profiles TO authenticated;

-- INSERT, UPDATE, DELETE privileges on profiles are separate grants and
-- are NOT touched here. The RLS policies (update own row, etc.) continue
-- to apply on top of these table-level operation privileges.
