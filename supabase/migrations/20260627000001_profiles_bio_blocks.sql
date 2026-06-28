-- Add bio_blocks column to profiles for rich block-based bio content.
-- The existing `bio` TEXT column is kept as a plain-text fallback:
-- when bio_blocks is populated, the bio page renders blocks;
-- when bio_blocks is null, it falls back to the bio text string.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bio_blocks JSONB;

COMMENT ON COLUMN public.profiles.bio_blocks IS
  'Rich bio content as StoryBlock[] JSON. When set, rendered as block layout on the bio page. Falls back to bio (TEXT) when null.';
