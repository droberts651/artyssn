-- Atomically bumps an item's view_count. SECURITY DEFINER because product
-- pages are viewed by anonymous visitors, who have no UPDATE grant on items
-- (RLS restricts that to the owning artist) — this narrow, side-effect-free
-- counter bump is the one thing worth bypassing that for.
CREATE OR REPLACE FUNCTION public.increment_item_view_count(p_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.items SET view_count = view_count + 1 WHERE id = p_item_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_item_view_count(uuid) TO anon, authenticated;
