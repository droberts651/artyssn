-- Track admin removal of individual replies (not full thread deletion)
-- When is_removed = true, content is replaced with a placeholder in the UI
-- The row is kept so thread structure remains intact (replies to a removed post still show)
ALTER TABLE public.forum_posts
  ADD COLUMN IF NOT EXISTS is_removed     BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS removed_by     UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS removed_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_reason TEXT;   -- internal admin note, never shown publicly

COMMENT ON COLUMN public.forum_posts.is_removed IS
  'When true, content is replaced with "This reply was removed by Artyssn moderation."
   The post row is kept so thread structure stays intact. Only applies to replies (parent_id IS NOT NULL).
   Top-level posts are deleted entirely rather than tombstoned.';
