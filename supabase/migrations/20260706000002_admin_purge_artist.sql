-- Permanently removes an artist and everything tied to them: listings, any order
-- that turns out to be entirely theirs once their line items are stripped out of it
-- (so a real multi-artist order that happens to include one of their items is left
-- intact for the other artist), reviews, conversations, forum activity, etc.
--
-- This is a genuine hard delete, meant for cleaning up fake/test accounts — not the
-- moderation path for real artists (see admin_suspended / account_deactivated_at on
-- artist_accounts, and the admin-deactivate-artist edge function, which soft-delete
-- instead so real order/financial history stays intact).
--
-- Runs as a single transaction: if anything unexpected blocks a step, the whole
-- purge rolls back rather than leaving the artist half-deleted.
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
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT array_agg(id) INTO v_item_ids FROM items WHERE artist_id = p_artist_id;

  -- Orders touched by this artist's line items (order_items carries its own
  -- artist_id in addition to product_id, so check both).
  SELECT array_agg(DISTINCT order_id) INTO v_affected_order_ids
  FROM order_items
  WHERE artist_id = p_artist_id
     OR (v_item_ids IS NOT NULL AND product_id = ANY(v_item_ids));

  DELETE FROM order_items
  WHERE artist_id = p_artist_id
     OR (v_item_ids IS NOT NULL AND product_id = ANY(v_item_ids));

  -- Any order left with zero remaining line items was entirely this artist's —
  -- remove it and its dependents. Orders still holding other artists' items are
  -- left alone.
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
