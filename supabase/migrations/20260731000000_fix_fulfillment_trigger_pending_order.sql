-- Fix: sync_order_status_from_fulfillments (20260724000003) could flip a
-- still-pending (unpaid) order straight to 'paid' the instant its first
-- order_fulfillments row was inserted — which process-payment does
-- immediately after creating the order, before the customer has confirmed
-- payment with Stripe at all. This happened because fulfillment-status
-- 'pending' (not yet shipped) shares the same string as payment-status
-- 'pending' (not yet paid), and the trigger's guard only excluded
-- cancelled/payment_failed/canceled — not pending.
--
-- The Stripe webhook (payment_intent.succeeded) must remain the only path
-- that grants 'paid'. This trigger should only ever progress an order that
-- is already paid or beyond (paid -> shipped -> delivered -> completed),
-- never perform the pending -> paid transition itself.

CREATE OR REPLACE FUNCTION public.sync_order_status_from_fulfillments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_statuses     TEXT[];
  v_new_status   TEXT;
  v_delivered_at TIMESTAMPTZ;
BEGIN
  SELECT ARRAY_AGG(status)
  INTO v_statuses
  FROM public.order_fulfillments
  WHERE order_id = NEW.order_id
    AND status <> 'cancelled';

  IF v_statuses IS NULL THEN
    RETURN NEW;
  END IF;

  IF 'pending' = ANY(v_statuses)
     OR 'paid' = ANY(v_statuses)
     OR 'processing' = ANY(v_statuses) THEN
    v_new_status := 'paid';
  ELSIF 'shipped' = ANY(v_statuses) THEN
    v_new_status := 'shipped';
  ELSIF 'delivered' = ANY(v_statuses) THEN
    v_new_status := 'delivered';
  ELSIF 'completed' = ANY(v_statuses)
    AND NOT ('return_requested' = ANY(v_statuses))
    AND NOT ('return_received' = ANY(v_statuses)) THEN
    v_new_status := 'completed';
  ELSE
    RETURN NEW;
  END IF;

  IF v_new_status IN ('delivered', 'completed') THEN
    SELECT MAX(delivered_at)
    INTO v_delivered_at
    FROM public.order_fulfillments
    WHERE order_id = NEW.order_id
      AND status IN ('delivered', 'completed');
  END IF;

  -- Never un-cancel/un-fail an order, and never grant 'paid' — only the
  -- Stripe webhook may take an order out of 'pending'.
  UPDATE public.orders
  SET
    status       = v_new_status,
    delivered_at = CASE
      WHEN v_new_status IN ('delivered', 'completed')
        THEN COALESCE(v_delivered_at, delivered_at)
      ELSE delivered_at
    END
  WHERE id = NEW.order_id
    AND status NOT IN ('cancelled', 'payment_failed', 'canceled', 'pending');

  RETURN NEW;
END;
$$;
