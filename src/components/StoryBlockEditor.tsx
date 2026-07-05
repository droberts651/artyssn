import { useState, useRef } from "react";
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
import { compressImage } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
import { toast } from "@/hooks/use-toast";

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

const ImageBlockEditor = ({
  block,
  onChange,
  onUpload,
}: {
  block: ImageBlock;
  onChange: (b: ImageBlock) => void;
  onUpload: (file: File, blockId: string, type: "image") => Promise<void>;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="p-3 flex gap-3 items-start">
      <div
        className="w-32 h-24 rounded-lg border border-gray-200 bg-gray-50 flex-shrink-0 flex items-center justify-center cursor-pointer overflow-hidden hover:border-[#4A90A4] transition-colors"
        onClick={() => inputRef.current?.click()}
      >
        {block.url ? (
          <img src={block.url} alt="block" className="w-full h-full object-cover" />
        ) : (
          <div className="text-center">
            <Image size={20} className="text-gray-300 mx-auto mb-1" />
            <p className="text-xs text-gray-600">Upload photo</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              onUpload(e.target.files[0], block.id, "image");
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
          Renders full-width on the story page with caption below.
        </p>
      </div>
    </div>
  );
};

const VideoBlockEditor = ({
  block,
  onChange,
  onUpload,
}: {
  block: VideoBlock;
  onChange: (b: VideoBlock) => void;
  onUpload: (file: File, blockId: string, type: "video") => Promise<void>;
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
            <p className="text-xs text-gray-600">Upload video</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              onUpload(e.target.files[0], block.id, "video");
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
          Max 30 seconds, 20MB. Renders inline on the story page.
        </p>
      </div>
    </div>
  );
};

const StepBlockEditor = ({
  block,
  index,
  onChange,
}: {
  block: StepBlock;
  index: number;
  onChange: (b: StepBlock) => void;
}) => (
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
    </div>
  </div>
);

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
  onUpload,
}: {
  block: StoryBlock;
  stepIndex: number;
  onChange: (b: StoryBlock) => void;
  onRemove: (id: string) => void;
  onUpload: (file: File, blockId: string, type: "image" | "video") => Promise<void>;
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
          onUpload={onUpload}
        />
      )}
      {block.type === "video" && (
        <VideoBlockEditor
          block={block}
          onChange={onChange as (b: VideoBlock) => void}
          onUpload={onUpload}
        />
      )}
      {block.type === "step" && (
        <StepBlockEditor
          block={block}
          index={stepIndex}
          onChange={onChange as (b: StepBlock) => void}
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
        newBlock = { id, type: "image", url: "", caption: "" };
        break;
      case "video":
        newBlock = { id, type: "video", url: "", caption: "" };
        break;
      case "step":
        newBlock = { id, type: "step", title: "", description: "" };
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
        blocks.map((b) =>
          b.id === blockId ? { ...b, url: data.publicUrl } : b
        )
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
                  onUpload={handleUpload}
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
          {BLOCK_TYPES.map(({ type, label, icon: Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => addBlock(type)}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-white border border-gray-200 text-gray-600 hover:border-[#4A90A4] hover:text-[#4A90A4] transition-colors"
            >
              {Icon && <Icon size={13} />}
              + {label}
            </button>
          ))}
        </div>
      </div>

      {uploadingIds.size > 0 && (
        <p className="text-xs text-[#4A90A4] text-center animate-pulse">
          Uploading media...
        </p>
      )}
    </div>
  );
};

export default StoryBlockEditor;

