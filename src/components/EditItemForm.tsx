import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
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
import { useForm, useFormState } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { X, Image, Film, Loader2, GripVertical, Pencil, Truck, Eye, Check, Play, Square } from "lucide-react";
import ImageEditor, { type EditedImage, type EditorSettings } from "@/components/ImageEditor";
import VideoTrimmer from "@/components/VideoTrimmer";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { useUpdateGuardStore } from "@/store/updateGuardStore";
import { compressImage } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
import { storagePathFromUrl } from "@/lib/storageUtils";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useItemStories } from "@/hooks/useItemStories";
import ItemStoriesSection from "@/components/items/ItemStoriesSection";
import { useItemAddons } from "@/hooks/useItemAddons";
import ItemAddonsSection from "@/components/items/ItemAddonsSection";
import CategoryCombobox from "@/components/ui/CategoryCombobox";
import { TAX_CATEGORIES } from "@/lib/taxCategories";
import SuggestTagsButton from "@/components/items/SuggestTagsButton";
import { listingEditorStatus, listingSaveState } from "@/lib/listingStatus";
import { dateInputValue, isSaleActive, isValidSalePercent, saleEndsAtFromDate } from "@/lib/sale";

const formSchema = z.object({
  title: z.string().min(3).max(100),
  description: z.string().min(10).max(1000),
  price: z.coerce.number().positive(),
  salePercent: z.string().refine(isValidSalePercent, "Enter a whole number from 1 to 90, or leave blank."),
  saleEndDate: z.string(),
  freeShipping: z.boolean(),
  weightOz: z.coerce.number().min(0.1),
  lengthIn: z.coerce.number().min(0.1),
  widthIn: z.coerce.number().min(0.1),
  heightIn: z.coerce.number().min(0.1),
  quantity: z.coerce.number().int().min(0),
  category: z.string().min(1, { message: "Please select a category" }),
  taxCategory: z.string().default('general'),
  tags: z.string().optional(),
  status: z.enum(["active", "inactive", "sold"]),
  keepFullQuality: z.boolean(),
}).refine((data) => data.status !== "active" || data.quantity > 0, {
  path: ["quantity"],
  message: "Published listings must have at least one available.",
}).refine((data) => !data.salePercent.trim() || !data.saleEndDate || data.saleEndDate >= dateInputValue(new Date()), {
  path: ["saleEndDate"],
  message: "The end date can't be in the past.",
});

type FormValues = z.infer<typeof formSchema>;

const MAX_IMAGES = 10;

type Item = {
  id: string;
  title: string;
  price: number;
  sale_percent?: number | null;
  sale_ends_at?: string | null;
  image_url: string;
  category: string;
  quantity: number;
  status: string;
  description?: string;
  free_shipping?: boolean;
  weight_oz?: number;
  length_in?: number;
  width_in?: number;
  height_in?: number;
  tags?: string;
  tax_category?: string | null;
  video_url?: string | null;
  keep_full_quality?: boolean;
};

type SortableImageItem = {
  id: string;
  url: string;
  isNew: boolean;
  file?: File;
};

const SortableImage = ({
  image,
  index,
  onRemove,
  onEdit,
}: {
  image: SortableImageItem;
  index: number;
  onRemove: (id: string) => void;
  onEdit: (image: SortableImageItem) => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: image.id });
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
      className={`relative aspect-square rounded overflow-hidden border ${image.isNew ? "border-blue-400 border-dashed" : "border-gray-200"} bg-gray-50`}
    >
      <img src={image.url} alt={`Image ${index + 1}`} className="w-full h-full object-cover" />
      <div {...attributes} {...listeners} className="absolute top-1 left-1 bg-black/40 rounded p-0.5 cursor-grab active:cursor-grabbing text-white">
        <GripVertical size={14} />
      </div>
      {index === 0 && (
        <div className="absolute bottom-0 left-0 right-0 bg-[#4A90A4] text-white text-xs text-center py-0.5">Cover</div>
      )}
      {image.isNew && index !== 0 && (
        <div className="absolute bottom-0 left-0 right-0 bg-blue-500 text-white text-xs text-center py-0.5">New</div>
      )}
      <div className="absolute top-1 right-1 flex gap-1">
        <button type="button" onClick={() => onEdit(image)} className="bg-white rounded-full p-0.5 shadow text-[#4A90A4] hover:text-[#4A90A4]/70">
          <Pencil size={13} />
        </button>
        <button type="button" onClick={() => onRemove(image.id)} className="bg-white rounded-full p-0.5 shadow text-red-500 hover:text-red-700">
          <X size={14} />
        </button>
      </div>
    </div>
  );
};

const EditItemForm = ({ item, onSuccess, onHasChanges, saveTrigger }: { item: Item; onSuccess?: () => void; onHasChanges?: (hasChanges: boolean) => void; saveTrigger?: number }) => {
  const [allImages, setAllImages] = useState<SortableImageItem[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingImage, setEditingImage] = useState<{ id: string; file: File; preview: string } | null>(null);
  const [lastEditorSettings, setLastEditorSettings] = useState<EditorSettings | null>(null);
  const [existingVideoUrl, setExistingVideoUrl] = useState<string | null>(item.video_url ?? null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const { user } = useAuthStore();
  const { addLock, removeLock } = useUpdateGuardStore();

  // Block SW updates while images are uploading (covered by isSubmitting) or editor is open.
  useEffect(() => {
    const busy = isSubmitting || !!editingImage || !!pendingVideoFile;
    if (busy) {
      addLock();
      return () => removeLock();
    }
  }, [isSubmitting, editingImage, pendingVideoFile]);

  const { availableStories, attachedStoryIds, isLoadingStories, toggleStory } = useItemStories(user?.id, item.id);
  const { availableAddons, linkedAddonIds, isLoadingAddons, toggleAddon } = useItemAddons(user?.id, item.id);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // An expired sale opens blank rather than blocking the next save.
  const saleActive = isSaleActive(item.sale_percent, item.sale_ends_at);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: item.title,
      description: item.description || "",
      price: item.price,
      salePercent: saleActive ? String(item.sale_percent) : "",
      saleEndDate: saleActive && item.sale_ends_at ? dateInputValue(item.sale_ends_at) : "",
      freeShipping: item.free_shipping || false,
      weightOz: item.weight_oz || 8,
      lengthIn: item.length_in || 12,
      widthIn: item.width_in || 9,
      heightIn: item.height_in || 4,
      quantity: item.quantity,
      category: item.category,
      taxCategory: item.tax_category || "general",
      tags: item.tags || "",
      status: listingEditorStatus(item.status),
      keepFullQuality: item.keep_full_quality ?? false,
    },
  });

  // form.formState.isDirty is a Proxy-tracked value that only updates for
  // subscribers who read it during render — reading it inside useEffect/watch
  // callbacks (below) sees a stale snapshot. useFormState is the correct way
  // to subscribe to it.
  const { isDirty } = useFormState({ control: form.control });

  // Capture baseline image IDs once loading finishes
  const initialImageIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!isLoadingImages && initialImageIdsRef.current === null) {
      initialImageIdsRef.current = new Set(allImages.map(img => img.id));
    }
  }, [isLoadingImages, allImages]);

  const videoChanged = videoFile !== null || existingVideoUrl !== (item.video_url ?? null);

  // Notify parent when image list changes (add/remove bypasses form.watch)
  useEffect(() => {
    if (isLoadingImages || !initialImageIdsRef.current) return;
    const hasNew = allImages.some(img => img.isNew);
    const hasRemoved = [...initialImageIdsRef.current].some(
      id => !allImages.some(img => img.id === id)
    );
    onHasChanges?.(isDirty || hasNew || hasRemoved || videoChanged);
  }, [allImages, isLoadingImages, onHasChanges, isDirty, videoChanged]);

  // Notify parent when form fields change
  useEffect(() => {
    const subscription = form.watch(() => {
      const hasNew = allImages.some(img => img.isNew);
      const hasRemoved = initialImageIdsRef.current
        ? [...initialImageIdsRef.current].some(id => !allImages.some(img => img.id === id))
        : false;
      onHasChanges?.(isDirty || hasNew || hasRemoved || videoChanged);
    });
    return () => subscription.unsubscribe();
  }, [form, allImages, onHasChanges, videoChanged, isDirty]);

  // Fire form submission when parent increments the trigger
  useEffect(() => {
    if (!saveTrigger) return;
    submitButtonRef.current?.click();
  }, [saveTrigger]);

  useEffect(() => {
    const fetchImages = async () => {
      setIsLoadingImages(true);
      const { data, error } = await supabase
        .from("item_images")
        .select("id, url, display_order, is_cover")
        .eq("item_id", item.id)
        .order("display_order");

      if (!error && data && data.length > 0) {
        setAllImages(data.map(img => ({ id: img.id, url: img.url, isNew: false })));
      } else {
        setAllImages([{ id: "legacy-cover", url: item.image_url, isNew: false }]);
      }
      setIsLoadingImages(false);
    };
    fetchImages();
  }, [item.id]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setAllImages(prev => {
        const oldIndex = prev.findIndex(img => img.id === active.id);
        const newIndex = prev.findIndex(img => img.id === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  };

  const handleAddImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const remaining = MAX_IMAGES - allImages.length;
      const newItems: SortableImageItem[] = Array.from(e.target.files).slice(0, remaining).map(file => ({
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        url: URL.createObjectURL(file),
        isNew: true,
        file,
      }));
      setAllImages(prev => [...prev, ...newItems]);
    }
  };

  const handleRemove = (id: string) => {
    setAllImages(prev => {
      const img = prev.find(i => i.id === id);
      if (img?.isNew && img.url.startsWith("blob:")) URL.revokeObjectURL(img.url);
      return prev.filter(i => i.id !== id);
    });
  };

  const handleEditImage = (img: SortableImageItem) => {
    setEditingImage({
      id: img.id,
      file: new File([], img.url.split("/").pop() || "image.jpg", { type: "image/jpeg" }),
      preview: img.url,
    });
  };

  const handleEditApply = (updated: EditedImage) => {
    if (updated.editorSettings) setLastEditorSettings(updated.editorSettings);
    setAllImages(prev => prev.map(img =>
      img.id === updated.id ? { id: updated.id, url: updated.preview, isNew: true, file: updated.file } : img
    ));
    setEditingImage(null);
  };

  const uploadFile = async (file: File, folder: "images" | "videos" = "images"): Promise<string> => {
    if (folder === "images") file = await compressImage(file, { maxWidth: 1600 });
    const ext = file.name.split(".").pop();
    const fileName = `${folder}/${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("item-media").upload(fileName, file, { cacheControl: "31536000", upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    const { data } = supabase.storage.from("item-media").getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      toast({
        title: "Video too large",
        description: "Source video must be under 50 MB. Trim it in your camera app first, or export at a lower resolution.",
        variant: "destructive",
      });
      return;
    }
    setPendingVideoFile(file);
  };

  const handleTrimConfirm = (processed: File) => {
    setPendingVideoFile(null);
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoFile(processed);
    setVideoPreview(URL.createObjectURL(processed));
  };

  const removeVideo = () => {
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoFile(null);
    setVideoPreview(null);
    setExistingVideoUrl(null);
  };

  // Minimal custom play/stop — native <video controls> has no way to hide just the
  // scrub bar, so a real play/pause button is built by hand instead.
  const toggleVideoPlayback = () => {
    const el = videoElRef.current;
    if (!el) return;
    if (isVideoPlaying) {
      el.pause();
      el.currentTime = 0;
      setIsVideoPlaying(false);
    } else {
      el.play();
      setIsVideoPlaying(true);
    }
  };

  const onSubmit = async (data: FormValues) => {
    if (!user) return;
    if (isLoadingImages) return;
    if (allImages.length === 0) {
      toast({ title: "Please keep at least one image", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      // Snapshot what's actually in storage right now, before any writes below
      // change it — queried fresh from the DB (not from local state, which may
      // already reflect in-progress edits) so this reflects true pre-save state.
      const { data: originalImageRows } = await supabase
        .from("item_images")
        .select("url")
        .eq("item_id", item.id);
      const originalImageUrls = new Set(
        originalImageRows && originalImageRows.length > 0
          ? originalImageRows.map((row) => row.url)
          : [item.image_url]
      );
      const originalVideoUrl = item.video_url ?? null;

      const resolvedImages = await Promise.all(
        allImages.map(async (img) => {
          if (img.isNew && img.file) {
            const url = await uploadFile(img.file);
            return { ...img, url };
          }
          return img;
        })
      );

      await supabase.from("item_images").delete().eq("item_id", item.id);
      await supabase.from("item_images").insert(
        resolvedImages.map((img, index) => ({ item_id: item.id, url: img.url, display_order: index, is_cover: index === 0 }))
      );

      // Upload the new video if one was added/replaced; otherwise keep the existing
      // URL unchanged, or clear it if the artist explicitly removed it.
      const finalVideoUrl = videoFile ? await uploadFile(videoFile, "videos") : existingVideoUrl;

      const { error: itemError } = await supabase
        .from("items")
        .update({
          title: data.title, description: data.description, price: data.price,
          sale_percent: data.salePercent.trim() ? Number(data.salePercent) : null,
          sale_ends_at: data.salePercent.trim() ? saleEndsAtFromDate(data.saleEndDate) : null,
          free_shipping: data.freeShipping,
          weight_oz: data.freeShipping ? null : data.weightOz,
          length_in: data.freeShipping ? null : data.lengthIn,
          width_in: data.freeShipping ? null : data.widthIn,
          height_in: data.freeShipping ? null : data.heightIn,
          ...listingSaveState(data.status, data.quantity, item.status),
          category: data.category,
          tax_category: data.taxCategory,
          tags: data.tags || null,
          image_url: resolvedImages[0].url,
          video_url: finalVideoUrl,
          keep_full_quality: data.keepFullQuality,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      if (itemError) throw new Error(itemError.message);

      // Now that the DB commit succeeded, clean up any storage files that
      // were replaced/removed — never delete anything still referenced by
      // the final saved state, even if its item_images row was deleted and
      // reinserted (that's DB bookkeeping, not evidence the file changed).
      // Best-effort: a failure here must not fail the save the artist just
      // completed successfully.
      const finalImageUrls = new Set(resolvedImages.map((img) => img.url));
      const removedUrls = [...originalImageUrls].filter((url) => !finalImageUrls.has(url));
      if (originalVideoUrl && originalVideoUrl !== finalVideoUrl) removedUrls.push(originalVideoUrl);
      if (removedUrls.length > 0) {
        const paths = removedUrls
          .map((url) => storagePathFromUrl(url, "item-media"))
          .filter((path): path is string => !!path);
        if (paths.length > 0) {
          const { error: removeError } = await supabase.storage.from("item-media").remove(paths);
          if (removeError) console.error("Failed to delete orphaned storage files after item edit:", removeError.message, paths);
        }
      }

      await supabase.from("item_stories").delete().eq("item_id", item.id);
      if (attachedStoryIds.size > 0) {
        await supabase.from("item_stories").insert(
          Array.from(attachedStoryIds).map((storyId, index) => ({ item_id: item.id, story_id: storyId, display_order: index }))
        );
      }

      await supabase.from("item_addons").delete().eq("item_id", item.id);
      if (linkedAddonIds.size > 0) {
        await supabase.from("item_addons").insert(
          Array.from(linkedAddonIds).map((addonItemId) => ({ item_id: item.id, addon_item_id: addonItemId }))
        );
      }

      toast({ title: "Listing updated!", description: "Your changes have been saved." });
      onSuccess?.();
    } catch (err) {
      toast({ title: "Failed to update listing", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const [watchedPrice, watchedPercent] = form.watch(["price", "salePercent"]);
  const salePreview = watchedPercent?.trim() && isValidSalePercent(watchedPercent) && Number(watchedPrice) > 0
    ? Math.round(Number(watchedPrice) * (100 - Number(watchedPercent))) / 100
    : null;

  return (
    <>
    <Form {...form}>
      <form
        // noValidate: route all validation through zod/react-hook-form instead of
        // native HTML5 constraints (e.g. min="0.01" on price) — a native constraint
        // failure blocks the submit event before React sees it, which is exactly
        // what made the forced submit from "Save Changes" fail silently.
        noValidate
        onSubmit={form.handleSubmit(onSubmit, () => {
          // Fires on a failed submit (including the forced one triggered by
          // "Save Changes" in the unsaved-changes prompt) — without this the
          // panel just silently stays open with no indication why.
          toast({
            title: "Can't save yet",
            description: "Please fix the highlighted fields before saving.",
            variant: "destructive",
          });
        })}
        className="space-y-6 pb-6"
      >

        {/* Images */}
        <div className="space-y-2">
          <FormLabel>
            Images
            <span className="text-gray-600 font-normal ml-2 text-xs">({allImages.length}/{MAX_IMAGES})</span>
          </FormLabel>
          {isLoadingImages ? (
            <div className="flex items-center gap-2 text-gray-600 py-4">
              <Loader2 size={16} className="animate-spin" />
              <span className="text-sm">Loading images...</span>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={allImages.map(img => img.id)} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-8 gap-2 mb-2">
                  {allImages.map((img, index) => (
                    <SortableImage key={img.id} image={img} index={index} onRemove={handleRemove} onEdit={handleEditImage} />
                  ))}
                  {allImages.length < MAX_IMAGES && (
                    <label className="border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center aspect-square cursor-pointer hover:border-gray-300 transition-colors">
                      <Image size={20} className="text-gray-400 mb-1" />
                      <span className="text-xs text-gray-600">Add</span>
                      <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={handleAddImages} />
                    </label>
                  )}

                  {/* Video — lives in the same grid as photos, not part of the sortable
                      image set. Custom play/stop button (no native scrub bar) makes it
                      actually playable in place, so there's no icon implying an action
                      that doesn't work. */}
                  {(videoPreview || existingVideoUrl) ? (
                    <div className="relative aspect-square rounded overflow-hidden border border-gray-200 bg-black">
                      <video
                        ref={videoElRef}
                        src={videoPreview || existingVideoUrl || undefined}
                        className="w-full h-full object-contain"
                        preload="metadata"
                        onEnded={() => setIsVideoPlaying(false)}
                      />
                      <button
                        type="button"
                        onClick={toggleVideoPlayback}
                        className="absolute inset-0 flex items-center justify-center bg-black/10 hover:bg-black/20 transition-colors"
                      >
                        {isVideoPlaying ? (
                          <Square size={20} className="text-white fill-white drop-shadow" />
                        ) : (
                          <Play size={22} className="text-white fill-white drop-shadow" />
                        )}
                      </button>
                      {videoFile && (
                        <div className="absolute top-1 left-1 flex items-center gap-1 bg-blue-500 text-white text-xs px-1.5 py-0.5 rounded-full pointer-events-none">
                          <Check size={11} /> New
                        </div>
                      )}
                      <button type="button" onClick={removeVideo} className="absolute top-1 right-1 bg-white rounded-full p-0.5 shadow text-red-500">
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <label className="relative border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center aspect-square cursor-pointer hover:border-gray-300 transition-colors">
                      <Film size={20} className="text-gray-400 mb-1" />
                      <span className="text-xs text-gray-600">Add Video</span>
                      <input type="file" accept="video/*" className="hidden" onChange={handleVideoUpload} />
                    </label>
                  )}
                </div>
              </SortableContext>
            </DndContext>
          )}
          <FormDescription>
            Drag photos to reorder — first image is the cover. Up to {MAX_IMAGES} images and one video (max 20 seconds, 50MB).
          </FormDescription>
        </div>

        {/* Title */}
        <FormField control={form.control} name="title" render={({ field }) => (
          <FormItem>
            <FormLabel>Title</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />

        {/* Description */}
        <FormField control={form.control} name="description" render={({ field }) => (
          <FormItem>
            <FormLabel>Description</FormLabel>
            <FormControl><Textarea className="min-h-32" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />

        {/* Core fields */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <FormField control={form.control} name="price" render={({ field }) => (
            <FormItem>
              <FormLabel>Price ($)</FormLabel>
              <FormControl><Input type="number" min="0.01" step="0.01" {...field} onFocus={(e) => e.target.select()} onWheel={(e) => e.currentTarget.blur()} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="quantity" render={({ field }) => (
            <FormItem>
              <FormLabel>Quantity Available</FormLabel>
              <FormControl><Input type="number" min="0" step="1" {...field} onFocus={(e) => e.target.select()} onWheel={(e) => e.currentTarget.blur()} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="category" render={({ field }) => (
            <FormItem>
              <FormLabel>Category</FormLabel>
              <FormControl>
                <CategoryCombobox value={field.value} onChange={field.onChange} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Sale */}
        <div className="rounded-lg border border-gray-200 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField control={form.control} name="salePercent" render={({ field }) => (
              <FormItem>
                <FormLabel>Sale — percent off</FormLabel>
                <FormControl><Input type="number" min="1" max="90" step="1" placeholder="No sale" {...field} onWheel={(e) => e.currentTarget.blur()} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="saleEndDate" render={({ field }) => (
              <FormItem>
                <FormLabel>Last day of sale (optional)</FormLabel>
                <FormControl><Input type="date" min={dateInputValue(new Date())} {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </div>
          <p className="text-xs text-gray-600">
            {salePreview !== null && <strong className="text-red-600">Sale price: ${salePreview.toFixed(2)}. </strong>}
            Leave the percent blank to end the sale. A store-wide sale is taken off on top of this.
          </p>
        </div>

        {/* Shipping */}
        <div className="space-y-4">
          {/* Shipping requirement notice */}
          <div className="flex items-start gap-2.5 bg-[#EEF5F8] border border-[#C2E0EA] rounded-lg px-3.5 py-3">
            <Truck size={14} className="text-[#4A90A4] flex-shrink-0 mt-0.5" />
            <p className="text-xs text-[#1A4A5C] leading-relaxed">
              All orders must be shipped through Artyssn's integrated shipping — this is how delivery is confirmed and your payout is released.{" "}
              <Link to="/artist/tools#shipping" className="underline hover:text-[#4A90A4]">
                Learn more →
              </Link>
            </p>
          </div>
          <FormField control={form.control} name="freeShipping" render={({ field }) => (
            <FormItem className="flex items-start gap-3 rounded-lg border border-gray-200 p-4">
              <FormControl>
                <Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
              </FormControl>
              <div>
                <FormLabel className="text-sm font-medium cursor-pointer">Offer free shipping</FormLabel>
                <FormDescription className="text-xs mt-0.5">
                  Items with free shipping tend to get more views and sell faster. Build your typical shipping cost into your item price if you turn this on.
                </FormDescription>
                <Link to="/artist/tools#shipping" className="text-xs text-blue-600 hover:underline">
                  Learn more about pricing for free shipping →
                </Link>
                <Link to="/artist/tools#shipping" className="text-xs text-[#4A90A4] hover:underline block mt-1">
                  Estimate your shipping cost from your profile address →
                </Link>
              </div>
            </FormItem>
          )} />
          {!form.watch("freeShipping") && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Weight &amp; Package Dimensions</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <FormField control={form.control} name="weightOz" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Weight (oz)</FormLabel>
                    <FormControl><Input type="number" min="0.1" step="0.1" placeholder="8" {...field} onFocus={(e) => e.target.select()} onWheel={(e) => e.currentTarget.blur()} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                {(["lengthIn", "widthIn", "heightIn"] as const).map((name) => (
                  <FormField key={name} control={form.control} name={name} render={({ field }) => (
                    <FormItem>
                      <FormLabel>{name === "lengthIn" ? "Length" : name === "widthIn" ? "Width" : "Height"}</FormLabel>
                      <FormControl><Input type="number" min="0.1" step="0.1" placeholder={name === "lengthIn" ? "12" : name === "widthIn" ? "9" : "4"} {...field} onFocus={(e) => e.target.select()} onWheel={(e) => e.currentTarget.blur()} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-1">Used to calculate real-time shipping rates at checkout.</p>
            </div>
          )}
        </div>

        {/* Tags */}
        <FormField control={form.control} name="tags" render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <FormLabel>Tags</FormLabel>
              <SuggestTagsButton
                title={form.watch("title")}
                description={form.watch("description")}
                category={form.watch("category")}
                tags={field.value ?? ""}
                onTagsChange={(next) => field.onChange(next)}
              />
            </div>
            <FormControl><Input placeholder="handmade, sustainable, vintage (comma separated)" {...field} /></FormControl>
            <FormDescription>Help buyers find your item with relevant tags.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Tax Category */}
        <FormField control={form.control} name="taxCategory" render={({ field }) => (
          <FormItem>
            <FormLabel>Tax Category</FormLabel>
            <Select onValueChange={field.onChange} value={field.value}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Select a tax category" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {TAX_CATEGORIES.map(cat => (
                  <SelectItem key={cat.key} value={cat.key}>
                    <span className="font-medium">{cat.label}</span>
                    <span className="text-xs text-gray-500 ml-2">{cat.description}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormDescription>
              Determines sales tax treatment for your buyers. If unsure, "General / Other" is always safe.
            </FormDescription>
            <Link to="/artist/tools#listing-guide" className="text-xs text-blue-600 hover:underline">
              Learn more about tax categories →
            </Link>
            <FormMessage />
          </FormItem>
        )} />

        {/* Status */}
        <FormField control={form.control} name="status" render={({ field }) => (
          <FormItem>
            <FormLabel>Listing Status</FormLabel>
            <FormControl>
              <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...field}>
                <option value="active">Published — available to buyers</option>
                <option value="inactive">Unpublished — hidden from buyers</option>
                <option value="sold">Sold — visible but not available for purchase</option>
              </select>
            </FormControl>
            <FormDescription>Sold listings remain viewable in Recently Sold. Marking a listing sold sets its available quantity to zero; enter a new quantity to publish it again.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Keep full quality — only relevant once a listing has actually sold out */}
        {item.status === "sold_out" && form.watch("status") === "sold" && form.watch("quantity") === 0 && (
          <FormField control={form.control} name="keepFullQuality" render={({ field }) => (
            <FormItem className="flex items-start gap-3 rounded-lg border border-gray-200 p-4">
              <FormControl>
                <Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
              </FormControl>
              <div>
                <FormLabel className="text-sm font-medium cursor-pointer">
                  Keep this listing at full quality while I restock
                </FormLabel>
                <FormDescription className="text-xs mt-0.5">
                  Otherwise, once the return window closes, photos will be resized down and any video removed to save storage space. The listing itself stays live and browsable either way.
                </FormDescription>
              </div>
            </FormItem>
          )} />
        )}

        {/* Stories */}
        <ItemStoriesSection
          availableStories={availableStories}
          attachedStoryIds={attachedStoryIds}
          isLoadingStories={isLoadingStories}
          onToggle={toggleStory}
          attachedLabel="attached"
        />

        {/* Add-ons */}
        <ItemAddonsSection
          availableAddons={availableAddons}
          linkedAddonIds={linkedAddonIds}
          isLoadingAddons={isLoadingAddons}
          onToggle={toggleAddon}
          linkedLabel="suggested"
        />

        <div className="flex items-center justify-between pt-3 border-t border-gray-100">
          <a
            href={`/product/${item.id}?preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-[#4A90A4] hover:underline flex items-center gap-1.5"
          >
            <Eye size={13} /> Preview listing →
          </a>
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => onSuccess?.()}>Cancel</Button>
            <Button ref={submitButtonRef} type="submit" disabled={isSubmitting} className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
              {isSubmitting ? <><Loader2 size={16} className="mr-2 animate-spin" /> Saving...</> : "Save Changes"}
            </Button>
          </div>
        </div>
      </form>
      <ImageEditor
        image={editingImage}
        open={!!editingImage}
        onClose={() => setEditingImage(null)}
        onApply={handleEditApply}
        lastSettings={lastEditorSettings}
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

export default EditItemForm;
