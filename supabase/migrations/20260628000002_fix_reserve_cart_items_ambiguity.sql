-- Fix "column reference item_id is ambiguous" in reserve_cart_items.
-- The local variable item_id clashed with the cart_reservations.item_id
-- column inside the ON CONFLICT clause. Renamed to v_item_id throughout.

CREATE OR REPLACE FUNCTION public.reserve_cart_items(
  p_user_id UUID,
  p_items   JSONB       -- [{item_id: uuid, quantity: int}, ...]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item         JSONB;
  v_item_id    UUID;
  qty          INTEGER;
  available    INTEGER;
  item_title   TEXT;
  errors       JSONB  := '[]'::JSONB;
  expires_at   TIMESTAMPTZ := now() + INTERVAL '15 minutes';
BEGIN
  -- Validate each requested item
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (item->>'item_id')::UUID;
    qty       := (item->>'quantity')::INTEGER;

    SELECT i.quantity, i.title
    INTO available, item_title
    FROM public.items i
    WHERE i.id = v_item_id
      AND i.status IN ('active', 'sold_out')
    FOR UPDATE;

    IF NOT FOUND OR available < qty THEN
      errors := errors || jsonb_build_object(
        'item_id',   v_item_id,
        'title',     COALESCE(item_title, 'Unknown item'),
        'available', COALESCE(available, 0)
      );
    END IF;
  END LOOP;

  IF jsonb_array_length(errors) > 0 THEN
    RETURN jsonb_build_object('success', false, 'errors', errors, 'expires_at', NULL);
  END IF;

  -- All items are available — upsert reservations
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (item->>'item_id')::UUID;
    qty       := (item->>'quantity')::INTEGER;

    INSERT INTO public.cart_reservations (user_id, item_id, quantity, expires_at)
    VALUES (p_user_id, v_item_id, qty, expires_at)
    ON CONFLICT (user_id, item_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, expires_at = EXCLUDED.expires_at;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'errors', '[]'::JSONB, 'expires_at', expires_at);
END;
$$;
