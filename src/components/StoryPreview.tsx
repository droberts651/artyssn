import { StoryBlock } from "@/components/StoryBlockEditor";
import { X, ArrowLeft } from "lucide-react";

type PreviewProps = {
  title: string;
  summary: string;
  story_type: string;
  cover_image_url: string | null;
  blocks: StoryBlock[];
  artistName: string;
  storeName: string | null;
  onClose: () => void;
};

const STORY_TYPE_COLORS: Record<string, { badge: string; accent: string }> = {
  source:     { badge: "bg-teal-50 text-teal-800",     accent: "#19747E" },
  material:   { badge: "bg-amber-50 text-amber-800",   accent: "#854F0B" },
  care:       { badge: "bg-blue-50 text-blue-800",     accent: "#185FA5" },
  display:    { badge: "bg-green-50 text-green-800",   accent: "#3B6D11" },
  process:    { badge: "bg-purple-50 text-purple-800", accent: "#3C3489" },
  collection: { badge: "bg-pink-50 text-pink-800",     accent: "#993556" },
  other:      { badge: "bg-gray-50 text-gray-700",     accent: "#5F5E5A" },
};

const STORY_TYPE_LABELS: Record<string, string> = {
  source:     "Source story",
  material:   "Material source",
  care:       "Care instructions",
  display:    "Display suggestions",
  process:    "âš’ï¸ Process notes",
  collection: "Collection notes",
  other:      "Other",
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
        {(block as any).content}
      </p>
    );
  }
  if (block.type === "image" && (block as any).url) {
    return (
      <figure className="my-6">
        <img
          src={(block as any).url}
          alt={(block as any).caption || ""}
          className="w-full rounded-lg object-cover"
        />
        {(block as any).caption && (
          <figcaption className="text-sm text-gray-400 text-center mt-2 italic">
            {(block as any).caption}
          </figcaption>
        )}
      </figure>
    );
  }
  if (block.type === "video" && (block as any).url) {
    return (
      <figure className="my-6">
        <video
          src={(block as any).url}
          controls
          className="w-full rounded-lg"
        />
        {(block as any).caption && (
          <figcaption className="text-sm text-gray-400 text-center mt-2 italic">
            {(block as any).caption}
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
        {(block as any).content}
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
  block: StoryBlock;
  number: number;
}) => (
  <div className="bg-white rounded-lg p-4 border border-gray-100 flex gap-3 items-start">
    <div
      className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
      style={{ background: "#19747E" }}
    >
      <span className="text-white text-xs font-medium">{number}</span>
    </div>
    <div>
      <p className="text-sm font-medium text-gray-800 mb-1">{(block as any).title}</p>
      <p className="text-xs text-gray-500 leading-relaxed">{(block as any).description}</p>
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
  onClose,
}: PreviewProps) => {
  const colors = STORY_TYPE_COLORS[story_type] || STORY_TYPE_COLORS.other;
  const typeLabel = STORY_TYPE_LABELS[story_type] || "Story";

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
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X size={20} />
            </button>
            <span className="text-sm font-medium text-gray-700">Story Preview</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
              Draft
            </span>
          </div>
          <p className="text-xs text-gray-400">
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
                <span className="text-5xl opacity-30">{typeLabel.split(" ")[0]}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-black/30" />

            {hasSidebar && (
              <div className="absolute bottom-0 left-0 right-0 px-6 py-5 bg-gradient-to-t from-black/60 to-transparent">
                <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full mb-2 ${colors.badge}`}>
                  {typeLabel}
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
                <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full mb-4 ${colors.badge}`}>
                  {typeLabel}
                </span>
                <h1 className="text-2xl font-bold text-gray-900 mb-5 leading-tight">
                  {title || "Untitled story"}
                </h1>
              </>
            )}

            {/* Artist byline */}
            <div className="flex items-center gap-3 mb-6 pb-6 border-b border-gray-100">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: colors.accent }}
              >
                <span className="text-white text-xs font-medium">
                  {getInitials(artistName)}
                </span>
              </div>
              <div>
                <p className="text-sm font-medium" style={{ color: colors.accent }}>
                  {artistName}
                </p>
                {storeName && (
                  <p className="text-xs text-gray-400">{storeName}</p>
                )}
              </div>
            </div>

            {/* Pull quote */}
            {summary && (
              <blockquote
                className="border-l-4 pl-4 italic text-base text-gray-600 leading-relaxed mb-6"
                style={{ borderColor: colors.accent, borderRadius: 0 }}
              >
                {summary}
              </blockquote>
            )}

            {blocks.length === 0 && (
              <div className="py-12 text-center text-gray-300 border-2 border-dashed border-gray-100 rounded-lg">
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
                      accentColor={colors.accent}
                    />
                  ))}
                </div>

                {/* Sidebar — 2/5 */}
                <div className="col-span-2 space-y-4">
                  {stepBlocks.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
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
                    accentColor={colors.accent}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="py-8 text-center border-t border-gray-100">
            <p className="text-sm text-gray-400 mb-1">A story by</p>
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
