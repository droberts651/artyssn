-- Two fixes to admin_purge_artist, both about protecting real financial records:
--
-- 1. Hard guard: refuse to purge an artist who has ever been party to a
--    completed transaction (real captured Stripe payment). Purge is meant
--    for test/fake accounts only — the confirm dialog already says so, but
--    that was only ever a text warning, not something actually enforced.
--    An artist with real revenue must go through Deactivate instead, which
--    leaves all order/transaction/sales history untouched.
--
-- 2. For a surviving multi-artist order (this artist had some but not all
--    of the line items), total_amount previously stayed at its original
--    value after their order_items were deleted, silently overstating the
--    order by whatever this artist's item subtotal had been. Now
--    recalculated by subtracting that subtotal. Shipping isn't split
--    per-artist anywhere in this schema (it's one aggregate charge for the
--    whole cart), so it's left as-is — only the item-price portion is
--    adjusted. In practice this can now only affect orders that were never
--    actually paid (guard #1 blocks purge on anything with a completed
--    transaction), so it's a data-hygiene fix, not a financial one.

CREATE OR REPLACE FUNCTION public.admin_purge_artist(p_artist_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item_ids UUID[];
  v_affected_order_ids UUID[];
  v_empty_order_ids UUID[];
  v_own_post_ids UUID[];
  v_reply_post_ids UUID[];
  v_all_post_ids UUID[];
  v_has_real_revenue BOOLEAN;
BEGIN
  IF NOT is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT array_agg(id) INTO v_item_ids FROM items WHERE artist_id = p_artist_id;

  -- Orders touched by this artist's line items (order_items carries its own
  -- artist_id in addition to product_id, so check both).
  SELECT array_agg(DISTINCT order_id) INTO v_affected_order_ids
  FROM order_items
  WHERE artist_id = p_artist_id
     OR (v_item_ids IS NOT NULL AND product_id = ANY(v_item_ids));

  -- Guard: block if any of this artist's orders ever had a completed
  -- (actually captured) transaction. Test/fake accounts never reach
  -- 'completed' — real accounts with real revenue must be deactivated,
  -- not purged.
  IF v_affected_order_ids IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM transactions
      WHERE order_id = ANY(v_affected_order_ids) AND status = 'completed'
    ) INTO v_has_real_revenue;

    IF v_has_real_revenue THEN
      RAISE EXCEPTION 'This artist has real transaction history and cannot be purged. Use Deactivate instead — it keeps order and financial history intact.';
    END IF;
  END IF;

  -- Snapshot this artist's subtotal contribution to each affected order
  -- before deleting their order_items, so surviving multi-artist orders can
  -- have their total_amount corrected afterward.
  CREATE TEMP TABLE v_artist_order_subtotals ON COMMIT DROP AS
  SELECT order_id, SUM(item_price * quantity) AS subtotal
  FROM order_items
  WHERE artist_id = p_artist_id
     OR (v_item_ids IS NOT NULL AND product_id = ANY(v_item_ids))
  GROUP BY order_id;

  DELETE FROM order_items
  WHERE artist_id = p_artist_id
     OR (v_item_ids IS NOT NULL AND product_id = ANY(v_item_ids));

  -- Any order left with zero remaining line items was entirely this artist's —
  -- remove it and its dependents. Orders still holding other artists' items are
  -- left alone (but see total_amount correction below).
  IF v_affected_order_ids IS NOT NULL THEN
    SELECT array_agg(o.id) INTO v_empty_order_ids
    FROM orders o
    WHERE o.id = ANY(v_affected_order_ids)
      AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id);

    IF v_empty_order_ids IS NOT NULL THEN
      DELETE FROM transactions WHERE order_id = ANY(v_empty_order_ids);
      DELETE FROM return_requests WHERE order_id = ANY(v_empty_order_ids);
      DELETE FROM orders WHERE id = ANY(v_empty_order_ids);
    END IF;
  END IF;

  -- Correct total_amount on surviving multi-artist orders — subtract this
  -- artist's item subtotal (shipping is a single order-level charge, not
  -- split per artist, so it's left untouched).
  UPDATE orders o
  SET total_amount = o.total_amount - s.subtotal
  FROM v_artist_order_subtotals s
  WHERE o.id = s.order_id
    AND (v_empty_order_ids IS NULL OR o.id <> ALL(v_empty_order_ids));

  IF v_item_ids IS NOT NULL THEN
    DELETE FROM item_images WHERE item_id = ANY(v_item_ids);
    DELETE FROM item_stories WHERE item_id = ANY(v_item_ids);
    DELETE FROM product_reviews WHERE item_id = ANY(v_item_ids);
    DELETE FROM sales WHERE item_id = ANY(v_item_ids);
    DELETE FROM wishlists WHERE item_id = ANY(v_item_ids);
  END IF;

  DELETE FROM items WHERE artist_id = p_artist_id;
  DELETE FROM artist_stories WHERE artist_id = p_artist_id;

  -- Messaging
  DELETE FROM messages
  WHERE conversation_id IN (
    SELECT id FROM conversations WHERE artist_id = p_artist_id OR customer_id = p_artist_id
  );
  DELETE FROM messages WHERE sender_id = p_artist_id;
  DELETE FROM conversations WHERE artist_id = p_artist_id OR customer_id = p_artist_id;

  -- Forum: this artist's own posts, one level of replies to those posts, and every
  -- vote/flag/moderation-log row touching any of them.
  SELECT array_agg(id) INTO v_own_post_ids FROM forum_posts WHERE author_id = p_artist_id;

  IF v_own_post_ids IS NOT NULL THEN
    SELECT array_agg(id) INTO v_reply_post_ids FROM forum_posts WHERE parent_id = ANY(v_own_post_ids);
    v_all_post_ids := v_own_post_ids || COALESCE(v_reply_post_ids, ARRAY[]::UUID[]);

    DELETE FROM forum_moderation_log
    WHERE target_post_id = ANY(v_all_post_ids)
       OR target_flag_id IN (SELECT id FROM forum_flags WHERE post_id = ANY(v_all_post_ids));
    DELETE FROM forum_flags WHERE post_id = ANY(v_all_post_ids);
    DELETE FROM forum_votes WHERE post_id = ANY(v_all_post_ids);

    IF v_reply_post_ids IS NOT NULL THEN
      DELETE FROM forum_posts WHERE id = ANY(v_reply_post_ids);
    END IF;
    DELETE FROM forum_posts WHERE id = ANY(v_own_post_ids);
  END IF;

  DELETE FROM ai_usage WHERE artist_id = p_artist_id;
  DELETE FROM cart_reservations WHERE user_id = p_artist_id;
  DELETE FROM carts WHERE user_id = p_artist_id;

  -- Account and profile. The auth.users row itself is removed separately via the
  -- Supabase Admin Auth API (service role) — plain SQL can't touch that schema.
  DELETE FROM artist_accounts WHERE user_id = p_artist_id;
  DELETE FROM profiles WHERE id = p_artist_id;
END;
$$;
