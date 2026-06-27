ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS self_attested_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS self_attested_tracking  TEXT;

COMMENT ON COLUMN public.orders.self_attested_at IS
  'Set when an artist manually confirms delivery via self-attestation rather than automatic EasyPost webhook. Flags order for admin spot-check.';
COMMENT ON COLUMN public.orders.self_attested_tracking IS
  'Tracking number submitted by artist during self-attestation. Validated against USPS/UPS/FedEx formats at submission time.';
