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
  if (block.type === "image" && (block as any).url) {
    const b = block as any;
    return (
      <figure className="my-6">
        <img src={b.url} alt={b.caption || ""} className="w-full rounded-lg object-cover" />
        {b.caption && (
          <figcaption className="text-sm text-gray-600 text-center mt-2 italic">{b.caption}</figcaption>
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
