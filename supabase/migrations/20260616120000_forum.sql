-- forum_posts: create if not already present (may have been built via Supabase dashboard)
CREATE TABLE IF NOT EXISTS forum_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  author_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  parent_id uuid REFERENCES forum_posts(id) ON DELETE CASCADE,
  is_question boolean DEFAULT true,
  is_feature_request boolean DEFAULT false,
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL
);

-- Backfill column in case the table existed without it
ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS is_feature_request boolean DEFAULT false;

-- forum_votes: one row per (user, post) pair enforced by primary key
CREATE TABLE IF NOT EXISTS forum_votes (
  post_id uuid NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now() NOT NULL,
  PRIMARY KEY (post_id, user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS forum_posts_parent_id_idx   ON forum_posts(parent_id);
CREATE INDEX IF NOT EXISTS forum_posts_author_id_idx   ON forum_posts(author_id);
CREATE INDEX IF NOT EXISTS forum_posts_created_at_idx  ON forum_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS forum_posts_feature_req_idx ON forum_posts(is_feature_request) WHERE is_feature_request = true;
CREATE INDEX IF NOT EXISTS forum_votes_post_id_idx     ON forum_votes(post_id);

-- RLS
ALTER TABLE forum_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE forum_votes ENABLE ROW LEVEL SECURITY;

-- forum_posts policies
DROP POLICY IF EXISTS "forum_posts_select" ON forum_posts;
CREATE POLICY "forum_posts_select" ON forum_posts
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "forum_posts_insert" ON forum_posts;
CREATE POLICY "forum_posts_insert" ON forum_posts
  FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND (is_admin() OR is_artist()));

DROP POLICY IF EXISTS "forum_posts_update" ON forum_posts;
CREATE POLICY "forum_posts_update" ON forum_posts
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "forum_posts_delete" ON forum_posts;
CREATE POLICY "forum_posts_delete" ON forum_posts
  FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR is_admin());

-- forum_votes policies
DROP POLICY IF EXISTS "forum_votes_select" ON forum_votes;
CREATE POLICY "forum_votes_select" ON forum_votes
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "forum_votes_insert" ON forum_votes;
CREATE POLICY "forum_votes_insert" ON forum_votes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "forum_votes_delete" ON forum_votes;
CREATE POLICY "forum_votes_delete" ON forum_votes
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());
