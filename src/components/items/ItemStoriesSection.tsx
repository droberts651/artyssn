import { useState } from "react";
import { BookOpen, Loader2, Plus, Check, Search, X } from "lucide-react";
import { ArtistStory } from "@/lib/itemFormConstants";
import { getStoryType, STORY_TYPES } from "@/lib/storyTypes";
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
}: Props) => {
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredStories = availableStories.filter((story) => {
    const matchesType = selectedTypes.length === 0 || selectedTypes.includes(story.story_type ?? "");
    const matchesSearch = searchQuery === "" || story.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  const typesInUse = STORY_TYPES.filter((t) => availableStories.some((s) => s.story_type === t.value));

  return (
    <div className="space-y-3 pt-2">
      <div>
        <FormLabel className="flex items-center gap-2">
          <BookOpen size={16} className="text-[#4A90A4]" />
          Attach Stories
        </FormLabel>
        <p className="text-xs text-gray-600 mt-0.5">
          Stories appear as an accordion on your product page. Only published stories are shown to customers.
        </p>
      </div>

      {isLoadingStories ? (
        <div className="flex items-center gap-2 text-gray-600 py-3">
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
          {/* Search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search stories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#4A90A4] focus:border-[#4A90A4] bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-800"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Type filter pills */}
          {typesInUse.length > 1 && (
            <div className="flex gap-1.5 flex-wrap">
              {typesInUse.map((type) => {
                const TypeIcon = type.icon;
                const isSelected = selectedTypes.includes(type.value);
                return (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => setSelectedTypes((prev) =>
                      prev.includes(type.value)
                        ? prev.filter((v) => v !== type.value)
                        : [...prev, type.value]
                    )}
                    className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full transition-colors ${type.color} ${
                      isSelected ? "!bg-[#1A4A5C] !text-white" : "hover:bg-[#D8ECF2]"
                    }`}
                  >
                    <TypeIcon size={11} strokeWidth={2} />
                    {type.label}
                  </button>
                );
              })}
              {selectedTypes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTypes([])}
                  className="text-xs text-gray-600 hover:text-gray-800 px-1"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {/* Story list */}
          {filteredStories.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-sm text-gray-500">No stories match your filter.</p>
              <button
                type="button"
                onClick={() => { setSelectedTypes([]); setSearchQuery(""); }}
                className="text-xs text-[#4A90A4] hover:underline mt-1"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredStories.map((story) => {
                const isAttached = attachedStoryIds.has(story.id);
                const storyType = getStoryType(story.story_type);
                const StoryTypeIcon = storyType.icon;
                return (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => onToggle(story)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-all ${
                      isAttached ? "border-[#4A90A4] bg-[#f0f9f9]" : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
                      isAttached ? "bg-[#4A90A4]" : "border-2 border-gray-300"
                    }`}>
                      {isAttached && <Check size={12} className="text-white" />}
                    </div>
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 ${storyType.color}`}>
                        <StoryTypeIcon size={11} strokeWidth={2} />
                        {storyType.label}
                      </span>
                      {!story.is_published && (
                        <span className="text-xs font-medium px-1.5 py-0.5 rounded-full border border-amber-600 text-amber-700 flex-shrink-0">
                          Draft
                        </span>
                      )}
                      <p className="text-sm font-medium text-gray-800 truncate">{story.title}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {attachedStoryIds.size > 0 && (
        <p className="text-xs text-[#4A90A4] font-medium">
          {attachedStoryIds.size} stor{attachedStoryIds.size === 1 ? "y" : "ies"} {attachedLabel}
        </p>
      )}
    </div>
  );
};

export default ItemStoriesSection;
