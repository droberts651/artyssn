import { useState, useEffect } from "react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { X, Image, Film, Loader2, GripVertical, Sparkles, BookOpen, Plus, Check, Pencil } from "lucide-react";
import ImageEditor from "@/components/ImageEditor";
import VideoTrimmer from "@/components/VideoTrimmer";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { compressImage } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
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
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const formSchema = z.object({
  title: z.string().min(3, { message: "Title must be at least 3 characters" }).max(100),
  description: z.string().min(10, { message: "Description must be at least 10 characters" }).max(1000),
  price: z.coerce.number().positive({ message: "Price must be a positive number" }),
  freeShipping: z.boolean(),
  weightOz: z.coerce.number().min(0.1, { message: "Weight must be greater than 0" }),
  lengthIn: z.coerce.number().min(0.1, { message: "Length must be greater than 0" }),
  widthIn: z.coerce.number().min(0.1, { message: "Width must be greater than 0" }),
  heightIn: z.coerce.number().min(0.1, { message: "Height must be greater than 0" }),
  quantity: z.coerce.number().int().positive(),
  category: z.string().min(1, { message: "Please select a category" }),
  tags: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const STARTER_CATEGORIES = [
  // Ceramics & Pottery
  "Ceramics & Pottery", "Functional Ware", "Ceramic Sculpture", "Ceramic Tiles", "Vessels", "Tableware",
  // Woodworking
  "Woodworking", "Wood Furniture", "Wood Carving", "Wood Utensils", "Turnery", "Cabinetry",
  // Textiles & Fiber Arts
  "Textiles & Fiber Arts", "Weaving", "Knitting", "Crochet", "Quilting", "Felting", "Embroidery",
  // Leatherworking
  "Leatherworking", "Leather Bags", "Belts", "Wallets", "Saddlery", "Leather Cases",
  // Jewelry & Metalsmithing
  "Jewelry & Metalsmithing", "Rings", "Necklaces", "Silverwork", "Brasswork", "Hand-Forged Adornment",
  // Blacksmithing & Ironwork
  "Blacksmithing & Ironwork", "Hand-Forged Tools", "Decorative Ironwork", "Knives", "Gates",
  // Glasswork
  "Glasswork", "Blown Glass", "Stained Glass", "Fused Glass", "Glass Beads",
  // Paper Goods & Book Arts
  "Paper Goods & Book Arts", "Handmade Paper", "Journals", "Prints", "Cards",
  // Painting & Illustration
  "Painting & Illustration", "Original Paintings", "Drawings", "Hand-Rendered Art",
  // Printmaking
  "Printmaking", "Screen Printing", "Linocut", "Etching", "Letterpress",
  // Sculpture & Carving
  "Sculpture & Carving", "Stone Sculpture", "Mixed Media Sculpture",
  // Soap, Candle & Fragrance
  "Soap, Candle & Fragrance Making", "Soaps", "Candles", "Incense", "Perfumes",
  // Fashion & Apparel
  "Fashion & Apparel", "Handmade Clothing", "Handmade Hats", "Scarves", "Bespoke Garments",
  // Home Décor
  "Home Décor", "Wall Hangings", "Baskets", "Pillows", "Decorative Objects",
  // Musical Instrument Making
  "Musical Instrument Making",
  // Toy & Doll Making
  "Toy & Doll Making", "Wooden Toys", "Plush Toys", "Collectible Dolls",
  // Natural Crafts
  "Natural Crafts", "Basketry", "Florals & Wreaths", "Bark Work",
  // Stationery & Calligraphy
  "Stationery & Calligraphy", "Hand Lettering", "Invitations", "Custom Paper Sets",
  // Mixed Media
  "Mixed Media & Contemporary Craft", "Assemblage", "Experimental Design",
];

const MAX_IMAGES = 10;

const STORY_TYPE_LABELS: Record<string, string> = {
  source:     "Source story",
  material:   "Material source",
  care:       "Care instructions",
  display:    "Display suggestions",
  process:    "⚙️ Process notes",
  collection: "Collection notes",
  other:      "Other",
};

const STORY_TYPE_COLORS: Record<string, string> = {
  source:     "bg-teal-50 text-teal-800",
  material:   "bg-amber-50 text-amber-800",
  care:       "bg-blue-50 text-blue-800",
  display:    "bg-green-50 text-green-800",
  process:    "bg-purple-50 text-purple-800",
  collection: "bg-pink-50 text-pink-800",
  other:      "bg-gray-50 text-gray-700",
};

type ArtistStory = {
  id: string;
  title: string;
  summary: string | null;
  story_type: string;
  is_published: boolean;
};

type ImageItem = {
  id: string;
  file: File;
  preview: string;
};

const SortableImage = ({
  image,
  index,
  onRemove,
  onEdit,
}: {
  image: ImageItem;
  index: number;
  onRemove: (id: string) => void;
  onEdit: (image: ImageItem) => void;
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: image.id });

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
      className="relative aspect-square rounded overflow-hidden border border-gray-200 bg-gray-50"
    >
      <img
        src={image.preview}
        alt={`Preview ${index}`}
        className="w-full h-full object-cover"
      />
      <div
        {...attributes}
        {...listeners}
        className="absolute top-1 left-1 bg-black/40 rounded p-0.5 cursor-grab active:cursor-grabbing text-white"
      >
        <GripVertical size={14} />
      </div>
      {index === 0 && (
        <div className="absolute bottom-0 left-0 right-0 bg-[#4A90A4] text-white text-xs text-center py-0.5">
          Cover
        </div>
      )}
      <div className="absolute top-1 right-1 flex gap-1">
        <button
          type="button"
          onClick={() => onEdit(image)}
          className="bg-white rounded-full p-0.5 shadow text-[#4A90A4] hover:text-[#4A90A4]/70"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          onClick={() => onRemove(image.id)}
          className="bg-white rounded-full p-0.5 shadow text-red-500 hover:text-red-700"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
};

const CreateItemForm = ({ onSuccess }: { onSuccess?: () => void }) => {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [video, setVideo] = useState<{ file: File; preview: string } | null>(null);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [editingImage, setEditingImage] = useState<ImageItem | null>(null);
  const [availableStories, setAvailableStories] = useState<ArtistStory[]>([]);
  const [attachedStoryIds, setAttachedStoryIds] = useState<Set<string>>(new Set());
  const [isLoadingStories, setIsLoadingStories] = useState(true);
  const [hasDraft, setHasDraft] = useState(false);
  const [categorySuggestions, setCategorySuggestions] = useState<string[]>(STARTER_CATEGORIES);
  const { user } = useAuthStore();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      price: 0,
      freeShipping: false,
      weightOz: 8,
      lengthIn: 12,
      widthIn: 9,
      heightIn: 4,
      quantity: 1,
      category: "",
      tags: "",
    },
  });

  useEffect(() => {
    const fetchStories = async () => {
      if (!user) return;
      const { data } = await supabase
        .from("artist_stories")
        .select("id, title, summary, story_type, is_published")
        .eq("artist_id", user.id)
        .order("created_at", { ascending: false });
      setAvailableStories(data || []);
      setIsLoadingStories(false);
    };
    fetchStories();
  }, [user]);

  useEffect(() => {
    const fetchCategories = async () => {
      if (!user) return;
      const { data } = await supabase
        .from("items")
        .select("category")
        .eq("artist_id", user.id)
        .not("category", "is", null);
      if (data && data.length > 0) {
        const existing = Array.from(new Set(data.map((r: any) => r.category).filter(Boolean)));
        const merged = Array.from(new Set([...existing, ...STARTER_CATEGORIES]));
        setCategorySuggestions(merged);
      }
    };
    fetchCategories();
  }, [user]);

  // Restore draft on mount
  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(`artyssn_draft_${user.id}`);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.title || draft.description) {
          form.reset({
            title: draft.title || "",
            description: draft.description || "",
            price: draft.price || 0,
            freeShipping: draft.freeShipping || false,
            weightOz: draft.weightOz || 8,
            lengthIn: draft.lengthIn || 12,
            widthIn: draft.widthIn || 9,
            heightIn: draft.heightIn || 4,
            quantity: draft.quantity || 1,
            category: draft.category || "",
            tags: draft.tags || "",
          });
          setHasDraft(true);
        }
      }
    } catch {}
  }, [user]);

  // Auto-save text fields to localStorage (1.5s debounce)
  const watchedValues = form.watch();
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      localStorage.setItem(`artyssn_draft_${user.id}`, JSON.stringify({
        ...watchedValues,
        savedAt: Date.now(),
      }));
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    watchedValues.title,
    watchedValues.description,
    watchedValues.price,
    watchedValues.weightOz,
    watchedValues.lengthIn,
    watchedValues.widthIn,
    watchedValues.heightIn,
    watchedValues.quantity,
    watchedValues.category,
    watchedValues.tags,
    user?.id,
  ]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const uploadFile = async (file: File, folder: string): Promise<string> => {
    if (folder === "images") file = await compressImage(file, { maxWidth: 1600 });
    const ext = file.name.split(".").pop();
    const fileName = `${folder}/${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage
      .from("item-media")
      .upload(fileName, file, { upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    const { data } = supabase.storage.from("item-media").getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setImages(prev => {
        const oldIndex = prev.findIndex(img => img.id === active.id);
        const newIndex = prev.findIndex(img => img.id === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  };

  const resizeImageToBase64 = (file: File, maxSize = 1024): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85).split(",")[1]);
      };
      img.onerror = reject;
      img.src = url;
    });
  };

  const handleAIAssist = async () => {
    if (images.length === 0) return;
    setIsAnalyzing(true);
    try {
      const base64 = await resizeImageToBase64(images[0].file);

      const { data, error } = await supabase.functions.invoke("ai-listing-assistant", {
        body: { imageBase64: base64, mimeType: "image/jpeg" },
      });

      if (error) {
        let msg = error.message;
        try {
          const body = await (error as any).context?.json?.();
          if (body?.error) msg = body.error;
        } catch {}
        throw new Error(msg);
      }

      if (data.title) form.setValue("title", data.title, { shouldValidate: true });
      if (data.description) form.setValue("description", data.description, { shouldValidate: true });
      if (data.category) form.setValue("category", data.category, { shouldValidate: true });
      if (data.tags) form.setValue("tags", data.tags, { shouldValidate: true });

      // Log AI usage for carbon tracking
      if (user) {
        supabase.from("ai_usage").insert({ artist_id: user.id, estimated_grams_co2: 2.0 }).then(() => {});
      }

      toast({
        title: "Listing details filled in!",
        description: "AI suggestions applied — review and edit before posting.",
      });
    } catch (err: any) {
      toast({
        title: "AI assist failed",
        description: getErrorMessage(err, "Could not analyze your image. Please fill in details manually."),
        variant: "destructive",
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const onSubmit = async (data: FormValues) => {
    if (!user) {
      toast({ title: "Not logged in", variant: "destructive" });
      return;
    }
    if (images.length === 0) {
      toast({ title: "Please add at least one image", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const imageUrls = await Promise.all(
        images.map(img => uploadFile(img.file, "images"))
      );

      let videoUrl: string | null = null;
      if (video) {
        videoUrl = await uploadFile(video.file, "videos");
      }

      const { data: newItem, error: itemError } = await supabase
        .from("items")
        .insert({
          artist_id: user.id,
          title: data.title,
          description: data.description,
          price: data.price,
          free_shipping: data.freeShipping,
          weight_oz: data.freeShipping ? null : data.weightOz,
          length_in: data.freeShipping ? null : data.lengthIn,
          width_in: data.freeShipping ? null : data.widthIn,
          height_in: data.freeShipping ? null : data.heightIn,
          quantity: data.quantity,
          category: data.category,
          tags: data.tags || null,
          image_url: imageUrls[0],
          status: "active",
        })
        .select()
        .single();

      if (itemError) throw new Error(itemError.message);

      const itemImages = imageUrls.map((url, index) => ({
        item_id: newItem.id,
        url,
        display_order: index,
        is_cover: index === 0,
      }));

      const { error: imagesError } = await supabase
        .from("item_images")
        .insert(itemImages);

      if (imagesError) throw new Error(imagesError.message);

      // Attach any selected stories
      if (attachedStoryIds.size > 0) {
        const storyInserts = Array.from(attachedStoryIds).map((storyId, index) => ({
          item_id: newItem.id,
          story_id: storyId,
          display_order: index,
        }));
        await supabase.from("item_stories").insert(storyInserts);
      }

      toast({
        title: "Listing created!",
        description: "Your item is now live.",
      });

      localStorage.removeItem(`artyssn_draft_${user.id}`);
      form.reset();
      setImages([]);
      setVideo(null);
      setAttachedStoryIds(new Set());
      setHasDraft(false);
      onSuccess?.();
    } catch (err: any) {
      toast({
        title: "Failed to create listing",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const remaining = MAX_IMAGES - images.length;
      const newFiles = Array.from(e.target.files)
        .slice(0, remaining)
        .map(file => ({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file,
          preview: URL.createObjectURL(file),
        }));
      setImages(prev => [...prev, ...newFiles]);
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setPendingVideoFile(e.target.files[0]);
      e.target.value = "";
    }
  };

  const handleTrimConfirm = (processed: File) => {
    setPendingVideoFile(null);
    setVideo({ file: processed, preview: URL.createObjectURL(processed) });
  };

  const removeImage = (id: string) => {
    setImages(prev => {
      const img = prev.find(i => i.id === id);
      if (img) URL.revokeObjectURL(img.preview);
      return prev.filter(i => i.id !== id);
    });
  };

  const removeVideo = () => {
    if (video) {
      URL.revokeObjectURL(video.preview);
      setVideo(null);
    }
  };

  const handleEditApply = (updated: ImageItem) => {
    setImages(prev => prev.map(img => img.id === updated.id ? updated : img));
    setEditingImage(null);
  };

  const toggleStory = async (story: ArtistStory) => {
    const isCurrentlyAttached = attachedStoryIds.has(story.id);
    if (!isCurrentlyAttached && !story.is_published) {
      const shouldPublish = window.confirm(
        `"${story.title}" is still a draft and won't be visible to customers.\n\nWould you like to publish it now?`
      );
      if (shouldPublish) {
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
    }
    setAttachedStoryIds(prev => {
      const next = new Set(prev);
      next.has(story.id) ? next.delete(story.id) : next.add(story.id);
      return next;
    });
  };

  return (
    <>
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 p-4 bg-slate-100 rounded-xl">

        {/* Draft restored banner */}
        {hasDraft && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
            <p className="text-sm text-amber-800">
              Draft restored — your previous progress has been saved.
            </p>
            <button
              type="button"
              className="text-xs text-amber-600 hover:text-amber-800 underline flex-shrink-0"
              onClick={() => {
                localStorage.removeItem(`artyssn_draft_${user?.id}`);
                form.reset();
                setHasDraft(false);
              }}
            >
              Discard
            </button>
          </div>
        )}

        {/* Images — first so AI assist can follow immediately */}
        <div className="space-y-2">
          <FormLabel>
            Images <span className="text-red-500">*</span>
            <span className="text-gray-400 font-normal ml-2 text-xs">
              ({images.length}/{MAX_IMAGES})
            </span>
          </FormLabel>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={images.map(img => img.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-4 gap-2 mb-2">
                {images.map((img, index) => (
                  <SortableImage
                    key={img.id}
                    image={img}
                    index={index}
                    onRemove={removeImage}
                    onEdit={setEditingImage}
                  />
                ))}
                {images.length < MAX_IMAGES && (
                  <label className="border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center aspect-square cursor-pointer hover:border-gray-300 transition-colors">
                    <Image size={20} className="text-gray-400 mb-1" />
                    <span className="text-xs text-gray-400">Add</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>
                )}
              </div>
            </SortableContext>
          </DndContext>
          <FormDescription>
            Upload up to {MAX_IMAGES} images. Drag to reorder — first image is the cover.
          </FormDescription>
        </div>

        {/* AI Assist — appears once at least one image is uploaded */}
        {images.length > 0 && (
          <div className="bg-[#D1E8E2] border border-[#A9D6E5] rounded-lg p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#4A90A4] flex items-center gap-1.5">
                <Sparkles size={15} /> AI Listing Assistant
              </p>
              <p className="text-xs text-[#4A90A4]/70 mt-0.5">
                Auto-fill title, description, category, and tags from your cover photo.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={isAnalyzing}
              onClick={handleAIAssist}
              className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white flex-shrink-0"
            >
              {isAnalyzing ? (
                <><Loader2 size={14} className="mr-1.5 animate-spin" /> Analyzing...</>
              ) : (
                <><Sparkles size={14} className="mr-1.5" /> Auto-fill</>
              )}
            </Button>
          </div>
        )}

        {/* Video */}
        <div className="space-y-2">
          <FormLabel>Product Video (Optional)</FormLabel>
          {video ? (
            <div className="relative rounded overflow-hidden border border-gray-200">
              <video
                src={video.preview}
                controls
                className="w-full h-auto max-h-40 object-contain bg-gray-50"
              />
              <button
                type="button"
                onClick={removeVideo}
                className="absolute top-2 right-2 bg-white rounded-full p-1 shadow text-red-500"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <label className="border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center h-28 cursor-pointer hover:border-gray-300 transition-colors">
              <Film size={22} className="text-gray-400 mb-1" />
              <span className="text-sm text-gray-500">Add a short video</span>
              <span className="text-xs text-gray-400">(Max 30 seconds, 20MB)</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={handleVideoUpload}
              />
            </label>
          )}
        </div>

        {/* Title */}
        <FormField control={form.control} name="title" render={({ field }) => (
          <FormItem>
            <FormLabel>Item Title</FormLabel>
            <FormControl>
              <Input placeholder="Enter item title" {...field} />
            </FormControl>
            <FormDescription>Give your item a descriptive name.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Description */}
        <FormField control={form.control} name="description" render={({ field }) => (
          <FormItem>
            <FormLabel>Description</FormLabel>
            <FormControl>
              <Textarea
                placeholder="Describe your item in detail..."
                className="min-h-32"
                {...field}
              />
            </FormControl>
            <FormDescription>
              Include materials, dimensions, and special features.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Price, Shipping, Quantity, Category */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField control={form.control} name="price" render={({ field }) => (
            <FormItem>
              <FormLabel>Price ($)</FormLabel>
              <FormControl>
                <Input type="number" min="0.01" step="0.01" {...field} onFocus={(e) => e.target.select()} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="weightOz" render={({ field }) => (
            <FormItem>
              <FormLabel>Weight (oz)</FormLabel>
              <FormControl>
                <Input type="number" min="0.1" step="0.1" placeholder="8" {...field} onFocus={(e) => e.target.select()} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="quantity" render={({ field }) => (
            <FormItem>
              <FormLabel>Quantity Available</FormLabel>
              <FormControl>
                <Input type="number" min="1" step="1" {...field} onFocus={(e) => e.target.select()} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="category" render={({ field }) => (
            <FormItem>
              <FormLabel>Category</FormLabel>
              <FormControl>
                <>
                  <Input
                    list="category-suggestions-create"
                    placeholder="e.g. Ceramics, Jewelry, Woodworking…"
                    {...field}
                  />
                  <datalist id="category-suggestions-create">
                    {categorySuggestions.map(c => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </>
              </FormControl>
              <FormDescription>Type your own or pick from suggestions.</FormDescription>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Shipping */}
        <div className="space-y-4">
          <FormField control={form.control} name="freeShipping" render={({ field }) => (
            <FormItem className="flex items-start gap-3 rounded-lg border border-gray-200 p-4">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  className="mt-0.5"
                />
              </FormControl>
              <div>
                <FormLabel className="text-sm font-medium cursor-pointer">Offer free shipping</FormLabel>
                <FormDescription className="text-xs mt-0.5">
                  You absorb the shipping cost — customers pay nothing to ship this item.
                </FormDescription>
              </div>
            </FormItem>
          )} />

          {!form.watch("freeShipping") && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Package Dimensions (inches)</p>
              <div className="grid grid-cols-3 gap-4">
                <FormField control={form.control} name="lengthIn" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Length</FormLabel>
                    <FormControl>
                      <Input type="number" min="0.1" step="0.1" placeholder="12" {...field} onFocus={(e) => e.target.select()} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="widthIn" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Width</FormLabel>
                    <FormControl>
                      <Input type="number" min="0.1" step="0.1" placeholder="9" {...field} onFocus={(e) => e.target.select()} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="heightIn" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Height</FormLabel>
                    <FormControl>
                      <Input type="number" min="0.1" step="0.1" placeholder="4" {...field} onFocus={(e) => e.target.select()} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <p className="text-xs text-gray-500 mt-1">Used to calculate real-time shipping rates at checkout.</p>
            </div>
          )}
        </div>

        {/* Tags */}
        <FormField control={form.control} name="tags" render={({ field }) => (
          <FormItem>
            <FormLabel>Tags</FormLabel>
            <FormControl>
              <Input
                placeholder="handmade, sustainable, vintage (comma separated)"
                {...field}
              />
            </FormControl>
            <FormDescription>
              Help buyers find your item with relevant tags.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Stories */}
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
                    onClick={() => toggleStory(story)}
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
              {attachedStoryIds.size} stor{attachedStoryIds.size === 1 ? "y" : "ies"} will be attached
            </p>
          )}
        </div>

        {/* Buttons */}
        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={() => onSuccess?.()}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting}
            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
          >
            {isSubmitting ? (
              <><Loader2 size={16} className="mr-2 animate-spin" /> Creating...</>
            ) : (
              "Create Listing"
            )}
          </Button>
        </div>
      </form>
      <ImageEditor
        image={editingImage}
        open={!!editingImage}
        onClose={() => setEditingImage(null)}
        onApply={handleEditApply}
      />
    </Form>
    {pendingVideoFile && (
      <VideoTrimmer
        file={pendingVideoFile}
        onConfirm={handleTrimConfirm}
        onCancel={() => setPendingVideoFile(null)}
      />
    )}
    </>
  );
};

export default CreateItemForm;

export default CreateItemForm;

