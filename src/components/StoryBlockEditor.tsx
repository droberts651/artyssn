import { useState, useRef, useEffect } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X, Image, Film, Type, Quote, ListOrdered } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { compressImage, convertHeicToJpeg } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
import { toast } from "@/hooks/use-toast";
import ImageEditor from "@/components/ImageEditor";
import VideoTrimmer from "@/components/VideoTrimmer";
import StoryBlockRenderer from "@/components/StoryBlockRenderer";

export const MAX_STORY_VIDEOS = 3;
const STORY_VIDEO_MAX_SECONDS = 30;
const STEP_VIDEO_MAX_SECONDS = 10;
// ffmpeg.wasm loads the whole file into browser memory to trim it — this gate exists
// so a huge source file can't hang the tab, mirroring the listing video upload gate.
const STORY_VIDEO_SOURCE_MAX_BYTES = 50 * 1024 * 1024;

// Block types
export type TextBlock = {
  id: string;
  type: "text";
  content: string;
};

export type ImageBlock = {
  id: string;
  type: "image";
  url: string;
  caption: string;
  layout: "full" | "contained" | "left" | "right";
  sideText: string; // used when layout is "left" or "right"
  widthPct?: number;       // left/right: flex-basis %; contained: max-width %; full: ignored
  cropRatio?: string | null; // "1:1" | "4:3" | "3:4" | "16:9" | "9:16" | null = natural
};

export type VideoBlock = {
  id: string;
  type: "video";
  url: string;
  caption: string;
};

export type StepBlock = {
  id: string;
  type: "step";
  title: string;
  description: string;
  videoUrl?: string | null;
  imageUrl?: string | null;
};

export type QuoteBlock = {
  id: string;
  type: "quote";
  content: string;
};

export type DividerBlock = {
  id: string;
  type: "divider";
};

export type StoryBlock =
  | TextBlock
  | ImageBlock
  | VideoBlock
  | StepBlock
  | QuoteBlock
  | DividerBlock;

const generateId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// Individual block components
const TextBlockEditor = ({
  block,
  onChange,
}: {
  block: TextBlock;
  onChange: (b: TextBlock) => void;
}) => (
  <textarea
    value={block.content}
    onChange={(e) => onChange({ ...block, content: e.target.value })}
    placeholder="Write your story here..."
    className="w-full p-3 text-sm leading-relaxed border-none bg-transparent resize-none min-h-24 focus:outline-none text-gray-700"
    style={{ fontFamily: "inherit" }}
  />
);

const IMAGE_LAYOUT_OPTIONS = [
  { value: "full",      label: "Full width",  icon: "▬" },
  { value: "contained", label: "Centered",    icon: "▭" },
  { value: "left",      label: "Image left",  icon: "▤" },
  { value: "right",     label: "Image right", icon: "▧" },
] as const;

const CROP_RATIOS = [
  { value: null,   label: "Natural" },
  { value: "1:1",  label: "1 : 1"  },
  { value: "4:3",  label: "4 : 3"  },
  { value: "3:4",  label: "3 : 4"  },
  { value: "16:9", label: "16 : 9" },
  { value: "9:16", label: "9 : 16" },
] as const;

const ImageBlockEditor = ({
  block,
  onChange,
  onSelect,
  isUploading,
}: {
  block: ImageBlock;
  onChange: (b: ImageBlock) => void;
  onSelect: (file: File, blockId: string) => void;
  onUpload: (file: File, blockId: string, type: "image") => Promise<void>;
  isUploading?: boolean;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [orientation, setOrientation] = useState<"landscape" | "portrait" | null>(null);

  // Normalise fields missing on blocks saved before layout was added.
  const normalisedBlock: ImageBlock = {
    ...block,
    layout: block.layout || "full",
    sideText: block.sideText || "",
  };

  // Detect orientation when the uploaded image URL changes. Prefer the thumbnail
  // <img> already rendered below — it's already loaded by the browser, so reading
  // its naturalWidth/naturalHeight avoids a second network request and sidesteps
  // any cross-origin quirks with loading a fresh Image() against Supabase Storage.
  // Falls back to a fresh Image() load (below) if the thumbnail isn't ready yet.
  useEffect(() => {
    if (!normalisedBlock.url) { setOrientation(null); return; }

    if (imgRef.current && imgRef.current.naturalWidth > 0) {
      setOrientation(imgRef.current.naturalWidth >= imgRef.current.naturalHeight ? "landscape" : "portrait");
      return;
    }

    // Uses window.Image explicitly since `Image` in this file's scope is the lucide-react icon.
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (img.naturalWidth > 0) {
        setOrientation(img.naturalWidth >= img.naturalHeight ? "landscape" : "portrait");
      }
    };
    img.src = normalisedBlock.url;
  }, [normalisedBlock.url]);

  return (
    <div className="p-3 flex gap-3 items-start">
      <div
        className="w-32 rounded-lg border border-gray-200 bg-gray-50 flex-shrink-0 flex items-center justify-center cursor-pointer overflow-hidden hover:border-[#4A90A4] transition-colors"
        style={{ aspectRatio: normalisedBlock.cropRatio ? normalisedBlock.cropRatio.replace(":", " / ") : "4 / 3" }}
        onClick={() => inputRef.current?.click()}
      >
        {normalisedBlock.url ? (
          <img
            ref={imgRef}
            src={normalisedBlock.url}
            alt="block"
            className="w-full h-full object-cover"
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el.naturalWidth > 0) {
                setOrientation(el.naturalWidth >= el.naturalHeight ? "landscape" : "portrait");
              }
            }}
          />
        ) : (
          <div className="text-center">
            <Image size={20} className="text-gray-300 mx-auto mb-1" />
            <p className="text-xs text-gray-600">{isUploading ? "Uploading..." : "Upload photo"}</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              onSelect(e.target.files[0], block.id);
              e.target.value = "";
            }
          }}
        />
      </div>
      <div className="flex-1 space-y-2">
        <input
          value={normalisedBlock.caption}
          onChange={(e) => onChange({ ...normalisedBlock, caption: e.target.value })}
          placeholder="Caption (optional)"
          className="w-full text-sm px-3 py-2 rounded-md border border-gray-200 bg-gray-50 focus:outline-none focus:border-[#4A90A4]"
        />

        {normalisedBlock.url && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-600">Layout</p>
            <div className="flex gap-2 flex-wrap">
              {IMAGE_LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...normalisedBlock, layout: opt.value })}
                  className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${
                    normalisedBlock.layout === opt.value
                      ? "border-[#4A90A4] bg-[#EEF5F8] text-[#1A4A5C]"
                      : "border-gray-200 text-gray-500 hover:border-gray-300"
                  }`}
                >
                  <span className="text-[10px]">{opt.icon}</span>
                  {opt.label}
                </button>
              ))}
            </div>

            {(normalisedBlock.layout === "left" || normalisedBlock.layout === "right") && (
              <div className="space-y-1.5">
                <textarea
                  value={normalisedBlock.sideText}
                  onChange={(e) => onChange({ ...normalisedBlock, sideText: e.target.value })}
                  placeholder="Text that appears beside this image..."
                  className="w-full text-sm px-3 py-2 rounded-md border border-gray-200 bg-gray-50 focus:outline-none focus:border-[#4A90A4] resize-none"
                  rows={6}
                />
                {(() => {
                  // Rendered at the same sm:w-2/5 width, a portrait image is taller than a
                  // landscape one, so it needs more side text to fill its height. Default to
                  // landscape ranges until orientation is detected (or if detection fails).
                  const len      = normalisedBlock.sideText.length;
                  const ideal    = orientation === "portrait" ? 1500 : 600;
                  const idealMax = orientation === "portrait" ? 2000 : 900;
                  const tooShort = orientation === "portrait" ? 800  : 300;
                  const tooClose = orientation === "portrait" ? 1200 : 450;
                  const orientationLabel = orientation === "portrait" ? "portrait" : "landscape";

                  const guidance =
                    len === 0       ? { label: `Tip: ~${ideal}–${idealMax} characters fills a typical ${orientationLabel} image`, color: "text-gray-400" } :
                    len < tooShort  ? { label: "Too short — text won't fill the image height", color: "text-amber-500" } :
                    len < tooClose  ? { label: "Getting there — add a bit more for a balanced look", color: "text-amber-500" } :
                    len <= idealMax ? { label: `Good length for a ${orientationLabel} image ✓`, color: "text-emerald-600" } :
                                      { label: "Getting long — may overflow below the image", color: "text-amber-500" };

                  return (
                    <div className="flex items-center justify-between text-xs">
                      <span className={guidance.color}>{guidance.label}</span>
                      <span className={`font-mono ${len > idealMax ? "text-amber-500" : "text-gray-400"}`}>
                        {len}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Crop ratio */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">Crop</p>
              <div className="flex gap-1.5 flex-wrap">
                {CROP_RATIOS.map((r) => (
                  <button
                    key={r.value ?? "natural"}
                    type="button"
                    onClick={() => onChange({ ...normalisedBlock, cropRatio: r.value })}
                    className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                      (normalisedBlock.cropRatio ?? null) === r.value
                        ? "border-[#4A90A4] bg-[#EEF5F8] text-[#1A4A5C]"
                        : "border-gray-200 text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Width control: left/right = flex-basis; contained = max-width; full = n/a */}
            {normalisedBlock.layout !== "full" && (
              <div className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <p className="text-xs font-medium text-gray-600">
                    {normalisedBlock.layout === "contained" ? "Max width" : "Image width"}
                  </p>
                  <span className="text-xs font-mono text-[#4A90A4]">
                    {normalisedBlock.widthPct ?? (normalisedBlock.layout === "contained" ? 60 : 40)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={normalisedBlock.layout === "contained" ? 90 : 65}
                  step={5}
                  value={normalisedBlock.widthPct ?? (normalisedBlock.layout === "contained" ? 60 : 40)}
                  onChange={(e) => onChange({ ...normalisedBlock, widthPct: Number(e.target.value) })}
                  className="w-full accent-[#4A90A4]"
                />
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>Narrow</span>
                  <span>Wide</span>
                </div>

                {/* Live preview — same renderer the public story page uses, so this
                    reflects the real effect of the width change, not an approximation.
                    Boxed and capped well under the real content column width since this
                    sits in a narrow editor sidebar, not the full page. */}
                <div className="pt-1">
                  <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-1">Preview</p>
                  <div className="border border-gray-200 rounded-lg bg-white p-3 max-w-md overflow-hidden">
                    <StoryBlockRenderer block={normalisedBlock} />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <p className="text-xs text-gray-600">
          {normalisedBlock.layout === "full" && "Renders full-width on the story page with caption below."}
          {normalisedBlock.layout === "contained" && "Renders as a narrower, centered image."}
          {normalisedBlock.layout === "left" && "Image on the left, side text on the right."}
          {normalisedBlock.layout === "right" && "Image on the right, side text on the left."}
        </p>
      </div>
    </div>
  );
};

const VideoBlockEditor = ({
  block,
  onChange,
  onSelect,
  isUploading,
}: {
  block: VideoBlock;
  onChange: (b: VideoBlock) => void;
  onSelect: (file: File, blockId: string) => void;
  isUploading?: boolean;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="p-3 flex gap-3 items-start">
      <div
        className="w-32 h-24 rounded-lg border border-gray-200 bg-gray-50 flex-shrink-0 flex items-center justify-center cursor-pointer overflow-hidden hover:border-[#4A90A4] transition-colors"
        onClick={() => inputRef.current?.click()}
      >
        {block.url ? (
          <video src={block.url} className="w-full h-full object-cover" />
        ) : (
          <div className="text-center">
            <Film size={20} className="text-gray-300 mx-auto mb-1" />
            <p className="text-xs text-gray-600">{isUploading ? "Uploading..." : "Upload video"}</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              onSelect(e.target.files[0], block.id);
              e.target.value = "";
            }
          }}
        />
      </div>
      <div className="flex-1 space-y-2">
        <input
          value={block.caption}
          onChange={(e) => onChange({ ...block, caption: e.target.value })}
          placeholder="Caption (optional)"
          className="w-full text-sm px-3 py-2 rounded-md border border-gray-200 bg-gray-50 focus:outline-none focus:border-[#4A90A4]"
        />
        <p className="text-xs text-gray-600">
          Max {STORY_VIDEO_MAX_SECONDS} seconds. A trim tool opens once the video loads — you can adjust or mute the audio there too. Renders inline on the story page.
        </p>
      </div>
    </div>
  );
};

const StepBlockEditor = ({
  block,
  index,
  onChange,
  onSelectVideo,
  onSelectImage,
  isUploading,
}: {
  block: StepBlock;
  index: number;
  onChange: (b: StepBlock) => void;
  onSelectVideo: (file: File, blockId: string) => void;
  onSelectImage: (file: File, blockId: string) => void;
  isUploading?: boolean;
}) => {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="p-3 flex gap-3 items-start">
      <div className="w-7 h-7 rounded-full bg-[#4A90A4] flex items-center justify-center flex-shrink-0 mt-1">
        <span className="text-white text-xs font-medium">{index + 1}</span>
      </div>
      <div className="flex-1 space-y-2">
        <input
          value={block.title}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder="Step title"
          className="w-full text-sm font-medium px-3 py-2 rounded-md border border-gray-200 bg-gray-50 focus:outline-none focus:border-[#4A90A4]"
        />
        <textarea
          value={block.description}
          onChange={(e) => onChange({ ...block, description: e.target.value })}
          placeholder="Step description..."
          className="w-full text-sm px-3 py-2 rounded-md border border-gray-200 bg-gray-50 resize-none min-h-16 focus:outline-none focus:border-[#4A90A4]"
          style={{ fontFamily: "inherit" }}
        />
        {block.imageUrl ? (
          <div className="relative w-32 h-20 rounded-lg overflow-hidden border border-gray-200 group">
            <img src={block.imageUrl} alt="" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => onChange({ ...block, imageUrl: null })}
              className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X size={10} className="text-white" />
            </button>
          </div>
        ) : block.videoUrl ? (
          <div className="relative w-32 h-20 rounded-lg overflow-hidden border border-gray-200 group">
            <video src={block.videoUrl} className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => onChange({ ...block, videoUrl: null })}
              className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X size={10} className="text-white" />
            </button>
          </div>
        ) : (
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={isUploading}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-dashed border-gray-300 text-gray-500 hover:border-[#4A90A4] hover:text-[#4A90A4] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Image size={12} />
              {isUploading ? "Uploading…" : "+ Attach image"}
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              disabled={isUploading}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-dashed border-gray-300 text-gray-500 hover:border-[#4A90A4] hover:text-[#4A90A4] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Film size={12} />
              {isUploading ? "Uploading…" : "+ Attach video (max 10 s)"}
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  onSelectImage(e.target.files[0], block.id);
                  e.target.value = "";
                }
              }}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  onSelectVideo(e.target.files[0], block.id);
                  e.target.value = "";
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

const QuoteBlockEditor = ({
  block,
  onChange,
}: {
  block: QuoteBlock;
  onChange: (b: QuoteBlock) => void;
}) => (
  <div className="mx-3 my-2 pl-3 border-l-2 border-[#4A90A4]">
    <textarea
      value={block.content}
      onChange={(e) => onChange({ ...block, content: e.target.value })}
      placeholder="A memorable line from your story..."
      className="w-full text-sm italic leading-relaxed border-none bg-transparent resize-none min-h-14 focus:outline-none text-gray-600"
      style={{ fontFamily: "Georgia, serif" }}
    />
  </div>
);

const DividerBlockEditor = () => (
  <div className="px-3 py-4 flex items-center gap-3">
    <div className="flex-1 h-px bg-gray-200" />
    <span className="text-xs text-gray-600">section break</span>
    <div className="flex-1 h-px bg-gray-200" />
  </div>
);

// Block type labels and icons
const BLOCK_TYPES = [
  { type: "text",    label: "Text",       icon: Type },
  { type: "image",   label: "Image",      icon: Image },
  { type: "video",   label: "Video",      icon: Film },
  { type: "step",    label: "Step",       icon: ListOrdered },
  { type: "quote",   label: "Pull quote", icon: Quote },
  { type: "divider", label: "Divider",    icon: null },
] as const;

const BLOCK_TYPE_LABELS: Record<string, string> = {
  text:    "Text",
  image:   "Image",
  video:   "Video",
  step:    "Step",
  quote:   "Pull quote",
  divider: "Divider",
};

// Sortable block wrapper
const SortableBlock = ({
  block,
  stepIndex,
  onChange,
  onRemove,
  onSelect,
  onSelectVideo,
  onSelectImage,
  onUpload,
  isUploading,
}: {
  block: StoryBlock;
  stepIndex: number;
  onChange: (b: StoryBlock) => void;
  onRemove: (id: string) => void;
  onSelect: (file: File, blockId: string) => void;
  onSelectVideo: (file: File, blockId: string) => void;
  onSelectImage: (file: File, blockId: string) => void;
  onUpload: (file: File, blockId: string, type: "image" | "video") => Promise<void>;
  isUploading?: boolean;
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-white border border-gray-200 rounded-lg overflow-hidden"
    >
      {/* Block header */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-gray-600 hover:text-gray-500"
          >
            <GripVertical size={14} />
          </div>
          <span className="text-xs font-medium text-gray-600 uppercase tracking-wider">
            {BLOCK_TYPE_LABELS[block.type]}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onRemove(block.id)}
          className="text-gray-600 hover:text-red-400 transition-colors"
        >
          <X size={14} />
        </button>
      </div>

      {/* Block content */}
      {block.type === "text" && (
        <TextBlockEditor block={block} onChange={onChange as (b: TextBlock) => void} />
      )}
      {block.type === "image" && (
        <ImageBlockEditor
          block={block}
          onChange={onChange as (b: ImageBlock) => void}
          onSelect={onSelect}
          onUpload={onUpload}
          isUploading={isUploading}
        />
      )}
      {block.type === "video" && (
        <VideoBlockEditor
          block={block}
          onChange={onChange as (b: VideoBlock) => void}
          onSelect={onSelectVideo}
          isUploading={isUploading}
        />
      )}
      {block.type === "step" && (
        <StepBlockEditor
          block={block}
          index={stepIndex}
          onChange={onChange as (b: StepBlock) => void}
          onSelectVideo={onSelectVideo}
          onSelectImage={onSelectImage}
          isUploading={isUploading}
        />
      )}
      {block.type === "quote" && (
        <QuoteBlockEditor
          block={block}
          onChange={onChange as (b: QuoteBlock) => void}
        />
      )}
      {block.type === "divider" && <DividerBlockEditor />}
    </div>
  );
};

// Main editor component
const StoryBlockEditor = ({
  blocks,
  onChange,
}: {
  blocks: StoryBlock[];
  onChange: (blocks: StoryBlock[]) => void;
}) => {
  const { user } = useAuthStore();
  const [uploadingIds, setUploadingIds] = useState<Set<string>>(new Set());
  const [pendingEditItem, setPendingEditItem] = useState<{
    id: string;
    file: File;
    preview: string;
    blockId: string;
  } | null>(null);
  const [pendingVideoItem, setPendingVideoItem] = useState<{
    file: File;
    blockId: string;
    maxSeconds: number;
    isStep: boolean;
  } | null>(null);

  const videoBlockCount = blocks.filter((b) => b.type === "video").length;

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = blocks.findIndex((b) => b.id === active.id);
      const newIndex = blocks.findIndex((b) => b.id === over.id);
      onChange(arrayMove(blocks, oldIndex, newIndex));
    }
  };

  const addBlock = (type: StoryBlock["type"]) => {
    const id = generateId();
    let newBlock: StoryBlock;

    switch (type) {
      case "text":
        newBlock = { id, type: "text", content: "" };
        break;
      case "image":
        newBlock = { id, type: "image", url: "", caption: "", layout: "full", sideText: "" };
        break;
      case "video":
        newBlock = { id, type: "video", url: "", caption: "" };
        break;
      case "step":
        newBlock = { id, type: "step", title: "", description: "", videoUrl: null };
        break;
      case "quote":
        newBlock = { id, type: "quote", content: "" };
        break;
      case "divider":
        newBlock = { id, type: "divider" };
        break;
      default:
        return;
    }

    onChange([...blocks, newBlock]);
  };

  const updateBlock = (updated: StoryBlock) => {
    onChange(blocks.map((b) => (b.id === updated.id ? updated : b)));
  };

  const removeBlock = (id: string) => {
    onChange(blocks.filter((b) => b.id !== id));
  };

  const handleUpload = async (
    file: File,
    blockId: string,
    type: "image" | "video"
  ) => {
    if (!user) return;
    setUploadingIds((prev) => new Set(prev).add(blockId));

    try {
      if (type === "image") file = await compressImage(file, { maxWidth: 1200 });
      const ext = file.name.split(".").pop();
      const folder = type === "image" ? "story-images" : "story-videos";
      const fileName = `${folder}/${user.id}/${Date.now()}.${ext}`;

      const { error } = await supabase.storage
        .from("item-media")
        .upload(fileName, file, { upsert: false });

      if (error) throw new Error(error.message);

      const { data } = supabase.storage
        .from("item-media")
        .getPublicUrl(fileName);

      onChange(
        blocks.map((b) => {
          if (b.id !== blockId) return b;
          if (b.type === "step") {
            return type === "video"
              ? { ...b, videoUrl: data.publicUrl }
              : { ...b, imageUrl: data.publicUrl };
          }
          return { ...b, url: data.publicUrl };
        })
      );

      toast({ title: `${type === "image" ? "Image" : "Video"} uploaded!` });
    } catch (err) {
      toast({
        title: "Upload failed",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setUploadingIds((prev) => {
        const next = new Set(prev);
        next.delete(blockId);
        return next;
      });
    }
  };

  // Convert HEIC before it ever reaches the editor canvas, which can't decode it.
  const handleImageSelect = (file: File, blockId: string) => {
    convertHeicToJpeg(file)
      .then((converted) => {
        setPendingEditItem({
          id: `block-img-${blockId}`,
          file: converted,
          preview: URL.createObjectURL(converted),
          blockId,
        });
      })
      .catch((err) => {
        toast({ title: "Could not load image", description: getErrorMessage(err), variant: "destructive" });
      });
  };

  const handleVideoSelect = (file: File, blockId: string) => {
    if (file.size > STORY_VIDEO_SOURCE_MAX_BYTES) {
      toast({
        title: "Video too large",
        description: "Source video must be under 50 MB. Trim it in your camera app first, or export at a lower resolution.",
        variant: "destructive",
      });
      return;
    }
    const isStep = blocks.find((b) => b.id === blockId)?.type === "step";
    const maxSeconds = isStep ? STEP_VIDEO_MAX_SECONDS : STORY_VIDEO_MAX_SECONDS;
    setPendingVideoItem({ file, blockId, maxSeconds, isStep });
  };

  const handleVideoTrimConfirm = async (processed: File) => {
    if (!pendingVideoItem) return;
    const { blockId } = pendingVideoItem;
    setPendingVideoItem(null);
    await handleUpload(processed, blockId, "video");
  };

  const handleVideoTrimCancel = () => {
    setPendingVideoItem(null);
  };

  const handleEditorApply = async (updated: { id: string; file: File; preview: string }) => {
    if (!pendingEditItem) return;
    const blockId = pendingEditItem.blockId;
    URL.revokeObjectURL(pendingEditItem.preview);
    setPendingEditItem(null);
    await handleUpload(updated.file, blockId, "image");
  };

  const handleEditorClose = () => {
    if (pendingEditItem) URL.revokeObjectURL(pendingEditItem.preview);
    setPendingEditItem(null);
  };

  // Count steps for numbering
  const stepCounts: Record<string, number> = {};
  let stepCounter = 0;
  blocks.forEach((b) => {
    if (b.type === "step") {
      stepCounts[b.id] = stepCounter++;
    }
  });

  return (
    <div className="space-y-3">
      {/* Block list */}
      {blocks.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={blocks.map((b) => b.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {blocks.map((block) => (
                <SortableBlock
                  key={block.id}
                  block={block}
                  stepIndex={stepCounts[block.id] ?? 0}
                  onChange={updateBlock}
                  onRemove={removeBlock}
                  onSelect={handleImageSelect}
                  onSelectVideo={handleVideoSelect}
                  onSelectImage={handleImageSelect}
                  onUpload={handleUpload}
                  isUploading={uploadingIds.has(block.id)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Add block toolbar */}
      <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 bg-gray-50">
        <p className="text-xs text-gray-600 uppercase tracking-wider text-center mb-3">
          Add a block
        </p>
        <div className="flex flex-wrap gap-2 justify-center">
          {BLOCK_TYPES.map(({ type, label, icon: Icon }) => {
            const videoLimitReached = type === "video" && videoBlockCount >= MAX_STORY_VIDEOS;
            return (
              <button
                key={type}
                type="button"
                onClick={() => !videoLimitReached && addBlock(type)}
                disabled={videoLimitReached}
                title={videoLimitReached ? `Max ${MAX_STORY_VIDEOS} videos per story` : undefined}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-white border border-gray-200 text-gray-600 hover:border-[#4A90A4] hover:text-[#4A90A4] transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-gray-200 disabled:hover:text-gray-600"
              >
                {Icon && <Icon size={13} />}
                + {label}
              </button>
            );
          })}
        </div>
      </div>

      {uploadingIds.size > 0 && (
        <p className="text-xs text-[#4A90A4] text-center animate-pulse">
          Uploading media...
        </p>
      )}

      <ImageEditor
        image={pendingEditItem ? {
          id: pendingEditItem.id,
          file: pendingEditItem.file,
          preview: pendingEditItem.preview,
        } : null}
        open={!!pendingEditItem}
        onClose={handleEditorClose}
        onApply={handleEditorApply}
      />

      {pendingVideoItem && (
        <VideoTrimmer
          file={pendingVideoItem.file}
          maxSeconds={pendingVideoItem.maxSeconds}
          stripAudio={pendingVideoItem.isStep}
          onConfirm={handleVideoTrimConfirm}
          onCancel={handleVideoTrimCancel}
        />
      )}
    </div>
  );
};

export default StoryBlockEditor;

