-- Artists could rewrite any column on an orders row, not just their own
-- fulfillment status. "orders can be updated by artist or admin"
-- (20250101000001_fix_orders_rls.sql) let any artist with even one item in
-- a multi-artist order UPDATE with no WITH CHECK and no column restriction —
-- total_amount, status, payout_status, shipping_address,
-- stripe_payment_intent_id, even user_id. Confirmed live before this fix: a
-- real artist session PATCHed a test order's total_amount from $50.00 to
-- $9,999.99 and its status to "completed" directly via PostgREST.
--
-- Fulfillment moved to order_fulfillments a while ago (the artist UPDATE
-- policy there was deliberately dropped in 20260726000001), and the
-- frontend's only direct orders UPDATE is useAdminData.ts's
-- updateOrderStatus() — admin-only UI, sets only `status`. This policy is a
-- leftover from before that move.
--
-- process-refund caps refunds at orders.total_amount, so an inflated total
-- widens what an admin could be tricked into refunding — this wasn't just a
-- data-integrity gap.

DROP POLICY IF EXISTS "orders can be updated by artist or admin" ON public.orders;

CREATE POLICY "orders can be updated by admin"
  ON public.orders FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Column-scope authenticated's write to what the one legitimate direct
-- client path (updateOrderStatus) actually touches — defense in depth
-- beyond the RLS fix above, in case any other update payload ever grows
-- broader than intended.
REVOKE UPDATE ON public.orders FROM authenticated;
GRANT UPDATE (status) ON public.orders TO authenticated;

-- anon never legitimately updates orders at all (no anonymous checkout/
-- order-editing exists) — RLS already blocked it (is_admin()/
-- user_has_artist_items_in_order() both key off auth.uid(), which is null
-- for anon), but the base grant had never been revoked, same pattern as
-- the profiles grants work earlier this project.
REVOKE UPDATE ON public.orders FROM anon;
