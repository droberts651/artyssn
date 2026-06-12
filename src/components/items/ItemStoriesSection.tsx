import { BookOpen, Loader2, Plus, Check } from "lucide-react";
import { ArtistStory, STORY_TYPE_LABELS, STORY_TYPE_COLORS } from "@/lib/itemFormConstants";
import { FormLabel } from "@/components/ui/form";

type Props = {
  availableStories: ArtistStory[];
  attachedStoryIds: Set<string>;
  isLoadingStories: boolean;
  onToggle: (story: ArtistStory) => void;
  attachedLabel?: string;
};

const ItemStoriesSection = ({
  availableStories,
  attachedStoryIds,
  isLoadingStories,
  onToggle,
  attachedLabel = "will be attached",
}: Props) => (
  <div className="space-y-3 pt-2">
    <div>
      <FormLabel className="flex items-center gap-2">
        <BookOpen size={16} className="text-[#4A90A4]" />
        Attach Stories
      </FormLabel>
      <p className="text-xs text-gray-400 mt-0.5">
        Stories appear as an accordion on your product page. Only published stories are shown to customers.
      </p>
    </div>

    {isLoadingStories ? (
      <div className="flex items-center gap-2 text-gray-400 py-3">
        <Loader2 size={14} className="animate-spin" />
        <span className="text-sm">Loading stories...</span>
      </div>
    ) : availableStories.length === 0 ? (
      <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center">
        <BookOpen size={24} className="mx-auto text-gray-300 mb-2" />
        <p className="text-sm text-gray-500 mb-2">You haven't written any stories yet.</p>
        <a
          href="/artist/stories"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-[#4A90A4] hover:underline"
        >
          <Plus size={14} /> Go to Story Library
        </a>
      </div>
    ) : (
      <div className="space-y-2">
        {availableStories.map((story) => {
          const isAttached = attachedStoryIds.has(story.id);
          const typeColor = STORY_TYPE_COLORS[story.story_type] || STORY_TYPE_COLORS.other;
          const typeLabel = STORY_TYPE_LABELS[story.story_type] || "Other";
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => onToggle(story)}
              className={`w-full flex items-start gap-3 p-3 rounded-lg border text-left transition-all ${
                isAttached ? "border-[#4A90A4] bg-[#f0f9f9]" : "border-gray-200 hover:border-gray-300 bg-white"
              }`}
            >
              <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors ${
                isAttached ? "bg-[#4A90A4]" : "border-2 border-gray-300"
              }`}>
                {isAttached && <Check size={12} className="text-white" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${typeColor}`}>
                    {typeLabel}
                  </span>
                  {!story.is_published && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                      Draft
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-gray-800 truncate">{story.title}</p>
                {story.summary && (
                  <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{story.summary}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    )}

    {attachedStoryIds.size > 0 && (
      <p className="text-xs text-[#4A90A4] font-medium">
        {attachedStoryIds.size} stor{attachedStoryIds.size === 1 ? "y" : "ies"} {attachedLabel}
      </p>
    )}
  </div>
);

export default ItemStoriesSection;
