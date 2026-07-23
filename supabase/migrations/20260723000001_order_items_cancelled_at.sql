ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
