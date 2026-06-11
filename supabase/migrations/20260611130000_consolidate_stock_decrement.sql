-- decrement_item_stock is the single canonical stock function.
-- It atomically decrements items.quantity and sets status = 'sold_out'
-- when stock reaches zero. Returns true on success, false if stock is
-- insufficient (process-payment uses the return value to abort the order).
--
-- decrement_item_quantity was a duplicate that operated on the same column
-- and was called a second time from stripe-webhook, causing every successful
-- order to double-decrement stock. It is dropped below.

CREATE OR REPLACE FUNCTION public.decrement_item_stock(
  p_item_id uuid,
  p_quantity int
)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  rows_updated int;
BEGIN
  UPDATE public.items
  SET
    quantity   = quantity - p_quantity,
    status     = CASE WHEN (quantity - p_quantity) <= 0 THEN 'sold_out' ELSE status END,
    updated_at = now()
  WHERE id = p_item_id
    AND quantity >= p_quantity;

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated > 0;
END;
$$;

-- Drop both possible signatures — the function may have been defined with
-- uuid or integer depending on when it was created
DROP FUNCTION IF EXISTS public.decrement_item_quantity(uuid, int);
DROP FUNCTION IF EXISTS public.decrement_item_quantity(integer, integer);
