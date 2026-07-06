import { StoryBlock, StepBlock } from "@/components/StoryBlockEditor";
import { X } from "lucide-react";
import { getStoryType } from "@/lib/storyTypes";

type PreviewProps = {
  title: string;
  summary: string;
  story_type: string;
  cover_image_url: string | null;
  blocks: StoryBlock[];
  artistName: string;
  storeName: string | null;
  avatarUrl?: string | null;
  shopLogoUrl?: string | null;
  onClose: () => void;
};

const NarrativeBlock = ({
  block,
  accentColor,
}: {
  block: StoryBlock;
  accentColor: string;
}) => {
  if (block.type === "text") {
    return (
      <p className="text-gray-700 leading-relaxed text-base whitespace-pre-wrap mb-5">
        {block.content}
      </p>
    );
  }
  if (block.type === "image" && block.url) {
    const layout = block.layout || "full";

    if (layout === "contained") {
      return (
        <figure className="my-6 max-w-lg mx-auto">
          <img src={block.url} alt={block.caption || ""} className="w-full rounded-lg object-cover" />
          {block.caption && (
            <figcaption className="text-sm text-gray-600 text-center mt-2 italic">{block.caption}</figcaption>
          )}
        </figure>
      );
    }

    if (layout === "left" || layout === "right") {
      return (
        <div className={`my-6 flex flex-col sm:flex-row${layout === "right" ? "-reverse" : ""} gap-5 items-start`}>
          <figure className="sm:w-2/5 flex-shrink-0">
            <img src={block.url} alt={block.caption || ""} className="w-full rounded-lg object-cover" />
            {block.caption && (
              <figcaption className="text-xs text-gray-500 text-center mt-1.5 italic">{block.caption}</figcaption>
            )}
          </figure>
          {block.sideText && (
            <div className="flex-1">
              <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{block.sideText}</p>
            </div>
          )}
        </div>
      );
    }

    return (
      <figure className="my-6">
        <img
          src={block.url}
          alt={block.caption || ""}
          className="w-full rounded-lg object-cover"
        />
        {block.caption && (
          <figcaption className="text-sm text-gray-600 text-center mt-2 italic">
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }
  if (block.type === "video" && block.url) {
    return (
      <figure className="my-6">
        <video
          src={block.url}
          controls
          className="w-full rounded-lg"
        />
        {block.caption && (
          <figcaption className="text-sm text-gray-600 text-center mt-2 italic">
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }
  if (block.type === "quote") {
    return (
      <blockquote
        className="border-l-4 pl-4 italic text-lg text-gray-600 leading-relaxed my-6"
        style={{ borderColor: accentColor, borderRadius: 0 }}
      >
        {block.content}
      </blockquote>
    );
  }
  if (block.type === "divider") {
    return (
      <div className="flex items-center gap-4 my-8">
        <div className="flex-1 h-px bg-gray-200" />
        <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />
        <div className="flex-1 h-px bg-gray-200" />
      </div>
    );
  }
  return null;
};

const StepCard = ({
  block,
  number,
}: {
  block: StepBlock;
  number: number;
}) => (
  <div className="bg-white rounded-lg p-4 border border-gray-100 flex gap-3 items-start">
    <div
      className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
      style={{ background: "#4A90A4" }}
    >
      <span className="text-white text-xs font-medium">{number}</span>
    </div>
    <div>
      <p className="text-sm font-medium text-gray-800 mb-1">{block.title}</p>
      <p className="text-xs text-gray-500 leading-relaxed">{block.description}</p>
    </div>
  </div>
);

const StoryPreview = ({
  title,
  summary,
  story_type,
  cover_image_url,
  blocks,
  artistName,
  storeName,
  avatarUrl,
  shopLogoUrl,
  onClose,
}: PreviewProps) => {
  const storyType = getStoryType(story_type);
  const TypeIcon = storyType.icon;

  const stepBlocks = blocks.filter((b) => b.type === "step");
  const narrativeBlocks = blocks.filter((b) => b.type !== "step");
  const hasSidebar = stepBlocks.length > 0;

  const getInitials = (name: string) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-40"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div className="fixed top-0 right-0 bottom-0 w-full max-w-3xl bg-white z-50 overflow-y-auto shadow-2xl flex flex-col">

        {/* Preview header bar */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="text-gray-600 hover:text-gray-800 transition-colors"
            >
              <X size={20} />
            </button>
            <span className="text-sm font-medium text-gray-700">Story Preview</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
              Draft
            </span>
          </div>
          <p className="text-xs text-gray-600">
            This is how customers will see your story
          </p>
        </div>

        {/* Story content */}
        <article className="flex-1">

          {/* Hero */}
          <div className="relative w-full h-52 bg-gray-100 overflow-hidden">
            {cover_image_url ? (
              <img
                src={cover_image_url}
                alt={title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center"
                style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 100%)" }}
              >
                <TypeIcon size={64} strokeWidth={1} className="opacity-20 text-[#1A4A5C]" />
              </div>
            )}
            <div className="absolute inset-0 bg-black/30" />

            {hasSidebar && (
              <div className="absolute bottom-0 left-0 right-0 px-6 py-5 bg-gradient-to-t from-black/60 to-transparent">
                <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full mb-2 ${storyType.color}`}>
                  <TypeIcon size={12} strokeWidth={2} />
                  {storyType.label}
                </span>
                <h1 className="text-2xl font-bold text-white leading-tight">
                  {title || "Untitled story"}
                </h1>
              </div>
            )}
          </div>

          <div className="px-6 py-8">
            {!hasSidebar && (
              <>
                <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full mb-4 ${storyType.color}`}>
                  <TypeIcon size={12} strokeWidth={2} />
                  {storyType.label}
                </span>
                <h1 className="text-2xl font-bold text-gray-900 mb-5 leading-tight">
                  {title || "Untitled story"}
                </h1>
              </>
            )}

            {/* Artist byline avatar — logo > avatar > initials */}
            <div className="flex items-center gap-3 mb-6 pb-6 border-b border-gray-100">
              {shopLogoUrl ? (
                <div className="w-9 h-9 rounded-lg border border-gray-200 bg-white flex items-center justify-center overflow-hidden flex-shrink-0">
                  <img
                    src={shopLogoUrl}
                    alt={storeName || artistName}
                    className="max-w-full max-h-full object-contain p-0.5"
                  />
                </div>
              ) : avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={artistName}
                  className="w-9 h-9 rounded-full object-cover flex-shrink-0"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: storyType.accent }}
                >
                  <span className="text-white text-xs font-medium">
                    {getInitials(artistName)}
                  </span>
                </div>
              )}
              <div>
                <p className="text-sm font-medium" style={{ color: storyType.accent }}>
                  {artistName}
                </p>
                {storeName && (
                  <p className="text-xs text-gray-600">{storeName}</p>
                )}
              </div>
            </div>

            {/* Pull quote */}
            {summary && (
              <blockquote
                className="border-l-4 pl-4 italic text-base text-gray-600 leading-relaxed mb-6"
                style={{ borderColor: storyType.accent, borderRadius: 0 }}
              >
                {summary}
              </blockquote>
            )}

            {blocks.length === 0 && (
              <div className="py-12 text-center text-gray-600 border-2 border-dashed border-gray-100 rounded-lg">
                <p className="text-sm">Add content blocks to see your story here</p>
              </div>
            )}

            {/* Two column or single column */}
            {hasSidebar ? (
              <div className="grid grid-cols-5 gap-8">
                {/* Narrative — 3/5 */}
                <div className="col-span-3">
                  {narrativeBlocks.map((block) => (
                    <NarrativeBlock
                      key={block.id}
                      block={block}
                      accentColor={storyType.accent}
                    />
                  ))}
                </div>

                {/* Sidebar — 2/5 */}
                <div className="col-span-2 space-y-4">
                  {stepBlocks.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-2">
                        Step by step
                      </p>
                      <div className="rounded-xl p-3 space-y-2" style={{ background: "#f8fafa" }}>
                        {stepBlocks.map((block, index) => (
                          <StepCard key={block.id} block={block} number={index + 1} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                {blocks.map((block) => (
                  <NarrativeBlock
                    key={block.id}
                    block={block}
                    accentColor={storyType.accent}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="py-8 text-center border-t border-gray-100">
            <p className="text-sm text-gray-600 mb-1">A story by</p>
            <p className="font-semibold text-gray-800">{artistName}</p>
            {storeName && (
              <p className="text-sm text-gray-500">{storeName}</p>
            )}
          </div>
        </article>
      </div>
    </>
  );
};

export default StoryPreview;
