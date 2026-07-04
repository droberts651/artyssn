-- Lightweight, admin-only aggregate for the dashboard's "unanswered messages" badge.
-- Runs entirely in Postgres so the admin dashboard doesn't need to fetch every
-- conversation + message on every load just to show one count. The full breakdown
-- (fetchMessaging in useAdminData.ts) still does that heavier fetch, but only when
-- the Messages tab is actually opened.

CREATE OR REPLACE FUNCTION public.count_unanswered_conversations(p_cutoff TIMESTAMPTZ)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT count(*) INTO v_count
  FROM conversations c
  WHERE c.created_at < p_cutoff
    AND NOT EXISTS (
      SELECT 1 FROM messages m
      WHERE m.conversation_id = c.id
        AND m.sender_id = c.artist_id
    );

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.count_unanswered_conversations(TIMESTAMPTZ) TO authenticated;
