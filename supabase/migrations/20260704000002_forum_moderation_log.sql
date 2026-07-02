CREATE TABLE IF NOT EXISTS public.forum_moderation_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action        TEXT NOT NULL CHECK (action IN (
                  'ban',          -- artist banned from forum
                  'unban',        -- ban lifted
                  'reply_removed', -- individual reply tombstoned
                  'post_deleted', -- top-level post fully deleted
                  'flag_dismissed' -- flag reviewed and dismissed
                )),
  -- Subject of the action (one or both may be set depending on action type)
  target_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,  -- artist who was banned/unbanned
  target_post_id  UUID REFERENCES public.forum_posts(id) ON DELETE SET NULL, -- post that was acted on
  target_flag_id  UUID REFERENCES public.forum_flags(id) ON DELETE SET NULL, -- flag that was dismissed
  -- Who did it
  admin_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Why
  note            TEXT,           -- the admin's internal reason note
  -- Snapshot context (stored at action time in case records are later deleted)
  target_user_name  TEXT,         -- artist's name at time of action
  target_post_preview TEXT,       -- first 200 chars of post content at time of action
  -- When
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for the most common lookups
CREATE INDEX IF NOT EXISTS forum_mod_log_target_user_idx ON public.forum_moderation_log(target_user_id);
CREATE INDEX IF NOT EXISTS forum_mod_log_created_at_idx  ON public.forum_moderation_log(created_at DESC);
CREATE INDEX IF NOT EXISTS forum_mod_log_action_idx      ON public.forum_moderation_log(action);

ALTER TABLE public.forum_moderation_log ENABLE ROW LEVEL SECURITY;

-- Admin read/write only — this is internal audit data
CREATE POLICY "admin manages moderation log" ON public.forum_moderation_log
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

COMMENT ON TABLE public.forum_moderation_log IS
  'Append-only audit log of all forum moderation actions. Never delete rows.
   Use this to identify repeat offenders and review moderation history.';
