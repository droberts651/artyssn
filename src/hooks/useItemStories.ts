import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { ArtistStory } from "@/lib/itemFormConstants";

export const useItemStories = (userId: string | undefined, itemId?: string) => {
  const [availableStories, setAvailableStories] = useState<ArtistStory[]>([]);
  const [attachedStoryIds, setAttachedStoryIds] = useState<Set<string>>(new Set());
  const [isLoadingStories, setIsLoadingStories] = useState(true);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      setIsLoadingStories(true);
      try {
        const { data: stories } = await supabase
          .from("artist_stories")
          .select("id, title, summary, story_type, is_published")
          .eq("artist_id", userId)
          .order("created_at", { ascending: false });

        setAvailableStories(stories || []);

        if (itemId) {
          const { data: attached } = await supabase
            .from("item_stories")
            .select("story_id")
            .eq("item_id", itemId);
          setAttachedStoryIds(new Set((attached || []).map((a) => a.story_id)));
        }
      } catch (err) {
        console.error("Failed to load stories:", getErrorMessage(err));
      } finally {
        setIsLoadingStories(false);
      }
    };
    load();
  }, [userId, itemId]);

  const toggleStory = async (story: ArtistStory) => {
    const isCurrentlyAttached = attachedStoryIds.has(story.id);
    if (!isCurrentlyAttached && !story.is_published) {
      const shouldPublish = window.confirm(
        `"${story.title}" is still a draft and won't be visible to customers.\n\nWould you like to publish it now?`
      );
      if (!shouldPublish) return; // Cancel — leave the story unattached
      const { error } = await supabase
        .from("artist_stories")
        .update({ is_published: true })
        .eq("id", story.id);
      if (error) {
        toast({ title: "Failed to publish story", description: getErrorMessage(error), variant: "destructive" });
        return;
      }
      setAvailableStories(prev => prev.map(s => s.id === story.id ? { ...s, is_published: true } : s));
      toast({ title: "Story published!" });
    }
    setAttachedStoryIds(prev => {
      const next = new Set(prev);
      if (next.has(story.id)) { next.delete(story.id); } else { next.add(story.id); }
      return next;
    });
  };

  return { availableStories, attachedStoryIds, isLoadingStories, toggleStory };
};
