-- =====================================================================
-- DOCUMENT financial table: sales
--
-- The sales table was created and has all policies exclusively via the
-- Supabase dashboard. It stores per-item sale records linking customers
-- to artists and items. Both artists and customers need read access to
-- their own rows; admins need full access.
--
-- Note: the transactions table (20250413121200_artist_payments.sql) is
-- already documented and its missing admin policy + schema drift are
-- captured in 20260617000005_consolidate_duplicate_policies.sql.
-- =====================================================================


-- ── sales ─────────────────────────────────────────────────────────────
-- Higher-level sale summary records (distinct from the raw Stripe-
-- facing transactions table). Both the artist and customer sides are
-- exposed here for their respective dashboard views.
CREATE TABLE IF NOT EXISTS public.sales (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id      UUID        REFERENCES public.items(id) ON DELETE SET NULL,
  artist_id    UUID        REFERENCES public.profiles(id) ON DELETE CASCADE,
  customer_id  UUID        REFERENCES public.profiles(id) ON DELETE CASCADE,
  quantity     INTEGER     NOT NULL,
  total_amount NUMERIC     NOT NULL,
  sale_date    TIMESTAMPTZ NOT NULL DEFAULT now(),
  status       TEXT        DEFAULT 'completed'
);

CREATE INDEX IF NOT EXISTS sales_artist_id_idx   ON public.sales (artist_id);
CREATE INDEX IF NOT EXISTS sales_customer_id_idx ON public.sales (customer_id);
CREATE INDEX IF NOT EXISTS sales_item_id_idx     ON public.sales (item_id);

ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sales'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.sales', pol);
  END LOOP;
END $$;

CREATE POLICY "admins have full access to sales"
  ON public.sales FOR ALL
  USING (public.is_admin());

-- Artists see only their own sale rows (for earnings/analytics views).
CREATE POLICY "artists can view own sales"
  ON public.sales FOR SELECT TO authenticated
  USING (auth.uid() = artist_id);

-- Customers see only their own purchase records.
CREATE POLICY "customers can view own purchases"
  ON public.sales FOR SELECT TO authenticated
  USING (auth.uid() = customer_id);
