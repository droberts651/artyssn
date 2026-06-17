-- =====================================================================
-- DOCUMENT items TABLE AND RLS
--
-- The items table (the core product catalog) was created entirely via
-- the Supabase dashboard. All 5 RLS policies were also dashboard-only.
-- This migration captures the full schema and canonical policies so
-- that a fresh migration run produces the correct state.
--
-- Note: the baseline migration (20250101000000) references items via
-- FK in cart_reservations and return_requests. On a truly fresh DB,
-- this file must be applied before the baseline. As a workaround,
-- CREATE TABLE IF NOT EXISTS is used so running this after the baseline
-- (when items already exists) is a safe no-op for the table itself.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.items (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id     UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title         TEXT        NOT NULL,
  description   TEXT,
  price         NUMERIC     NOT NULL,
  category      TEXT,
  image_url     TEXT,
  tags          TEXT,
  shipping_cost NUMERIC     DEFAULT 0,
  quantity      INTEGER     NOT NULL DEFAULT 0,
  status        TEXT        DEFAULT 'active',
  view_count    INTEGER     DEFAULT 0,
  is_featured   BOOLEAN     DEFAULT false,
  featured_order INTEGER,
  weight_oz     NUMERIC     DEFAULT 8,
  length_in     NUMERIC     DEFAULT 12,
  width_in      NUMERIC     DEFAULT 9,
  height_in     NUMERIC     DEFAULT 4,
  free_shipping BOOLEAN     DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS items_artist_id_idx  ON public.items (artist_id);
CREATE INDEX IF NOT EXISTS items_status_idx     ON public.items (status);
CREATE INDEX IF NOT EXISTS items_category_idx   ON public.items (category);
CREATE INDEX IF NOT EXISTS items_is_featured_idx ON public.items (is_featured) WHERE is_featured = true;

ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;

-- Drop all existing items policies so this file is re-runnable.
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'items'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.items', pol);
  END LOOP;
END $$;

-- Admins can do anything (set featured, change status, etc.).
CREATE POLICY "admins have full access to items"
  ON public.items FOR ALL
  USING (public.is_admin());

-- The marketplace is public — browse and product detail pages are
-- accessible without authentication.
CREATE POLICY "items are publicly viewable"
  ON public.items FOR SELECT
  USING (true);

-- Artists manage only their own listings.
CREATE POLICY "artists can insert own items"
  ON public.items FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = artist_id);

CREATE POLICY "artists can update own items"
  ON public.items FOR UPDATE TO authenticated
  USING (auth.uid() = artist_id);

CREATE POLICY "artists can delete own items"
  ON public.items FOR DELETE TO authenticated
  USING (auth.uid() = artist_id);
