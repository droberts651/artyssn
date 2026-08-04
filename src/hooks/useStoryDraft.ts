import { useState, useEffect } from "react";
import type { StoryBlock } from "@/components/StoryBlockEditor";

type StoryFormData = {
  title: string;
  summary: string;
  content: string;
  story_type: string;
  slug: string;
  is_published: boolean;
};

type StoryDraft = {
  formData: StoryFormData;
  blocks: StoryBlock[];
  coverUrl: string | null;
};

// Story blocks store already-uploaded URLs, not File objects (images/video
// within a block upload immediately when added), so the whole draft — unlike
// a listing's images — is plain JSON with nothing to special-case. A newly
// selected but not-yet-uploaded cover image is the one exception, same
// tradeoff useItemDraft accepts for listing photos: it can't survive a
// reload, only an already-uploaded cover URL can.
export const useStoryDraft = (userId: string | undefined) => {
  const [hasDraft, setHasDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  useEffect(() => {
    if (!userId) return;
    try {
      const saved = localStorage.getItem(`artyssn_story_draft_${userId}`);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.formData?.title || draft.formData?.summary || draft.blocks?.length) {
          setHasDraft(true);
        }
      }
    } catch { /* ignore stale/malformed draft */ }
  }, [userId]);

  const readDraft = (): StoryDraft | null => {
    if (!userId) return null;
    try {
      const saved = localStorage.getItem(`artyssn_story_draft_${userId}`);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  };

  const saveDraft = (draft: StoryDraft) => {
    if (!userId) return;
    localStorage.setItem(`artyssn_story_draft_${userId}`, JSON.stringify({ ...draft, savedAt: Date.now() }));
    setLastSavedAt(new Date());
    setHasDraft(true);
  };

  const clearDraft = () => {
    if (userId) localStorage.removeItem(`artyssn_story_draft_${userId}`);
    setHasDraft(false);
  };

  return { hasDraft, lastSavedAt, readDraft, saveDraft, clearDraft };
};
