ALTER TABLE public.return_requests
  ADD COLUMN IF NOT EXISTS stripe_refund_id TEXT,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;

COMMENT ON COLUMN public.return_requests.stripe_refund_id IS
  'Stripe refund object ID — proof the refund was actually processed, not just approved in the database';
