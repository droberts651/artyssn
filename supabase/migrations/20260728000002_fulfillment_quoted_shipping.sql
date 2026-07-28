-- Capture the shipping option the customer selected at checkout so Stage C
-- (buy-shipping-label) can lock the artist's label purchase to exactly what
-- was quoted, and so we have an audit trail of quoted vs. actual cost
-- (label_cost_cents, populated later at label-purchase time, may differ when
-- the checkout-time EasyPost rate has expired and a fallback match is used).
--
-- quoted_shipment_id differs from easypost_shipment_id: the latter is set
-- when the artist fetches fresh rates before purchasing; this one is the
-- checkout-time shipment used to generate the tier options shown to the customer.

ALTER TABLE public.order_fulfillments
  ADD COLUMN IF NOT EXISTS quoted_shipment_id  TEXT,
  ADD COLUMN IF NOT EXISTS quoted_rate_id      TEXT,
  ADD COLUMN IF NOT EXISTS quoted_carrier      TEXT,
  ADD COLUMN IF NOT EXISTS quoted_service      TEXT,
  ADD COLUMN IF NOT EXISTS quoted_cents        INTEGER,
  ADD COLUMN IF NOT EXISTS quoted_tier         TEXT;  -- 'standard' | 'faster' | 'express'
