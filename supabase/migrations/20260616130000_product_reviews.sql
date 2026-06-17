-- Product reviews: one per verified buyer per item
CREATE TABLE IF NOT EXISTS product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewer_name text,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (item_id, user_id)
);

CREATE INDEX IF NOT EXISTS product_reviews_item_id_idx ON product_reviews(item_id);
CREATE INDEX IF NOT EXISTS product_reviews_user_id_idx ON product_reviews(user_id);

ALTER TABLE product_reviews ENABLE ROW LEVEL SECURITY;

-- Public read: product pages are visible to everyone including non-logged-in visitors
DROP POLICY IF EXISTS "product_reviews_select" ON product_reviews;
CREATE POLICY "product_reviews_select" ON product_reviews
  FOR SELECT USING (true);

-- Authenticated users can leave a review; verified-purchase check is enforced in the frontend
DROP POLICY IF EXISTS "product_reviews_insert" ON product_reviews;
CREATE POLICY "product_reviews_insert" ON product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Only admins can delete reviews (moderation via admin dashboard)
DROP POLICY IF EXISTS "product_reviews_delete" ON product_reviews;
CREATE POLICY "product_reviews_delete" ON product_reviews
  FOR DELETE TO authenticated
  USING (is_admin());
