-- An artist-marked sale is a portfolio listing, not an Artyssn order.
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS sold_off_platform_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.set_off_platform_sold_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'sold' THEN
    NEW.quantity := 0;
    IF TG_OP = 'INSERT' THEN
      NEW.sold_off_platform_at := now();
    ELSIF OLD.status IS DISTINCT FROM 'sold' AND OLD.status IS DISTINCT FROM 'inactive' THEN
      NEW.sold_off_platform_at := now();
    ELSE
      NEW.sold_off_platform_at := COALESCE(OLD.sold_off_platform_at, now());
    END IF;
  ELSIF NEW.status = 'active' THEN
    NEW.sold_off_platform_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER items_set_off_platform_sold_state
BEFORE INSERT OR UPDATE ON public.items
FOR EACH ROW EXECUTE FUNCTION public.set_off_platform_sold_state();

-- A reservation may have been created before the artist marked an item sold.
-- Recheck status atomically when stock is committed.
CREATE OR REPLACE FUNCTION public.decrement_item_stock(p_item_id uuid, p_quantity int)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  rows_updated int;
BEGIN
  UPDATE public.items
  SET quantity = quantity - p_quantity,
      status = CASE WHEN (quantity - p_quantity) <= 0 THEN 'sold_out' ELSE status END,
      updated_at = now()
  WHERE id = p_item_id
    AND status = 'active'
    AND quantity >= p_quantity;

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated > 0;
END;
$$;
