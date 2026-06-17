-- increment_item_stock is the rollback counterpart to decrement_item_stock.
-- Called by process-payment when a mid-loop stock decrement fails, to restore
-- quantities on items that were already decremented in the same request.
-- Resets status from 'sold_out' back to 'active' if the added stock lifts it
-- above zero, but leaves other statuses (e.g. 'inactive') untouched.

CREATE OR REPLACE FUNCTION public.increment_item_stock(
  p_item_id uuid,
  p_quantity int
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.items
  SET
    quantity   = quantity + p_quantity,
    status     = CASE WHEN status = 'sold_out' THEN 'active' ELSE status END,
    updated_at = now()
  WHERE id = p_item_id;
END;
$$;
