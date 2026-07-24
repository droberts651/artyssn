-- Stage 6: keep orders.status in sync with per-artist order_fulfillments rows.
-- Before Stage 6, stages 3-4 removed the app-level writes to orders from
-- buy-shipping-label and easypost-webhook, meaning orders.status would stay
-- "paid" indefinitely. This trigger re-derives the aggregate order status
-- using the same minimum-progress rule the customer UI uses (computeDisplayStatus)
-- and also updates orders.delivered_at so send-review-requests can find eligible orders.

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
  -- Gather all non-cancelled fulfillment statuses for this order
  SELECT ARRAY_AGG(status)
  INTO v_statuses
  FROM public.order_fulfillments
  WHERE order_id = NEW.order_id
    AND status <> 'cancelled';

  -- No active fulfillments — nothing to infer
  IF v_statuses IS NULL THEN
    RETURN NEW;
  END IF;

  -- Minimum-progress rule (mirrors UI computeDisplayStatus):
  --   ANY still preparing                   → 'paid'
  --   none preparing, ANY shipped           → 'shipped'
  --   none preparing/shipped, ANY delivered → 'delivered'
  --   all at 'completed' (no returns)       → 'completed'
  --   anything else (return_requested, etc) → leave order alone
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

  -- Capture the latest delivery timestamp when the order reaches delivered/completed
  IF v_new_status IN ('delivered', 'completed') THEN
    SELECT MAX(delivered_at)
    INTO v_delivered_at
    FROM public.order_fulfillments
    WHERE order_id = NEW.order_id
      AND status IN ('delivered', 'completed');
  END IF;

  -- Write the aggregate back; never un-cancel or un-fail an order
  UPDATE public.orders
  SET
    status       = v_new_status,
    delivered_at = CASE
      WHEN v_new_status IN ('delivered', 'completed')
        THEN COALESCE(v_delivered_at, delivered_at)
      ELSE delivered_at
    END
  WHERE id = NEW.order_id
    AND status NOT IN ('cancelled', 'payment_failed', 'canceled');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_order_status_on_fulfillment_change ON public.order_fulfillments;

CREATE TRIGGER sync_order_status_on_fulfillment_change
AFTER INSERT OR UPDATE OF status, delivered_at
ON public.order_fulfillments
FOR EACH ROW
EXECUTE FUNCTION public.sync_order_status_from_fulfillments();
