-- Stores the EasyPost shipment_id returned by get-shipping-rates so that
-- buy-shipping-label can verify the client passes the shipment_id that was
-- actually created for this (order, artist) pair — preventing a malicious or
-- buggy client from passing a rate_id from a cheaper/different shipment.
-- Null for historical rows; the check in buy-shipping-label skips null values
-- so existing in-progress orders are not broken by this migration.
ALTER TABLE public.order_fulfillments
  ADD COLUMN IF NOT EXISTS easypost_shipment_id TEXT;
