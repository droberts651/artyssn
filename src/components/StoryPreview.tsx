import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { StoryBlock } from "@/components/StoryBlockEditor";
import StoryContent, { RelatedItem } from "@/components/StoryContent";

type PreviewProps = {
  title: string;
  summary: string;
  content: string;
  story_type: string;
  cover_image_url: string | null;
  blocks: StoryBlock[];
  artistId: string;
  storyId?: string | null;
  artistName: string;
  storeName: string | null;
  avatarUrl?: string | null;
  shopLogoUrl?: string | null;
  onClose: () => void;
};

// Renders the exact same StoryContent the public /stories/:slug page uses, full-screen,
// so this is a true preview rather than an approximation — no separately-maintained
// layout to drift out of sync with what customers actually see.
const StoryPreview = ({
  title,
  summary,
  content,
  story_type,
  cover_image_url,
  blocks,
  artistId,
  storyId,
  artistName,
  storeName,
  avatarUrl,
  shopLogoUrl,
  onClose,
}: PreviewProps) => {
  const [relatedItems, setRelatedItems] = useState<RelatedItem[]>([]);

  useEffect(() => {
    let cancelled = false;

    const fetchRelatedItems = async () => {
      // Mirrors StoryPage's fetch: items explicitly linked to this story, falling
      // back to the artist's other active listings when nothing's linked yet
      // (always true for a story that hasn't been saved).
      if (storyId) {
        const { data: itemStories } = await supabase
          .from("item_stories")
          .select("item_id")
          .eq("story_id", storyId);

        if (itemStories && itemStories.length > 0) {
          const itemIds = itemStories.map((is) => is.item_id);
          const { data: items } = await supabase
            .from("items")
            .select("id, title, price, sale_price, image_url, category")
            .in("id", itemIds)
            .eq("status", "active")
            .eq("is_addon", false)
            .limit(6);
          if (!cancelled) setRelatedItems(items || []);
          return;
        }
      }

      const { data: items } = await supabase
        .from("items")
        .select("id, title, price, sale_price, image_url, category")
        .eq("artist_id", artistId)
        .eq("status", "active")
        .eq("is_addon", false)
        .limit(6);
      if (!cancelled) setRelatedItems(items || []);
    };

    fetchRelatedItems();
    return () => { cancelled = true; };
  }, [storyId, artistId]);

  return (
    <div className="fixed inset-0 z-50 bg-neutral-200 overflow-y-auto">
      <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="text-gray-600 hover:text-gray-800 transition-colors">
            <X size={20} />
          </button>
          <span className="text-sm font-medium text-gray-700">Story Preview</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
            Draft
          </span>
        </div>
        <p className="text-xs text-gray-600">This is how customers will see your story</p>
      </div>

      <StoryContent
        title={title}
        summary={summary}
        content={content}
        storyType={story_type}
        coverImageUrl={cover_image_url}
        blocks={blocks}
        artistId={artistId}
        artistName={artistName}
        storeName={storeName}
        avatarUrl={avatarUrl ?? null}
        shopLogoUrl={shopLogoUrl ?? null}
        relatedItems={relatedItems}
        onBack={onClose}
      />
    </div>
  );
};

export default StoryPreview;
