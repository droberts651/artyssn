import { StoryBlock, TextBlock, StepBlock, QuoteBlock } from "@/components/StoryBlockEditor";

interface Props {
  block: StoryBlock;
  accentColor?: string;
}

const StoryBlockRenderer = ({ block, accentColor = "#4A90A4" }: Props) => {
  if (block.type === "text") {
    return (
      <p className="text-gray-700 leading-relaxed text-base whitespace-pre-wrap mb-5">
        {(block as TextBlock).content}
      </p>
    );
  }
  if (block.type === "image" && block.url) {
    const b = block;
    const layout = b.layout || "full";
    // Build the CSS aspect-ratio string from "W:H" → "W / H" (browser-native format).
    const cropStyle = b.cropRatio
      ? { aspectRatio: b.cropRatio.replace(":", " / ") }
      : undefined;
    // When a crop is active the image must fill the constrained box; otherwise natural height.
    const imgClass = `w-full${b.cropRatio ? " h-full object-cover" : ""}`;

    const CroppedImage = () => (
      <div className="overflow-hidden rounded-lg" style={cropStyle}>
        <img src={b.url} alt={b.caption || ""} className={imgClass} />
      </div>
    );

    // Contained — narrower centered image, good for portrait/detail shots
    if (layout === "contained") {
      return (
        <figure
          className={`my-6 mx-auto ${!b.widthPct ? "max-w-lg" : ""}`}
          style={b.widthPct ? { maxWidth: `${b.widthPct}%` } : undefined}
        >
          <CroppedImage />
          {b.caption && (
            <figcaption className="text-[18px] text-gray-600 text-center mt-2 italic">{b.caption}</figcaption>
          )}
        </figure>
      );
    }

    // Image left, text right (stacks vertically below sm)
    if (layout === "left") {
      return (
        <div className="my-6 flex flex-col sm:flex-row gap-5 items-start">
          <figure
            className={`flex-shrink-0 ${!b.widthPct ? "sm:w-2/5" : ""}`}
            style={b.widthPct ? { flexBasis: `${b.widthPct}%` } : undefined}
          >
            <CroppedImage />
            {b.caption && (
              <figcaption className="text-[18px] text-gray-500 text-center mt-1.5 italic">{b.caption}</figcaption>
            )}
          </figure>
          {b.sideText && (
            <div className="flex-1">
              <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{b.sideText}</p>
            </div>
          )}
        </div>
      );
    }

    // Image right, text left (stacks vertically below sm)
    if (layout === "right") {
      return (
        <div className="my-6 flex flex-col sm:flex-row-reverse gap-5 items-start">
          <figure
            className={`flex-shrink-0 ${!b.widthPct ? "sm:w-2/5" : ""}`}
            style={b.widthPct ? { flexBasis: `${b.widthPct}%` } : undefined}
          >
            <CroppedImage />
            {b.caption && (
              <figcaption className="text-[18px] text-gray-500 text-center mt-1.5 italic">{b.caption}</figcaption>
            )}
          </figure>
          {b.sideText && (
            <div className="flex-1">
              <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{b.sideText}</p>
            </div>
          )}
        </div>
      );
    }

    // Full width — default/fallback for existing blocks with no layout field
    return (
      <figure className="my-6">
        <CroppedImage />
        {b.caption && (
          <figcaption className="text-[18px] text-gray-600 text-center mt-2 italic">{b.caption}</figcaption>
        )}
      </figure>
    );
  }
  if (block.type === "video" && (block as any).url) {
    const b = block as any;
    return (
      <figure className="my-6">
        <video src={b.url} controls className="w-full rounded-lg" />
        {b.caption && (
          <figcaption className="text-sm text-gray-600 text-center mt-2 italic">{b.caption}</figcaption>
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
        {(block as QuoteBlock).content}
      </blockquote>
    );
  }
  if (block.type === "step") {
    const b = block as StepBlock;
    return (
      <div className="my-4 pl-4 border-l-2" style={{ borderColor: accentColor }}>
        <p className="text-sm font-semibold text-gray-800 mb-1">{b.title}</p>
        {b.description && <p className="text-sm text-gray-600">{b.description}</p>}
        {b.imageUrl && (
          <img src={b.imageUrl} alt="" className="mt-3 w-full max-w-sm rounded-lg object-cover" />
        )}
        {b.videoUrl && (
          <video src={b.videoUrl} controls className="mt-3 w-full max-w-sm rounded-lg" />
        )}
      </div>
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

export default StoryBlockRenderer;
