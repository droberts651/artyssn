-- Repurpose product_reviews as shop/artist reviews.
-- item_id becomes nullable (existing reviews preserved, new reviews don't require it).
-- artist_id becomes the primary relationship (references auth.users.id, same as profiles.id).
-- item_name stores the purchased item as plain text context.

ALTER TABLE public.product_reviews
  ADD COLUMN IF NOT EXISTS artist_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS item_name TEXT,
  ALTER COLUMN item_id DROP NOT NULL;

-- Backfill artist_id from items for existing reviews
UPDATE public.product_reviews pr
SET artist_id = i.artist_id
FROM public.items i
WHERE i.id = pr.item_id
  AND pr.artist_id IS NULL;

-- Backfill item_name from items for existing reviews
UPDATE public.product_reviews pr
SET item_name = i.title
FROM public.items i
WHERE i.id = pr.item_id
  AND pr.item_name IS NULL;

-- Add index for the new primary relationship
CREATE INDEX IF NOT EXISTS product_reviews_artist_id_idx ON public.product_reviews(artist_id);

-- Update unique constraint: one review per user per artist (not per item)
ALTER TABLE public.product_reviews DROP CONSTRAINT IF EXISTS product_reviews_item_id_user_id_key;
ALTER TABLE public.product_reviews DROP CONSTRAINT IF EXISTS product_reviews_artist_user_unique;
ALTER TABLE public.product_reviews
  ADD CONSTRAINT product_reviews_artist_user_unique UNIQUE (artist_id, user_id);

-- Update RLS insert policy to check artist purchase via order_items
-- (orders do not have artist_id directly; it lives on order_items)
DROP POLICY IF EXISTS "product_reviews_insert" ON public.product_reviews;
CREATE POLICY "product_reviews_insert" ON public.product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.user_id = auth.uid()
        AND oi.artist_id = product_reviews.artist_id
        AND o.status IN ('delivered', 'completed')
    )
  );

-- review_request_sent_at tracks when the 3-day email was sent (prevents duplicate sends)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS review_request_sent_at TIMESTAMPTZ;
