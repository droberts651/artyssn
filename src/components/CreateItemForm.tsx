import { useState, useRef, useEffect, useMemo } from "react";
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
import { X, Image, Film, Loader2, GripVertical, Sparkles, Pencil, Check, RotateCcw, Camera, Truck, Play, Square } from "lucide-react";
import ImageEditor, { type EditedImage } from "@/components/ImageEditor";
import VideoTrimmer from "@/components/VideoTrimmer";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { useUpdateGuardStore } from "@/store/updateGuardStore";
import { compressImage, convertHeicToJpeg } from "@/lib/imageUtils";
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
import { useItemDraft } from "@/hooks/useItemDraft";
import { useItemStories } from "@/hooks/useItemStories";
import ItemStoriesSection from "@/components/items/ItemStoriesSection";
import { useItemAddons } from "@/hooks/useItemAddons";
import ItemAddonsSection from "@/components/items/ItemAddonsSection";
import CategoryCombobox from "@/components/ui/CategoryCombobox";
import { TAX_CATEGORIES } from "@/lib/taxCategories";
import SuggestTagsButton from "@/components/items/SuggestTagsButton";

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
  taxCategory: z.string().default('general'),
  tags: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const MAX_IMAGES = 10;
const AI_SELECT_CAP = 5;
const AI_CONTEXT_MAX_LEN = 500;
type UploadStatus = 'pending' | 'uploading' | 'done' | 'error' | 'converting';

type EditorSettings = {
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  vignette: number;
  rotation: number;
};

type ImageItem = {
  id: string;
  file?: File;
  preview: string;
  uploadStatus: UploadStatus;
  uploadedUrl?: string;
  existingUrl?: string;
  editorSettings?: EditorSettings;
};

type InitialValues = {
  title?: string;
  description?: string;
  price?: number;
  freeShipping?: boolean;
  weightOz?: number;
  lengthIn?: number;
  widthIn?: number;
  heightIn?: number;
  quantity?: number;
  category?: string;
  taxCategory?: string;
  tags?: string;
  existingImageUrls?: string[];
  existingVideoUrl?: string | null;
};

type VideoItem = {
  file?: File;
  preview: string;
  uploadStatus: UploadStatus;
  uploadedUrl?: string;
  existingUrl?: string;
};

const SortableImage = ({
  image,
  index,
  onRemove,
  onEdit,
  onRetry,
  aiSelectionIndex,
  aiAtCap,
  onToggleAI,
}: {
  image: ImageItem;
  index: number;
  onRemove: (id: string) => void;
  onEdit: (image: ImageItem) => void;
  onRetry: (id: string) => void;
  aiSelectionIndex: number | null;
  aiAtCap: boolean;
  onToggleAI: (id: string) => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: image.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : 1,
  };
  const aiEligible = image.uploadStatus === 'done' && !!(image.file || image.existingUrl || image.uploadedUrl);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative aspect-square rounded overflow-hidden bg-gray-50 transition-[border,box-shadow] ${
        aiSelectionIndex !== null
          ? "border-2 border-[#4A90A4] ring-1 ring-[#4A90A4]/30"
          : "border border-gray-200"
      }`}
    >
      {image.uploadStatus === 'converting' ? (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50 rounded">
          <Loader2 size={18} className="text-[#4A90A4] animate-spin mb-1" />
          <span className="text-[10px] text-gray-400">Converting…</span>
        </div>
      ) : (
        <img src={image.preview} alt={`Preview ${index}`} className="w-full h-full object-cover" />
      )}
      <div {...attributes} {...listeners} className="absolute top-1 left-1 bg-black/40 rounded p-0.5 cursor-grab active:cursor-grabbing text-white">
        <GripVertical size={14} />
      </div>
      {index === 0 && (
        <div className="absolute bottom-0 left-0 right-0 bg-[#4A90A4] text-white text-xs text-center py-0.5">Cover</div>
      )}
      {/* Upload status indicator — hidden while pending (not yet attempted) */}
      {image.uploadStatus !== 'pending' && (
        <div className="absolute bottom-5 right-1">
          {image.uploadStatus === 'uploading' && (
            <div className="bg-black/50 rounded-full p-0.5">
              <Loader2 size={12} className="text-white animate-spin" />
            </div>
          )}
          {image.uploadStatus === 'done' && (
            <div className="bg-green-500 rounded-full p-0.5">
              <Check size={12} className="text-white" />
            </div>
          )}
          {image.uploadStatus === 'error' && (
            <button
              type="button"
              onClick={() => onRetry(image.id)}
              title="Retry upload"
              className="bg-red-500 rounded-full p-0.5 hover:bg-red-600 transition-colors"
            >
              <RotateCcw size={12} className="text-white" />
            </button>
          )}
        </div>
      )}
      <div className="absolute top-1 right-1 flex gap-1">
        <button type="button" onClick={() => onEdit(image)} className="bg-white rounded-full p-0.5 shadow text-[#4A90A4] hover:text-[#4A90A4]/70">
          <Pencil size={13} />
        </button>
        <button type="button" onClick={() => onRemove(image.id)} className="bg-white rounded-full p-0.5 shadow text-red-500 hover:text-red-700">
          <X size={14} />
        </button>
      </div>
      {/* AI image selector — only for uploaded images that have a file to send */}
      {aiEligible && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onToggleAI(image.id); }}
          disabled={aiAtCap && aiSelectionIndex === null}
          title={
            aiSelectionIndex !== null
              ? `Photo ${aiSelectionIndex + 1} selected for the listing assistant — click to deselect`
              : aiAtCap
              ? `${AI_SELECT_CAP} photos already selected`
              : "Include for the listing assistant"
          }
          className={`absolute bottom-1 left-1 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold leading-none transition-colors ${
            aiSelectionIndex !== null
              ? "bg-[#4A90A4] text-white"
              : aiAtCap
              ? "bg-black/20 text-white/40 cursor-not-allowed"
              : "bg-black/40 text-white hover:bg-black/60"
          }`}
        >
          {aiSelectionIndex !== null ? aiSelectionIndex + 1 : "+"}
        </button>
      )}
    </div>
  );
};

const CreateItemForm = ({ onSuccess, initialValues, onHasChanges, defaultTaxCategory }: { onSuccess?: (newItemId?: string) => void; initialValues?: InitialValues | null; onHasChanges?: (hasChanges: boolean) => void; defaultTaxCategory?: string }) => {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [aiSelectedIds, setAiSelectedIds] = useState<string[]>([]);
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiAdditionalContext, setAiAdditionalContext] = useState("");
  const [editingImage, setEditingImage] = useState<ImageItem | null>(null);
  const [lastEditorSettings, setLastEditorSettings] = useState<EditorSettings | null>(null);
  // Holds validated form data between a partial-failure submit and the final retry-based creation
  const pendingFormDataRef = useRef<FormValues | null>(null);
  const { user } = useAuthStore();
  const { addLock, removeLock } = useUpdateGuardStore();

  // Block SW updates while any image/video is uploading or an editor is open.
  useEffect(() => {
    const busy = images.some(i => i.uploadStatus === 'uploading') ||
                 video?.uploadStatus === 'uploading' ||
                 !!editingImage ||
                 !!pendingVideoFile;
    if (busy) {
      addLock();
      return () => removeLock();
    }
  }, [images, video?.uploadStatus, editingImage, pendingVideoFile]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: initialValues?.title ?? "",
      description: initialValues?.description ?? "",
      price: initialValues?.price ?? 0,
      freeShipping: initialValues?.freeShipping ?? false,
      weightOz: initialValues?.weightOz ?? 8,
      lengthIn: initialValues?.lengthIn ?? 12,
      widthIn: initialValues?.widthIn ?? 9,
      heightIn: initialValues?.heightIn ?? 4,
      quantity: initialValues?.quantity ?? 1,
      category: initialValues?.category ?? "",
      taxCategory: initialValues?.taxCategory ?? defaultTaxCategory ?? "general",
      tags: initialValues?.tags ?? "",
    },
  });

  // form.formState.isDirty is a Proxy-tracked value that only updates for
  // subscribers who read it during render — reading it inside a form.watch()
  // callback (below) sees a stale snapshot. useFormState is the correct way
  // to subscribe to it.
  const { isDirty } = useFormState({ control: form.control });

  // Notify parent of unsaved changes. Re-run whenever isDirty or images.length
  // change (not just on the next form.watch() event) so uploading a photo
  // with no other field edited still registers as a change immediately,
  // rather than waiting for some later keystroke to notice it.
  useEffect(() => {
    onHasChanges?.(isDirty || images.length > 0);
  }, [isDirty, images.length, onHasChanges]);

  // Images already uploaded (or restored from a draft) — kept in array order so the
  // draft always reflects the current cover/gallery ordering, not upload-completion order.
  // Computed as a joined string key first so useMemo can compare by value instead of by
  // array reference — otherwise this array literal is recreated every render (even when
  // no image actually changed), which would reset the draft's debounced save each time.
  const doneImageUrlsKey = images
    .filter(img => img.uploadStatus === 'done')
    .map(img => img.existingUrl ?? img.uploadedUrl ?? '')
    .filter(Boolean)
    .join(',');
  const doneImageUrls = useMemo(
    () => doneImageUrlsKey ? doneImageUrlsKey.split(',') : [],
    [doneImageUrlsKey]
  );

  // Disable draft save/restore in duplicate mode so the artist's regular draft is preserved.
  const { hasDraft, clearDraft, restoredImageUrls, lastSavedAt } = useItemDraft(initialValues ? undefined : user?.id, form, doneImageUrls);
  const { availableStories, attachedStoryIds, isLoadingStories, toggleStory } = useItemStories(user?.id);
  const { availableAddons, linkedAddonIds, isLoadingAddons, toggleAddon } = useItemAddons(user?.id);

  // Populate images from an existing listing being duplicated.
  useEffect(() => {
    if (initialValues?.existingImageUrls?.length) {
      setImages(
        initialValues.existingImageUrls.map((url, i) => ({
          id: `existing-${i}-${Date.now()}`,
          preview: url,
          existingUrl: url,
          uploadStatus: 'done' as const,
        }))
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally run once on mount

  // Populate the video from an existing listing being duplicated — same 'done'/
  // existingUrl treatment as images, so it's not re-uploaded unless replaced.
  useEffect(() => {
    if (initialValues?.existingVideoUrl) {
      setVideo({
        preview: initialValues.existingVideoUrl,
        existingUrl: initialValues.existingVideoUrl,
        uploadStatus: 'done' as const,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally run once on mount

  // Restore images from a resumed draft — already uploaded, so marked 'done' with no
  // re-upload needed. restoredImageUrls only ever transitions once (empty → populated),
  // so this can't re-fire and re-add images after the artist edits the working set.
  useEffect(() => {
    if (restoredImageUrls.length > 0) {
      setImages(
        restoredImageUrls.map((url, i) => ({
          id: `restored-${i}-${Date.now()}`,
          preview: url,
          existingUrl: url,
          uploadStatus: 'done' as const,
        }))
      );
    }
  }, [restoredImageUrls]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const uploadFile = async (file: File, folder: string): Promise<string> => {
    if (folder === "images") file = await compressImage(file, { maxWidth: 1600 });
    const ext = file.name.split(".").pop();
    const fileName = `${folder}/${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("item-media").upload(fileName, file, { cacheControl: "31536000", upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    const { data } = supabase.storage.from("item-media").getPublicUrl(fileName);
    return data.publicUrl;
  };

  // Best-effort cleanup for a file this session already uploaded to Storage
  // but is now being discarded (removed pre-submission, or replaced by an
  // edit). Fire-and-forget: a failure here shouldn't block or fail the UI
  // action that triggered it, just leaves a harmless orphan for later cleanup.
  const deleteFromStorage = (url: string) => {
    const path = storagePathFromUrl(url, "item-media");
    if (!path) return;
    supabase.storage.from("item-media").remove([path]).then(({ error }) => {
      if (error) console.error(`Failed to delete removed file from storage: ${path}`, error.message);
    });
  };

  // Uploads a single image as soon as it's added/edited, rather than waiting for
  // form submission — so the draft can capture the uploaded URL right away too.
  const uploadImageImmediately = async (id: string, file: File) => {
    setImages(prev => prev.map(img =>
      img.id === id ? { ...img, uploadStatus: 'uploading' } : img
    ));
    try {
      const url = await uploadFile(file, "images");
      setImages(prev => prev.map(img =>
        img.id === id ? { ...img, uploadStatus: 'done', uploadedUrl: url } : img
      ));
    } catch (err) {
      setImages(prev => prev.map(img =>
        img.id === id ? { ...img, uploadStatus: 'error' } : img
      ));
      toast({ title: "Image upload failed", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  // Uploads the video as soon as trimming is confirmed, mirroring images, so the
  // artist sees the uploading spinner and green checkmark right away instead of
  // the video sitting with no status indicator until the whole form is submitted.
  const uploadVideoImmediately = async (file: File) => {
    setVideo(prev => prev ? { ...prev, uploadStatus: 'uploading' } : prev);
    try {
      const url = await uploadFile(file, "videos");
      setVideo(prev => prev ? { ...prev, uploadStatus: 'done', uploadedUrl: url } : prev);
    } catch (err) {
      setVideo(prev => prev ? { ...prev, uploadStatus: 'error' } : prev);
      toast({ title: "Video upload failed", description: "Tap the retry icon on the video to try again", variant: "destructive" });
    }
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

  // Auto-select the first eligible image; clean up removed images from selection.
  useEffect(() => {
    const eligibleIds = images
      .filter(img => img.uploadStatus === 'done' && (img.file || img.existingUrl || img.uploadedUrl))
      .map(img => img.id);
    setAiSelectedIds(prev => {
      const stillValid = prev.filter(id => eligibleIds.includes(id));
      if (stillValid.length === 0 && eligibleIds.length > 0) return [eligibleIds[0]];
      return stillValid;
    });
  }, [images]);

  const toggleAIImage = (id: string) => {
    setAiSelectedIds(prev => {
      if (prev.includes(id)) return prev.filter(pid => pid !== id);
      if (prev.length >= AI_SELECT_CAP) return prev;
      return [...prev, id];
    });
  };

  const resizeImageToBase64 = async (source: File | string, maxSize = 1024): Promise<string> => {
    const isUrl = typeof source === 'string';
    let imgSrc: string;
    let cleanup: (() => void) | undefined;

    if (isUrl) {
      // Draft-restored image from storage URL — crossOrigin required for canvas.toDataURL
      // on Supabase storage URLs (same constraint as the image editor's canvas path)
      imgSrc = source;
    } else {
      // Fresh file upload — convert HEIC before canvas decode, same as before
      const converted = await convertHeicToJpeg(source);
      imgSrc = URL.createObjectURL(converted);
      cleanup = () => URL.revokeObjectURL(imgSrc);
    }

    return new Promise((resolve, reject) => {
      const img = new window.Image();
      if (isUrl) img.crossOrigin = "anonymous";
      img.onload = () => {
        cleanup?.();
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) { height = Math.round((height * maxSize) / width); width = maxSize; }
          else { width = Math.round((width * maxSize) / height); height = maxSize; }
        }
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85).split(",")[1]);
      };
      img.onerror = reject;
      img.src = imgSrc;
    });
  };

  const handleAIAssist = async () => {
    const selectedImages = aiSelectedIds
      .map(id => images.find(img => img.id === id))
      .filter((img): img is ImageItem => !!img && img.uploadStatus === 'done' && !!(img.file || img.existingUrl || img.uploadedUrl));
    if (selectedImages.length === 0) return;
    setIsAnalyzing(true);
    try {
      const imagePayloads = await Promise.all(
        selectedImages.map(async img => ({
          imageBase64: await resizeImageToBase64(img.file ?? img.existingUrl ?? img.uploadedUrl!),
          mimeType: "image/jpeg" as const,
        }))
      );
      const { data, error } = await supabase.functions.invoke("ai-listing-assistant", {
        body: { images: imagePayloads, additionalContext: aiAdditionalContext.trim() || undefined },
      });
      if (error) {
        let msg = error.message;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        try { const body = await (error as any).context?.json?.(); if (body?.error) msg = body.error; } catch { /* ignore */ }
        throw new Error(msg);
      }
      if (data.title)        form.setValue("title", data.title, { shouldValidate: true });
      if (data.description)  form.setValue("description", data.description, { shouldValidate: true });
      if (data.category)     form.setValue("category", data.category, { shouldValidate: true });
      if (data.tags)         form.setValue("tags", data.tags, { shouldValidate: true });
      if (data.tax_category) form.setValue("taxCategory", data.tax_category, { shouldValidate: true });
      // ~2g CO2 per image — rough estimate, scales with image count
      if (user) supabase.from("ai_usage").insert({ artist_id: user.id, estimated_grams_co2: 2.0 * selectedImages.length }).then(() => {});
      toast({ title: "Listing details filled in!", description: "Assistant suggestions applied — review and edit before posting." });
    } catch (err) {
      toast({ title: "Listing assistant failed", description: getErrorMessage(err, "Could not analyze your image. Please fill in details manually."), variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Creates the item record once all uploads are confirmed done.
  const createItemRecord = async (data: FormValues, imageUrls: string[], videoUrl?: string | null) => {
    try {
      setIsSubmitting(true);

      const { data: newItem, error: itemError } = await supabase
        .from("items")
        .insert({
          artist_id: user!.id, title: data.title, description: data.description,
          price: data.price, free_shipping: data.freeShipping,
          weight_oz: data.freeShipping ? null : data.weightOz,
          length_in: data.freeShipping ? null : data.lengthIn,
          width_in: data.freeShipping ? null : data.widthIn,
          height_in: data.freeShipping ? null : data.heightIn,
          quantity: data.quantity, category: data.category,
          tax_category: data.taxCategory,
          tags: data.tags || null, image_url: imageUrls[0], status: "active",
          video_url: videoUrl || null,
        })
        .select().single();

      if (itemError) throw new Error(itemError.message);

      await supabase.from("item_images").insert(
        imageUrls.map((url, index) => ({ item_id: newItem.id, url, display_order: index, is_cover: index === 0 }))
      );

      if (attachedStoryIds.size > 0) {
        await supabase.from("item_stories").insert(
          Array.from(attachedStoryIds).map((storyId, index) => ({ item_id: newItem.id, story_id: storyId, display_order: index }))
        );
      }

      if (linkedAddonIds.size > 0) {
        await supabase.from("item_addons").insert(
          Array.from(linkedAddonIds).map((addonItemId) => ({ item_id: newItem.id, addon_item_id: addonItemId }))
        );
      }

      toast({ title: "Listing created!", description: "Your item is now live." });
      clearDraft();
      form.reset();
      setImages([]);
      setVideo(null);
      pendingFormDataRef.current = null;
      onSuccess?.(newItem?.id);
    } catch (err) {
      toast({ title: "Failed to create listing", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const onSubmit = async (data: FormValues) => {
    if (!user) { toast({ title: "Not logged in", variant: "destructive" }); return; }
    if (images.length === 0) { toast({ title: "Please add at least one image", variant: "destructive" }); return; }
    if (images.some(img => img.uploadStatus === 'converting')) {
      toast({ title: "Still converting a photo", description: "Please wait a moment for it to finish before creating the listing." });
      return;
    }

    setIsSubmitting(true);
    pendingFormDataRef.current = data;

    // Build URL map: pre-seed existing (duplicate) URLs and any already-uploaded images.
    const urlMap: Record<string, string> = {};
    images.forEach(img => {
      if (img.existingUrl) {
        urlMap[img.id] = img.existingUrl;
      } else if (img.uploadStatus === 'done' && img.uploadedUrl) {
        urlMap[img.id] = img.uploadedUrl;
      }
    });

    // Upload images that aren't already done (never includes existing-URL images).
    // 'converting' images are excluded — they're blocked earlier above, but guard here too.
    const toUpload = images.filter(img => img.uploadStatus !== 'done' && img.uploadStatus !== 'converting');
    if (toUpload.length > 0) {
      setImages(prev => prev.map(img =>
        img.uploadStatus !== 'done' ? { ...img, uploadStatus: 'uploading' } : img
      ));

      const results = await Promise.allSettled(
        toUpload.map(img => uploadFile(img.file!, "images"))
      );

      let failCount = 0;
      toUpload.forEach((img, i) => {
        const r = results[i];
        if (r.status === 'fulfilled') {
          urlMap[img.id] = r.value;
        } else {
          failCount++;
        }
      });

      setImages(prev => prev.map(img => {
        if (urlMap[img.id] && img.uploadStatus === 'uploading') {
          return { ...img, uploadStatus: 'done', uploadedUrl: urlMap[img.id] };
        }
        if (img.uploadStatus === 'uploading') {
          return { ...img, uploadStatus: 'error' };
        }
        return img;
      }));

      if (failCount > 0) {
        toast({
          title: `${toUpload.length - failCount} of ${toUpload.length} photos uploaded`,
          description: "Tap the retry icon on the failed ones",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }
    }

    // Video upload
    let videoUrl: string | null = video?.existingUrl ?? video?.uploadedUrl ?? null;
    if (video && video.file && video.uploadStatus !== 'done') {
      setVideo(prev => prev ? { ...prev, uploadStatus: 'uploading' } : prev);
      try {
        const url = await uploadFile(video.file, "videos");
        videoUrl = url;
        setVideo(prev => prev ? { ...prev, uploadStatus: 'done', uploadedUrl: url } : prev);
      } catch (err) {
        setVideo(prev => prev ? { ...prev, uploadStatus: 'error' } : prev);
        toast({
          title: "Video upload failed",
          description: "Tap the retry icon on the video to try again",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }
    }

    // All uploads succeeded — build ordered URL list and create the item record
    const imageUrls = images.map(img => urlMap[img.id] ?? '').filter(Boolean);
    await createItemRecord(data, imageUrls, videoUrl);
  };

  // Retries a single failed image upload. If this completes the last failure,
  // auto-proceeds to item creation using the stored form data.
  const handleRetryImage = async (id: string) => {
    const img = images.find(i => i.id === id);
    if (!img?.file || !pendingFormDataRef.current) return;

    setImages(prev => prev.map(i => i.id === id ? { ...i, uploadStatus: 'uploading' } : i));

    try {
      const url = await uploadFile(img.file, "images");

      let shouldProceed = false;
      let finalImages: ImageItem[] = [];
      setImages(prev => {
        const next = prev.map(i =>
          i.id === id ? { ...i, uploadStatus: 'done' as const, uploadedUrl: url } : i
        );
        if (next.every(i => i.uploadStatus === 'done')) {
          shouldProceed = true;
          finalImages = next;
        }
        return next;
      });

      if (shouldProceed && (!video || video.uploadStatus === 'done')) {
        const imageUrls = finalImages.map(i => i.existingUrl ?? i.uploadedUrl ?? '').filter(Boolean);
        await createItemRecord(pendingFormDataRef.current!, imageUrls, video?.existingUrl ?? video?.uploadedUrl ?? null);
      }
    } catch (err) {
      setImages(prev => prev.map(i => i.id === id ? { ...i, uploadStatus: 'error' } : i));
      toast({ title: "Retry failed", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  // Retries the video upload. If images are already all done, auto-proceeds to item creation.
  const handleRetryVideo = async () => {
    if (!video?.file || !pendingFormDataRef.current) return;

    setVideo(prev => prev ? { ...prev, uploadStatus: 'uploading' } : prev);
    try {
      const url = await uploadFile(video.file, "videos");
      setVideo(prev => prev ? { ...prev, uploadStatus: 'done', uploadedUrl: url } : prev);

      if (images.every(i => i.uploadStatus === 'done')) {
        const imageUrls = images.map(i => i.existingUrl ?? i.uploadedUrl ?? '').filter(Boolean);
        await createItemRecord(pendingFormDataRef.current!, imageUrls, url);
      }
    } catch (err) {
      setVideo(prev => prev ? { ...prev, uploadStatus: 'error' } : prev);
      toast({ title: "Video retry failed", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files);
    e.target.value = ""; // reset synchronously before async work
    const remaining = MAX_IMAGES - images.length;

    files.slice(0, remaining).forEach(file => {
      if (file.size > 25 * 1024 * 1024) {
        toast({
          title: "Photo too large",
          description: `"${file.name}" exceeds 25 MB. Try a smaller file or export at lower resolution.`,
          variant: "destructive",
        });
        return;
      }

      // Add a placeholder immediately so the artist sees something happening
      const placeholderId = `converting-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setImages(prev => [...prev, {
        id: placeholderId,
        file,
        preview: "", // empty — placeholder renders spinner
        uploadStatus: 'converting' as const,
      }]);

      // Convert HEIC before creating the object URL — Edge/Chrome can't display raw HEIC
      convertHeicToJpeg(file)
        .then(converted => {
          // Replace placeholder with the real converted image
          setImages(prev => prev.map(img =>
            img.id === placeholderId
              ? { ...img, file: converted, preview: URL.createObjectURL(converted), uploadStatus: 'uploading' }
              : img
          ));
          // Upload immediately — don't wait for form submission
          return uploadImageImmediately(placeholderId, converted);
        })
        .catch(err => {
          // Remove placeholder on error
          setImages(prev => prev.filter(img => img.id !== placeholderId));
          toast({ title: "Could not load image or upload failed", description: getErrorMessage(err), variant: "destructive" });
        });
    });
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
    setVideo({ file: processed, preview: URL.createObjectURL(processed), uploadStatus: 'pending' });
    uploadVideoImmediately(processed);
  };

  const removeImage = (id: string) => {
    setImages(prev => {
      const img = prev.find(i => i.id === id);
      if (img) {
        URL.revokeObjectURL(img.preview);
        // Only clean up files this session actually uploaded (uploadedUrl).
        // existingUrl covers both a duplicated-from item's live images (which
        // must never be touched) and draft-restored images — since those two
        // cases aren't distinguishable here, existingUrl is left alone.
        if (img.uploadedUrl) deleteFromStorage(img.uploadedUrl);
      }
      return prev.filter(i => i.id !== id);
    });
  };

  const removeVideo = () => {
    if (video) {
      URL.revokeObjectURL(video.preview);
      if (video.uploadedUrl) deleteFromStorage(video.uploadedUrl);
      setVideo(null);
    }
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

  const handleEditApply = (updated: EditedImage) => {
    if (updated.editorSettings) setLastEditorSettings(updated.editorSettings);
    setImages(prev => prev.map(img => {
      if (img.id !== updated.id) return img;
      // This slot's previous upload (if any) is about to be superseded by a
      // freshly uploaded edited version — clean it up now rather than leaving
      // it orphaned, same as removing an image outright.
      if (img.uploadedUrl) deleteFromStorage(img.uploadedUrl);
      return { ...updated, uploadStatus: 'pending', uploadedUrl: undefined, existingUrl: undefined };
    }));
    setEditingImage(null);
    // Re-upload the edited version immediately — the file has changed since the
    // last upload (if any), so the previous uploadedUrl no longer matches it.
    if (updated.file) uploadImageImmediately(updated.id, updated.file);
  };

  return (
    <>
    <Form {...form}>
      <form
        // noValidate: route all validation through zod/react-hook-form instead of
        // native HTML5 constraints (e.g. min="0.01" on price) — the two used to
        // fail independently, and a native constraint failure blocks the submit
        // event before React ever sees it, silently leaving the panel open with
        // just a small native tooltip and no toast/FormMessage feedback.
        noValidate
        onSubmit={form.handleSubmit(onSubmit, () => {
          toast({
            title: "Can't create listing yet",
            description: "Please fix the highlighted fields before saving.",
            variant: "destructive",
          });
        })}
        className="space-y-6 p-4 bg-slate-100 rounded-xl"
      >

        {hasDraft && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
            <p className="text-sm text-amber-800">Draft restored — your progress including uploaded photos has been saved.</p>
            <button
              type="button"
              className="text-xs text-amber-600 hover:text-amber-800 underline flex-shrink-0"
              onClick={() => { clearDraft(); form.reset(); setImages([]); }}
            >
              Discard
            </button>
          </div>
        )}

        {/* Images */}
        <div className="space-y-2">
          <FormLabel>
            Images <span className="text-red-500">*</span>
            <span className="text-gray-600 font-normal ml-2 text-xs">({images.length}/{MAX_IMAGES})</span>
          </FormLabel>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={images.map(img => img.id)} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-8 gap-2 mb-2">
                {images.map((img, index) => {
                  const aiSelectionIndex = aiSelectedIds.indexOf(img.id);
                  return (
                    <SortableImage
                      key={img.id}
                      image={img}
                      index={index}
                      onRemove={removeImage}
                      onEdit={setEditingImage}
                      onRetry={handleRetryImage}
                      aiSelectionIndex={aiSelectionIndex === -1 ? null : aiSelectionIndex}
                      aiAtCap={aiSelectedIds.length >= AI_SELECT_CAP}
                      onToggleAI={toggleAIImage}
                    />
                  );
                })}
                {images.length < MAX_IMAGES && (
                  <>
                    {/* Library picker — all devices */}
                    <label className="border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center aspect-square cursor-pointer hover:border-gray-300 transition-colors">
                      <Image size={20} className="text-gray-400 mb-1" />
                      <span className="text-xs text-gray-600">Library</span>
                      <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={handleImageUpload} />
                    </label>
                    {/* Camera capture — mobile/tablet only; desktops hide this tile.
                        `capture` is ignored on devices that don't support it, falling
                        back to the normal file picker, so no feature-detection needed. */}
                    <label className="md:hidden border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center aspect-square cursor-pointer hover:border-gray-300 transition-colors">
                      <Camera size={20} className="text-gray-400 mb-1" />
                      <span className="text-xs text-gray-600">Take Photo</span>
                      <input type="file" accept="image/*,.heic,.heif" capture="environment" className="hidden" onChange={handleImageUpload} />
                    </label>
                  </>
                )}

                {/* Video — lives in the same grid as photos, not part of the sortable
                    image set. Custom play/stop button (no native scrub bar) makes it
                    actually playable in place, so there's no icon implying an action
                    that doesn't work. */}
                {video ? (
                  <div className="relative aspect-square rounded overflow-hidden border border-gray-200 bg-black">
                    <video
                      ref={videoElRef}
                      src={video.preview}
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
                    {video.uploadStatus === 'uploading' && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50 pointer-events-none">
                        <Loader2 size={20} className="text-white animate-spin" />
                      </div>
                    )}
                    {video.uploadStatus === 'error' && (
                      <button
                        type="button"
                        onClick={handleRetryVideo}
                        title="Retry video upload"
                        className="absolute top-1 left-1 flex items-center gap-1 bg-red-500 hover:bg-red-600 text-white text-xs px-1.5 py-0.5 rounded-full transition-colors"
                      >
                        <RotateCcw size={11} /> Retry
                      </button>
                    )}
                    {video.uploadStatus === 'done' && (
                      <div className="absolute top-1 left-1 flex items-center gap-1 bg-green-500 text-white text-xs px-1.5 py-0.5 rounded-full pointer-events-none">
                        <Check size={11} />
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
          <FormDescription>
            Upload up to {MAX_IMAGES} images and one video (max 20 seconds, 50MB). Drag photos to reorder — first image is the cover.
          </FormDescription>
        </div>

        {/* AI Assist */}
        {images.some((img) => img.uploadStatus === 'done' && (img.file || img.existingUrl || img.uploadedUrl)) && (
          <div className="bg-[#D1E8E2] border border-[#A9D6E5] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#4A90A4] flex items-center gap-1.5">
                  <Sparkles size={15} /> Listing Assistant
                </p>
                <p className="text-xs text-[#4A90A4]/70 mt-0.5">Select up to {AI_SELECT_CAP} photos to analyze — tap the <strong>+</strong> on any uploaded photo. {aiSelectedIds.length} selected.</p>
              </div>
              <Button type="button" size="sm" disabled={isAnalyzing} onClick={handleAIAssist} className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white flex-shrink-0">
                {isAnalyzing ? <><Loader2 size={14} className="mr-1.5 animate-spin" /> Analyzing...</> : <><Sparkles size={14} className="mr-1.5" /> Auto-fill</>}
              </Button>
            </div>
            <div className="space-y-1">
              <Textarea
                value={aiAdditionalContext}
                onChange={(e) => setAiAdditionalContext(e.target.value.slice(0, AI_CONTEXT_MAX_LEN))}
                placeholder="Anything the photos don't show? (materials, technique, exact measurements, care instructions, the story behind it...)"
                className="min-h-16 text-sm bg-white/60"
                maxLength={AI_CONTEXT_MAX_LEN}
              />
              <div className="flex justify-between items-baseline">
                <p className="text-xs text-[#4A90A4]/70">Optional — helps the assistant get details right that aren't visible in your photos</p>
                <span className={`text-xs tabular-nums ${aiAdditionalContext.length >= AI_CONTEXT_MAX_LEN ? "text-red-500" : "text-[#4A90A4]/70"}`}>
                  {aiAdditionalContext.length}/{AI_CONTEXT_MAX_LEN}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Title */}
        <FormField control={form.control} name="title" render={({ field }) => (
          <FormItem>
            <FormLabel>Item Title</FormLabel>
            <FormControl><Input placeholder="Enter item title" {...field} /></FormControl>
            <FormDescription>Give your item a descriptive name.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Description */}
        <FormField control={form.control} name="description" render={({ field }) => (
          <FormItem>
            <FormLabel>Description</FormLabel>
            <FormControl><Textarea placeholder="Describe your item in detail..." className="min-h-32" {...field} /></FormControl>
            <FormDescription>Include materials, dimensions, and special features.</FormDescription>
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
              <FormControl><Input type="number" min="1" step="1" {...field} onFocus={(e) => e.target.select()} onWheel={(e) => e.currentTarget.blur()} /></FormControl>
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
            <FormDescription>Help buyers find your item with relevant tags. Write your title and description first, then use "Suggest SEO Tags" to add more.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Stories */}
        <ItemStoriesSection
          availableStories={availableStories}
          attachedStoryIds={attachedStoryIds}
          isLoadingStories={isLoadingStories}
          onToggle={toggleStory}
          attachedLabel="will be attached"
        />

        {/* Add-ons */}
        <ItemAddonsSection
          availableAddons={availableAddons}
          linkedAddonIds={linkedAddonIds}
          isLoadingAddons={isLoadingAddons}
          onToggle={toggleAddon}
          linkedLabel="will be suggested"
        />

        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={() => onSuccess?.()}>Cancel</Button>
          <Button type="submit" disabled={isSubmitting} className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
            {isSubmitting ? <><Loader2 size={16} className="mr-2 animate-spin" /> Creating...</> : "Create Listing"}
          </Button>
        </div>
        {lastSavedAt && (
          <p className="text-xs text-gray-400 text-right mt-1">
            Draft auto-saved at {lastSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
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

export default CreateItemForm;
