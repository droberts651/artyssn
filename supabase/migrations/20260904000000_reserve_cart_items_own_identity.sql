-- reserve_cart_items trusted a caller-supplied p_user_id instead of the
-- caller's own authenticated identity. It's SECURITY DEFINER and (per live
-- grants) executable by anon and authenticated alike, so anyone — logged in
-- or not — could pass an arbitrary p_user_id and create or overwrite that
-- user's cart_reservations: e.g. reset a victim's reserved quantities to 1
-- right before they pay, so process-payment rejects their order with
-- "reservation expired". There was also no independent per-item quantity
-- cap — only the available-stock check bounded it.
--
-- Fix: drop the p_user_id parameter, read auth.uid() internally, raise if
-- null. Cap quantity at 100/line to match process-payment's Zod schema
-- (PaymentRequestSchema: quantity z.number().int().min(1).max(100)).
--
-- CREATE OR REPLACE can't change a function's parameter list — the old
-- (p_user_id uuid, p_items jsonb) overload must be dropped explicitly, or
-- it keeps existing (and keeps being callable) right alongside the new one.
DROP FUNCTION IF EXISTS public.reserve_cart_items(UUID, JSONB);

CREATE OR REPLACE FUNCTION public.reserve_cart_items(
  p_items JSONB       -- [{item_id: uuid, quantity: int}, ...]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id    UUID := auth.uid();
  item         JSONB;
  v_item_id    UUID;
  qty          INTEGER;
  available    INTEGER;
  item_title   TEXT;
  errors       JSONB  := '[]'::JSONB;
  expires_at   TIMESTAMPTZ := now() + INTERVAL '15 minutes';
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Validate each requested item
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (item->>'item_id')::UUID;
    qty       := (item->>'quantity')::INTEGER;

    IF v_item_id IS NULL OR qty IS NULL OR qty < 1 OR qty > 100 THEN
      RAISE EXCEPTION 'Invalid cart item — item_id and quantity (1-100) are required';
    END IF;

    SELECT i.quantity, i.title
    INTO available, item_title
    FROM public.items i
    WHERE i.id = v_item_id
      AND i.status IN ('active', 'sold_out')  -- include sold_out; stock check is below
    FOR UPDATE;                                -- lock row to prevent concurrent races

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
    VALUES (v_user_id, v_item_id, qty, expires_at)
    ON CONFLICT (user_id, item_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, expires_at = EXCLUDED.expires_at;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'errors', '[]'::JSONB, 'expires_at', expires_at);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reserve_cart_items(JSONB) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reserve_cart_items(JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.reserve_cart_items(JSONB) TO authenticated;
