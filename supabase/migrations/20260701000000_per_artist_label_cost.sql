-- Label cost must be tracked per artist, not per order, since each artist
-- ships independently and buys their own separate label. The existing
-- orders.label_cost_cents column assumes a single shared shipment, which
-- does not reflect Artyssn's actual fulfillment model.

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS label_cost_cents INTEGER DEFAULT 0;

COMMENT ON COLUMN public.order_items.label_cost_cents IS
  'Each artist''s own label cost for their portion of the order, recorded
   per order_item row at ship time. Replaces the old orders.label_cost_cents
   which incorrectly assumed one shared label across all artists in an order.';

-- orders.label_cost_cents is kept for now (do not drop) for backward
-- compatibility with any in-flight orders, but is no longer written to
-- by buy-shipping-label going forward. It can be removed in a future
-- migration once all in-flight orders have cleared.
