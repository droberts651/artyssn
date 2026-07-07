import { useState, useEffect } from "react";
import { useWatch, UseFormReturn } from "react-hook-form";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const useItemDraft = (userId: string | undefined, form: UseFormReturn<any>, imageUrls: string[] = []) => {
  const [hasDraft, setHasDraft] = useState(false);
  const [restoredImageUrls, setRestoredImageUrls] = useState<string[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Restore draft on mount
  useEffect(() => {
    if (!userId) return;
    try {
      const saved = localStorage.getItem(`artyssn_draft_${userId}`);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.title || draft.description || draft.imageUrls?.length) {
          form.reset({
            title: draft.title || "",
            description: draft.description || "",
            price: draft.price || 0,
            freeShipping: draft.freeShipping || false,
            weightOz: draft.weightOz || 8,
            lengthIn: draft.lengthIn || 12,
            widthIn: draft.widthIn || 9,
            heightIn: draft.heightIn || 4,
            quantity: draft.quantity || 1,
            category: draft.category || "",
            tags: draft.tags || "",
          });
          if (draft.imageUrls?.length) {
            // Restored as 'done' with existing URLs — no re-upload needed
            setRestoredImageUrls(draft.imageUrls);
          }
          setHasDraft(true);
        }
      }
    } catch { /* ignore stale/malformed draft */ }
  }, [userId]);

  // Auto-save with 1.5s debounce — useWatch avoids re-rendering the parent component
  const watchedValues = useWatch({ control: form.control });
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => {
      localStorage.setItem(`artyssn_draft_${userId}`, JSON.stringify({ ...watchedValues, imageUrls, savedAt: Date.now() }));
      setLastSavedAt(new Date());
    }, 1500);
    return () => clearTimeout(timer);
  }, [watchedValues, userId, imageUrls]);

  const clearDraft = () => {
    if (userId) localStorage.removeItem(`artyssn_draft_${userId}`);
    setHasDraft(false);
  };

  return { hasDraft, clearDraft, restoredImageUrls, lastSavedAt };
};
