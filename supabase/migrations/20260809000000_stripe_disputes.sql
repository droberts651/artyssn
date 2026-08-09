-- Tracks Stripe chargebacks/disputes for admin visibility. Written exclusively
-- by the stripe-webhook edge function (service role) on charge.dispute.created
-- and charge.dispute.closed — this is a read-only audit trail for admins, not
-- something artists or customers ever see directly, and nothing here holds or
-- modifies a payout automatically. Any payout action related to a dispute is a
-- manual admin decision made elsewhere.
CREATE TABLE public.stripe_disputes (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id        TEXT NOT NULL UNIQUE,  -- Stripe's dispute ID (dp_...) — idempotency key
  payment_intent_id TEXT NOT NULL,
  order_id          UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  amount_cents      INTEGER NOT NULL,
  reason            TEXT NOT NULL,         -- Stripe's dispute.reason (fraudulent, product_not_received, etc.)
  status            TEXT NOT NULL DEFAULT 'needs_response',  -- mirrors Stripe's dispute.status
  evidence_due_by   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at       TIMESTAMPTZ,
  outcome           TEXT                   -- 'won' / 'lost', set on charge.dispute.closed
);

ALTER TABLE public.stripe_disputes ENABLE ROW LEVEL SECURITY;

-- Admin-only SELECT — no INSERT/UPDATE/DELETE policy for any client role, so
-- writes only ever happen via the service-role key used by the edge function.
CREATE POLICY "admins can view stripe disputes"
  ON public.stripe_disputes
  FOR SELECT
  USING (is_admin());

CREATE INDEX stripe_disputes_order_id_idx ON public.stripe_disputes (order_id);
CREATE INDEX stripe_disputes_status_idx   ON public.stripe_disputes (status);
CREATE INDEX stripe_disputes_created_idx  ON public.stripe_disputes (created_at DESC);
