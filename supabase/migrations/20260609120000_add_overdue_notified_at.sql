-- Track when an overdue shipment reminder was sent so the cron job
-- never double-notifies the same order
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS overdue_notified_at TIMESTAMPTZ;

-- Partial index keeps the daily cron query fast — only scans unresolved rows
CREATE INDEX IF NOT EXISTS orders_overdue_check_idx
  ON public.orders (created_at)
  WHERE status = 'paid'
    AND tracking_number IS NULL
    AND overdue_notified_at IS NULL;
