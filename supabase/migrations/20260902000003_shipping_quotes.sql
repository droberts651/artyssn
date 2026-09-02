-- Persist every shipping quote calculate-shipping hands back to the browser
-- so process-payment can verify a customer's selected tier instead of trusting
-- client-supplied cents. Closes a bug where shippingCents / selectedTiers[].cents
-- were taken directly from the request body (bounded only by a Zod range check),
-- letting a direct API call submit e.g. cents: 1 for a real, EasyPost-quoted
-- shipment — the artist would then absorb the real label cost at
-- buy-shipping-label time. See process-payment/index.ts for the lookup.

CREATE TABLE IF NOT EXISTS public.shipping_quotes (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  artist_id     UUID        NOT NULL,
  tier          TEXT        NOT NULL CHECK (tier IN ('standard', 'faster', 'express')),
  carrier       TEXT        NOT NULL,
  service       TEXT        NOT NULL,
  -- Empty string (not NULL) for the flat-rate fallback tier — no real EasyPost
  -- shipment/rate exists yet. Matches the shape calculate-shipping already
  -- returns to the client for that case.
  rate_id       TEXT        NOT NULL DEFAULT '',
  shipment_id   TEXT        NOT NULL DEFAULT '',
  cents         INTEGER     NOT NULL CHECK (cents >= 0),
  delivery_days INTEGER,
  expires_at    TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '15 minutes'),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- process-payment looks up by (user_id, artist_id, rate_id, shipment_id, tier)
-- filtered to unexpired rows.
CREATE INDEX IF NOT EXISTS shipping_quotes_lookup_idx
  ON public.shipping_quotes (user_id, artist_id, expires_at);

ALTER TABLE public.shipping_quotes ENABLE ROW LEVEL SECURITY;
-- No policies: written by calculate-shipping and read by process-payment, both
-- via the service-role client (which bypasses RLS). The browser never queries
-- this table directly, so there is no legitimate anon/authenticated access to
-- grant — same pattern as mfa_reset_requests (20260902000000).
