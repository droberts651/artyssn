-- =====================================================================
-- FIX return_requests RLS
--
-- Root cause (same shape as the user_has_artist_items_in_order bug
-- fixed in 20260617000002_fix_order_items_rls.sql):
--
--   The baseline migration's "return requests are visible to parties"
--   policy contains:
--
--     order_id IN (
--       SELECT oi.order_id
--       FROM public.order_items oi
--       JOIN public.artist_accounts aa ON aa.id = oi.artist_id
--       WHERE aa.user_id = auth.uid()
--     )
--
--   order_items.artist_id stores auth.users.id directly (the artist's
--   auth UUID). But artist_accounts.id is the table's own PK — a
--   separate, unrelated UUID. The join condition aa.id = oi.artist_id
--   compares two UUIDs that were never the same, so the subquery always
--   returned no rows, meaning artists could never see return requests
--   for their own orders.
--
--   Fix: use oi.artist_id = auth.uid() directly (no artist_accounts
--   join needed), identical to how user_has_artist_items_in_order()
--   was corrected.
--
-- Also adds:
--   - INSERT policy (was missing from baseline; dashboard created
--     "return_insert_own" to fill the gap)
--   - Artist UPDATE policy (dashboard "return_update_artist"; lets
--     artists record item condition on returned goods)
-- =====================================================================


-- Drop all existing return_requests policies so this file is re-runnable.
DO $$ DECLARE pol TEXT;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'return_requests'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.return_requests', pol);
  END LOOP;
END $$;


-- INSERT: the customer who placed the order submits the return request.
CREATE POLICY "customers can submit return requests"
  ON public.return_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);


-- SELECT: customer sees their own, admin sees all, artist sees returns
-- for orders containing their items (uses artist_id directly, no join
-- to artist_accounts needed).
CREATE POLICY "return requests are visible to parties"
  ON public.return_requests FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.order_items oi
      WHERE oi.order_id = return_requests.order_id
        AND oi.artist_id = auth.uid()
    )
  );


-- UPDATE (admin): admins approve/deny damage claims and manage status.
CREATE POLICY "admins can update return requests"
  ON public.return_requests FOR UPDATE
  USING (public.is_admin());


-- UPDATE (artist): artists can record the returned item's condition
-- (artist_condition, artist_condition_photo_url) once the return
-- arrives.
CREATE POLICY "artists can update return requests for their items"
  ON public.return_requests FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items oi
      WHERE oi.order_id = return_requests.order_id
        AND oi.artist_id = auth.uid()
    )
  );
