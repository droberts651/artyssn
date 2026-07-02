-- Add moderation note fields for forum bans
-- forum_banned was added in 20260703000002_forum_moderation.sql
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS forum_ban_reason   TEXT,       -- why they were banned (internal)
  ADD COLUMN IF NOT EXISTS forum_banned_by    UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS forum_banned_at    TIMESTAMPTZ;

COMMENT ON COLUMN public.profiles.forum_ban_reason IS
  'Internal admin note explaining why this user was banned from the forum.
   Never shown to the banned user. Cleared when forum_banned is set back to false.';
