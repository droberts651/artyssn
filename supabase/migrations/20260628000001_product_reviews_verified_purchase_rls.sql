-- Tighten product_reviews INSERT policy: require a verified purchase
-- (completed or delivered order containing the item) at the database level.
-- Replaces the previous policy which only required authentication.

DROP POLICY IF EXISTS "product_reviews_insert" ON product_reviews;

CREATE POLICY "product_reviews_insert" ON product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.user_id     = auth.uid()
        AND oi.product_id = product_reviews.item_id
        AND o.status      IN ('completed', 'delivered')
    )
  );
