-- Stage 5: link return_requests to the specific artist whose item is being returned.
-- Without this, process-refund has no way to identify which order_fulfillments row
-- to cancel when issuing a refund on a multi-artist order.
ALTER TABLE public.return_requests
  ADD COLUMN IF NOT EXISTS artist_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
