-- Fix orders RLS: replace subquery-based artist check with a
-- SECURITY DEFINER helper function to avoid infinite policy recursion.
--
-- The original baseline policy queried order_items inline, which triggers
-- order_items' own RLS policies, creating a cycle. A SECURITY DEFINER
-- function breaks the cycle by bypassing RLS internally.

CREATE OR REPLACE FUNCTION public.user_has_artist_items_in_order(p_order_id UUID)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.order_items oi
    JOIN public.artist_accounts aa ON aa.id = oi.artist_id
    WHERE oi.order_id = p_order_id
      AND aa.user_id = auth.uid()
  );
$$;

-- Drop the recursion-causing policies and replace them
DROP POLICY IF EXISTS "orders are visible to owner, artist, and admin" ON public.orders;
DROP POLICY IF EXISTS "orders can be updated by artist or admin"       ON public.orders;
DROP POLICY IF EXISTS "orders can be deleted by admin"                 ON public.orders;

CREATE POLICY "orders are visible to owner, artist, and admin"
  ON public.orders FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR public.user_has_artist_items_in_order(id)
  );

CREATE POLICY "orders can be updated by artist or admin"
  ON public.orders FOR UPDATE
  USING (
    public.is_admin()
    OR public.user_has_artist_items_in_order(id)
  );

CREATE POLICY "orders can be deleted by admin"
  ON public.orders FOR DELETE
  USING (public.is_admin());
