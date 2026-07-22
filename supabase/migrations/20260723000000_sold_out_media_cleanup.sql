-- Storage cleanup for settled sold-out items: once an item has zero inventory,
-- is genuinely done selling (past the return window, no open return risk),
-- and the artist isn't actively restocking it, there's no reason to keep
-- full-resolution photos or its video around — it's just a portfolio piece
-- in the "Sold" browse section at that point. The archive-sold-out-media
-- cron function (supabase/functions/archive-sold-out-media) recompresses
-- images and drops video for eligible items; these columns support that.

ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS media_archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS keep_full_quality BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.items.media_archived_at IS
  'Set by the archive-sold-out-media cron function once this item''s photos
   have been recompressed and its video removed. NULL means cleanup has not
   run yet (or the item isn''t eligible). Prevents re-processing.';

COMMENT ON COLUMN public.items.keep_full_quality IS
  'Artist opt-out: when true, the sold-out media cleanup job skips this item
   entirely even if otherwise eligible — for when the artist is actively
   restocking a zero-inventory listing and wants to keep full-resolution
   photos/video in the meantime.';

-- Partial index matching the cron job's candidate query almost exactly, so
-- the daily scan stays cheap even as the items table grows.
CREATE INDEX IF NOT EXISTS items_pending_media_cleanup_idx
  ON public.items (id)
  WHERE media_archived_at IS NULL
    AND status = 'sold_out'
    AND quantity = 0
    AND keep_full_quality = false;
