-- Forum post flags — user-submitted reports for admin review
CREATE TABLE IF NOT EXISTS public.forum_flags (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id         UUID NOT NULL REFERENCES public.forum_posts(id) ON DELETE CASCADE,
  reporter_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason          TEXT NOT NULL,    -- brief reason the reporter provides
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, reporter_id)     -- one flag per user per post
);

CREATE INDEX IF NOT EXISTS forum_flags_post_id_idx ON public.forum_flags(post_id);
CREATE INDEX IF NOT EXISTS forum_flags_status_idx  ON public.forum_flags(status);

ALTER TABLE public.forum_flags ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can submit a flag
CREATE POLICY "artists can flag posts" ON public.forum_flags
  FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid());

-- Users can see their own flags (to know they already flagged something)
CREATE POLICY "users see own flags" ON public.forum_flags
  FOR SELECT TO authenticated
  USING (reporter_id = auth.uid());

-- Admins can see and manage all flags
CREATE POLICY "admin manages flags" ON public.forum_flags
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Forum ban flag on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS forum_banned BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.forum_banned IS
  'When true, this user cannot create new forum posts or replies.
   Enforced at the RLS level on forum_posts INSERT.
   Does not affect existing posts or other platform functionality.';

-- Update forum_posts INSERT policy to respect the ban
DROP POLICY IF EXISTS "forum_posts_insert" ON public.forum_posts;
CREATE POLICY "forum_posts_insert" ON public.forum_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND (is_admin() OR is_artist())
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND forum_banned = true
    )
  );
