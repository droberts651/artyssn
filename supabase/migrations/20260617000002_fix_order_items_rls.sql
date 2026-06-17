-- =====================================================================
-- FIX ORDER_ITEMS RLS AND user_has_artist_items_in_order
--
-- Problems found via live-DB audit (2026-06-17):
--
-- 1. order_items has a dashboard-created "public_read_order_items" policy
--    with USING (true) for {anon, authenticated} — exposes every order
--    item (product, price, quantity, title, image) to unauthenticated
--    callers. Dropped below.
--
-- 2. user_has_artist_items_in_order() joins artist_accounts.id to
--    order_items.artist_id, but the artist_accounts FK was dropped via
--    the dashboard and artist_id now stores auth.users.id directly.
--    The join never matched, so the function always returned false —
--    artists could not see or update any orders through PostgREST.
--    Fixed below by removing the unnecessary join.
--
-- 3. order_items schema was changed via dashboard (not migrations):
--    - product_id: INTEGER → UUID (FK to items.id added)
--    - artist_id: FK to artist_accounts.id DROPPED (now stores user_id)
--    - item_title TEXT and item_image_url TEXT columns added
--    Captured here as ADD COLUMN IF NOT EXISTS / idempotent ALTER so
--    this file documents the drift and is safe to re-run.
--
-- 4. Consolidates all legitimate dashboard-created order_items policies
--    into version control.
-- =====================================================================


-- ── 1. Drop the open read policy ──────────────────────────────────────
DROP POLICY IF EXISTS "public_read_order_items" ON public.order_items;


-- ── 2. Fix user_has_artist_items_in_order ─────────────────────────────
-- order_items.artist_id now stores auth.users.id directly (the
-- artist_accounts FK was removed via dashboard). Drop the obsolete join.
CREATE OR REPLACE FUNCTION public.user_has_artist_items_in_order(p_order_id UUID)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
      AND oi.artist_id = auth.uid()
  );
$$;


-- ── 3. Capture schema drift from dashboard edits ───────────────────────
-- product_id was changed from INTEGER to UUID with a new FK.
-- These ALTER statements are no-ops if already applied.
DO $$
BEGIN
  -- Change product_id to UUID if it is still INTEGER
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'order_items'
      AND column_name  = 'product_id'
      AND data_type    = 'integer'
  ) THEN
    ALTER TABLE public.order_items ALTER COLUMN product_id TYPE UUID USING product_id::text::uuid;
  END IF;
END $$;

-- FK from product_id to items.id (safe no-op if already exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'order_items_product_id_fkey'
      AND table_name      = 'order_items'
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_product_id_fkey
      FOREIGN KEY (product_id) REFERENCES public.items(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Drop the stale FK from artist_id to artist_accounts (safe no-op if gone)
ALTER TABLE public.order_items
  DROP CONSTRAINT IF EXISTS order_items_artist_id_fkey;

-- Add denormalised display columns (no-ops if already present)
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS item_title     TEXT,
  ADD COLUMN IF NOT EXISTS item_image_url TEXT;


-- ── 4. Rebuild order_items RLS policies in version control ─────────────
-- Drop all existing policies first so this file is re-runnable.
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'order_items'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.order_items', pol);
  END LOOP;
END $$;

-- Admins can do everything.
CREATE POLICY "admins have full access to order items"
  ON public.order_items FOR ALL
  USING (public.is_admin());

-- Customers can read items belonging to their own orders.
CREATE POLICY "customers can view own order items"
  ON public.order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders
      WHERE orders.id       = order_items.order_id
        AND orders.user_id  = auth.uid()
    )
  );

-- Artists can read items where they are the seller.
-- artist_id stores auth.users.id directly (no artist_accounts join needed).
CREATE POLICY "artists can view their own order items"
  ON public.order_items FOR SELECT
  USING (auth.uid() = artist_id);
