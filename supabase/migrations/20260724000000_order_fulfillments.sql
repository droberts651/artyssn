-- Per-artist order fulfillment tracking. Multi-artist carts are supported
-- end to end already — process-payment groups items by artist_id and
-- computes each artist's own fee/payout split, calculate-shipping prices
-- each artist's parcel separately, and process-payouts sends one Stripe
-- transfer per artist. But fulfillment state (status, tracking, shipping
-- label, delivery, self-attestation, payout eligibility) still lives on the
-- single shared `orders` row today — so in a multi-artist order, whichever
-- artist ships or self-attests delivery first incorrectly flips these
-- fields for the WHOLE order, including other artists' still-unshipped
-- items, and starts their payout clock prematurely too.
--
-- This migration only creates the table and backfills it. Application code
-- (edge functions, artist order pages) still reads/writes the orders-level
-- columns for now — those columns are NOT dropped here. That happens in a
-- later stage once every consumer has been migrated over.

CREATE TABLE IF NOT EXISTS public.order_fulfillments (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id                UUID        NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  -- Mirrors order_items.artist_id's FK exactly (auth.users, ON DELETE SET NULL) —
  -- see 20260617000003_order_items_artist_id_fk.sql.
  artist_id               UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Same vocabulary orders.status uses today: pending, paid, processing,
  -- shipped, delivered, completed, cancelled, return_requested.
  status                  TEXT        NOT NULL DEFAULT 'pending',
  tracking_number         TEXT,
  label_url               TEXT,
  label_cost_cents        INTEGER,
  carrier                 TEXT,
  shipped_at              TIMESTAMPTZ,
  delivered_at            TIMESTAMPTZ,
  self_attested_at        TIMESTAMPTZ,
  self_attested_tracking  TEXT,
  overdue_notified_at     TIMESTAMPTZ,
  insurance_id            TEXT,
  insurance_amount_cents  INTEGER,
  payout_status           TEXT        NOT NULL DEFAULT 'holding',
  payout_eligible_at      TIMESTAMPTZ,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, artist_id)
);

CREATE INDEX IF NOT EXISTS order_fulfillments_order_id_idx  ON public.order_fulfillments (order_id);
CREATE INDEX IF NOT EXISTS order_fulfillments_artist_id_idx ON public.order_fulfillments (artist_id);

-- Mirrors orders_payout_eligible_idx exactly — same pattern process-payouts
-- will eventually query against once it moves to this table.
CREATE INDEX IF NOT EXISTS order_fulfillments_payout_eligible_idx ON public.order_fulfillments (payout_eligible_at)
  WHERE payout_status = 'holding';

ALTER TABLE public.order_fulfillments ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'order_fulfillments'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.order_fulfillments', pol);
  END LOOP;
END $$;

CREATE POLICY "admins have full access to order fulfillments"
  ON public.order_fulfillments FOR ALL
  USING (public.is_admin());

CREATE POLICY "artists can view own fulfillment rows"
  ON public.order_fulfillments FOR SELECT TO authenticated
  USING (auth.uid() = artist_id);

CREATE POLICY "artists can update own fulfillment rows"
  ON public.order_fulfillments FOR UPDATE TO authenticated
  USING (auth.uid() = artist_id);

-- Customers can read (not write) fulfillment rows for orders they placed.
CREATE POLICY "customers can view fulfillment rows for own orders"
  ON public.order_fulfillments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders
      WHERE orders.id = order_fulfillments.order_id
        AND orders.user_id = auth.uid()
    )
  );

-- No customer/artist INSERT policy — rows are only ever created by this
-- backfill or by service-role edge functions in a later stage, matching how
-- `orders` itself has no INSERT policy today.


-- ── Backfill ─────────────────────────────────────────────────────────────
-- One row per (order, distinct artist_id found in that order's order_items).
--
-- label_cost_cents is deliberately NOT copied from orders.label_cost_cents —
-- that column is already documented as stale in
-- 20260701000000_per_artist_label_cost.sql ("no longer written to by
-- buy-shipping-label going forward"), because the real per-artist label cost
-- is written onto that artist's own order_items rows instead. Backfilling
-- from the stale order-wide column would produce wrong data for the one
-- field that already has a correct per-artist source, so this sums
-- order_items.label_cost_cents per (order_id, artist_id) instead.
--
-- Every other column copies straight from the matching orders row. For a
-- historically multi-artist order this necessarily copies the same values
-- into every artist's row — there's no way to reconstruct which artist's
-- shipment/delivery was actually which after the fact. Accepted limitation
-- of the backfill, not solved here.
INSERT INTO public.order_fulfillments (
  order_id, artist_id, status, tracking_number, label_url, label_cost_cents,
  carrier, shipped_at, delivered_at, self_attested_at, self_attested_tracking,
  overdue_notified_at, insurance_id, insurance_amount_cents, payout_status,
  payout_eligible_at, created_at
)
SELECT
  o.id, ai.artist_id, o.status, o.tracking_number, o.label_url,
  COALESCE(alc.total_label_cost_cents, 0),
  o.carrier, o.shipped_at, o.delivered_at, o.self_attested_at,
  o.self_attested_tracking, o.overdue_notified_at, o.insurance_id,
  o.insurance_amount_cents, o.payout_status, o.payout_eligible_at, o.created_at
FROM public.orders o
JOIN (
  SELECT DISTINCT order_id, artist_id
  FROM public.order_items
  WHERE artist_id IS NOT NULL
) ai ON ai.order_id = o.id
LEFT JOIN LATERAL (
  SELECT SUM(label_cost_cents) AS total_label_cost_cents
  FROM public.order_items
  WHERE order_id = ai.order_id AND artist_id = ai.artist_id
) alc ON true
ON CONFLICT (order_id, artist_id) DO NOTHING;
