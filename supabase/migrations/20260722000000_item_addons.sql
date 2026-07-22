-- Suggested add-ons: small mini-products (own price/quantity/dimensions) that an
-- artist links to one or more of their main listings. An add-on is just an items
-- row flagged is_addon = true, so it rides through cart/checkout/orders/shipping/
-- payouts unchanged. item_addons is the many-to-many link between a listing and
-- the add-on items suggested alongside it.

ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS is_addon BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS items_is_addon_idx ON public.items (is_addon);

CREATE TABLE IF NOT EXISTS public.item_addons (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id       UUID        NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  addon_item_id UUID        NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (item_id, addon_item_id),
  CHECK (item_id <> addon_item_id)
);

CREATE INDEX IF NOT EXISTS item_addons_item_id_idx       ON public.item_addons (item_id);
CREATE INDEX IF NOT EXISTS item_addons_addon_item_id_idx ON public.item_addons (addon_item_id);

ALTER TABLE public.item_addons ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'item_addons'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.item_addons', pol);
  END LOOP;
END $$;

-- Add-on links are public (product pages/cart need to read suggestions unauthenticated).
CREATE POLICY "item addons are publicly viewable"
  ON public.item_addons FOR SELECT
  USING (true);

CREATE POLICY "admins have full access to item addons"
  ON public.item_addons FOR ALL
  USING (public.is_admin());

-- Artists may only link add-ons on items they own, and may only link items that
-- are (a) their own and (b) actually flagged as add-ons.
CREATE POLICY "artists can insert addon links for own items"
  ON public.item_addons FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_addons.item_id
        AND items.artist_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_addons.addon_item_id
        AND items.artist_id = auth.uid()
        AND items.is_addon = true
    )
  );

CREATE POLICY "artists can update addon links for own items"
  ON public.item_addons FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_addons.item_id
        AND items.artist_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_addons.item_id
        AND items.artist_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_addons.addon_item_id
        AND items.artist_id = auth.uid()
        AND items.is_addon = true
    )
  );

CREATE POLICY "artists can delete addon links for own items"
  ON public.item_addons FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = item_addons.item_id
        AND items.artist_id = auth.uid()
    )
  );
