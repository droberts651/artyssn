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
import { X, Image, Loader2, GripVertical, BookOpen, Plus, Check, Pencil } from "lucide-react";
import ImageEditor from "@/components/ImageEditor";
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
  title: z.string().min(3).max(100),
  description: z.string().min(10).max(1000),
  price: z.coerce.number().positive(),
  freeShipping: z.boolean(),
  weightOz: z.coerce.number().min(0.1),
  lengthIn: z.coerce.number().min(0.1),
  widthIn: z.coerce.number().min(0.1),
  heightIn: z.coerce.number().min(0.1),
  quantity: z.coerce.number().int().positive(),
  category: z.string().min(1, { message: "Please select a category" }),
  tags: z.string().optional(),
  status: z.string(),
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
  process:    "Process notes",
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

type Item = {
  id: string;
  title: string;
  price: number;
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
};

type SortableImageItem = {
  id: string;
  url: string;
  isNew: boolean;
  file?: File;
};

type ArtistStory = {
  id: string;
  title: string;
  summary: string | null;
  story_type: string;
  is_published: boolean;
};

// Sortable image tile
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
      className={`relative aspect-square rounded overflow-hidden border ${
        image.isNew ? "border-blue-400 border-dashed" : "border-gray-200"
      } bg-gray-50`}
    >
      <img
        src={image.url}
        alt={`Image ${index + 1}`}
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
      {image.isNew && index !== 0 && (
        <div className="absolute bottom-0 left-0 right-0 bg-blue-500 text-white text-xs text-center py-0.5">
          New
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

const EditItemForm = ({
  item,
  onSuccess,
}: {
  item: Item;
  onSuccess?: () => void;
}) => {
  const [allImages, setAllImages] = useState<SortableImageItem[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingImage, setEditingImage] = useState<{ id: string; file: File; preview: string } | null>(null);

  // Stories state
  const [availableStories, setAvailableStories] = useState<ArtistStory[]>([]);
  const [attachedStoryIds, setAttachedStoryIds] = useState<Set<string>>(new Set());
  const [isLoadingStories, setIsLoadingStories] = useState(true);
  const [categorySuggestions, setCategorySuggestions] = useState<string[]>(STARTER_CATEGORIES);

  const { user } = useAuthStore();

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: item.title,
      description: item.description || "",
      price: item.price,
      freeShipping: item.free_shipping || false,
      weightOz: item.weight_oz || 8,
      lengthIn: item.length_in || 12,
      widthIn: item.width_in || 9,
      heightIn: item.height_in || 4,
      quantity: item.quantity,
      category: item.category,
      tags: item.tags || "",
      status: item.status,
    },
  });

  // Load existing images
  useEffect(() => {
    const fetchImages = async () => {
      setIsLoadingImages(true);
      const { data, error } = await supabase
        .from("item_images")
        .select("id, url, display_order, is_cover")
        .eq("item_id", item.id)
        .order("display_order");

      if (!error && data && data.length > 0) {
        setAllImages(data.map(img => ({
          id: img.id,
          url: img.url,
          isNew: false,
        })));
      } else {
        setAllImages([{
          id: "legacy-cover",
          url: item.image_url,
          isNew: false,
        }]);
      }
      setIsLoadingImages(false);
    };

    fetchImages();
  }, [item.id]);

  // Load artist's stories and which ones are already attached
  useEffect(() => {
    const fetchStories = async () => {
      if (!user) return;
      setIsLoadingStories(true);
      try {
        // All stories by this artist
        const { data: stories } = await supabase
          .from("artist_stories")
          .select("id, title, summary, story_type, is_published")
          .eq("artist_id", user.id)
          .order("created_at", { ascending: false });

        setAvailableStories(stories || []);

        // Stories already attached to this item
        const { data: attached } = await supabase
          .from("item_stories")
          .select("story_id")
          .eq("item_id", item.id);

        setAttachedStoryIds(
          new Set((attached || []).map((a: any) => a.story_id))
        );
      } catch (err: any) {
        console.error("Failed to load stories:", err.message);
      } finally {
        setIsLoadingStories(false);
      }
    };

    fetchStories();
  }, [user, item.id]);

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

  const toggleStory = async (story: ArtistStory) => {
    const isCurrentlyAttached = attachedStoryIds.has(story.id);
  
    // If attaching a draft story, prompt to publish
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
          toast({
            title: "Failed to publish story",
            description: getErrorMessage(error),
            variant: "destructive",
          });
          return;
        }
  
        // Update local state to reflect published
        setAvailableStories(prev =>
          prev.map(s => s.id === story.id ? { ...s, is_published: true } : s)
        );
  
        toast({ title: "Story published!" });
      }
    }
  
    // Toggle attachment regardless
    setAttachedStoryIds(prev => {
      const next = new Set(prev);
      if (next.has(story.id)) {
        next.delete(story.id);
      } else {
        next.add(story.id);
      }
      return next;
    });
  };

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
      const newFiles = Array.from(e.target.files).slice(0, remaining);
      const newItems: SortableImageItem[] = newFiles.map(file => ({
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
      if (img?.isNew && img.url.startsWith("blob:")) {
        URL.revokeObjectURL(img.url);
      }
      return prev.filter(i => i.id !== id);
    });
  };

  const handleEditImage = (img: SortableImageItem) => {
    // Adapt to the format ImageEditor expects — use url as preview, dummy File for name only
    setEditingImage({
      id: img.id,
      file: new File([], img.url.split("/").pop() || "image.jpg", { type: "image/jpeg" }),
      preview: img.url,
    });
  };

  const handleEditApply = (updated: { id: string; file: File; preview: string }) => {
    setAllImages(prev => prev.map(img =>
      img.id === updated.id
        ? { id: updated.id, url: updated.preview, isNew: true, file: updated.file }
        : img
    ));
    setEditingImage(null);
  };

  const uploadFile = async (file: File): Promise<string> => {
    file = await compressImage(file, { maxWidth: 1600 });
    const ext = file.name.split(".").pop();
    const fileName = `images/${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage
      .from("item-media")
      .upload(fileName, file, { upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    const { data } = supabase.storage.from("item-media").getPublicUrl(fileName);
    return data.publicUrl;
  };

  const onSubmit = async (data: FormValues) => {
    if (!user) return;
    if (allImages.length === 0) {
      toast({ title: "Please keep at least one image", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      // Upload any new images
      const resolvedImages = await Promise.all(
        allImages.map(async (img) => {
          if (img.isNew && img.file) {
            const url = await uploadFile(img.file);
            return { ...img, url };
          }
          return img;
        })
      );

      // Rebuild item_images
      await supabase.from("item_images").delete().eq("item_id", item.id);
      await supabase.from("item_images").insert(
        resolvedImages.map((img, index) => ({
          item_id: item.id,
          url: img.url,
          display_order: index,
          is_cover: index === 0,
        }))
      );

      // Update item record
      const { error: itemError } = await supabase
        .from("items")
        .update({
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
          // Auto-restore to active when artist adds stock back after sold_out
          status: data.status === "sold_out" && data.quantity > 0 ? "active" : data.status,
          image_url: resolvedImages[0].url,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      if (itemError) throw new Error(itemError.message);

      // Rebuild item_stories — delete all then re-insert selected
      await supabase.from("item_stories").delete().eq("item_id", item.id);

      if (attachedStoryIds.size > 0) {
        const storyInserts = Array.from(attachedStoryIds).map((storyId, index) => ({
          item_id: item.id,
          story_id: storyId,
          display_order: index,
        }));
        await supabase.from("item_stories").insert(storyInserts);
      }

      toast({
        title: "Listing updated!",
        description: "Your changes have been saved.",
      });

      onSuccess?.();
    } catch (err: any) {
      toast({
        title: "Failed to update listing",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pb-6">

        {/* Images */}
        <div className="space-y-2">
          <FormLabel>
            Images
            <span className="text-gray-400 font-normal ml-2 text-xs">
              ({allImages.length}/{MAX_IMAGES})
            </span>
          </FormLabel>
          {isLoadingImages ? (
            <div className="flex items-center gap-2 text-gray-400 py-4">
              <Loader2 size={16} className="animate-spin" />
              <span className="text-sm">Loading images...</span>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={allImages.map(img => img.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {allImages.map((img, index) => (
                    <SortableImage
                      key={img.id}
                      image={img}
                      index={index}
                      onRemove={handleRemove}
                      onEdit={handleEditImage}
                    />
                  ))}
                  {allImages.length < MAX_IMAGES && (
                    <label className="border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center aspect-square cursor-pointer hover:border-gray-300 transition-colors">
                      <Image size={20} className="text-gray-400 mb-1" />
                      <span className="text-xs text-gray-400">Add</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handleAddImages}
                      />
                    </label>
                  )}
                </div>
              </SortableContext>
            </DndContext>
          )}
          <FormDescription>
            Drag to reorder — first image is the cover. Up to {MAX_IMAGES} images.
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
            <FormControl>
              <Textarea className="min-h-32" {...field} />
            </FormControl>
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
                    list="category-suggestions-edit"
                    placeholder="e.g. Ceramics, Jewelry, Woodworking…"
                    {...field}
                  />
                  <datalist id="category-suggestions-edit">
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
            <FormDescription>Help buyers find your item with relevant tags.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* Status */}
        <FormField control={form.control} name="status" render={({ field }) => (
          <FormItem>
            <FormLabel>Listing Status</FormLabel>
            <FormControl>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...field}
              >
                <option value="active">Active — visible to buyers</option>
                <option value="inactive">Inactive — hidden from buyers</option>
              </select>
            </FormControl>
            <FormDescription>
              Set to inactive to temporarily hide this listing without deleting it.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )} />

        {/* ---- STORIES SECTION ---- */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <div>
              <FormLabel className="flex items-center gap-2">
                <BookOpen size={16} className="text-[#4A90A4]" />
                Attach Stories
              </FormLabel>
              <p className="text-xs text-gray-400 mt-0.5">
                Stories appear as an accordion on your product page.
                Only published stories are shown to customers.
              </p>
            </div>
          </div>

          {isLoadingStories ? (
            <div className="flex items-center gap-2 text-gray-400 py-3">
              <Loader2 size={14} className="animate-spin" />
              <span className="text-sm">Loading stories...</span>
            </div>
          ) : availableStories.length === 0 ? (
           <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center">
  <BookOpen size={24} className="mx-auto text-gray-300 mb-2" />
  <p className="text-sm text-gray-500 mb-2">
    You haven't written any stories yet.
  </p>
  
   <a href="/artist/stories"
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
                      isAttached
                        ? "border-[#4A90A4] bg-[#f0f9f9]"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    {/* Checkbox indicator */}
                    <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors ${
                      isAttached ? "bg-[#4A90A4]" : "border-2 border-gray-300"
                    }`}>
                      {isAttached && <Check size={12} className="text-white" />}
                    </div>

                    {/* Story info */}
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
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {story.title}
                      </p>
                      {story.summary && (
                        <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">
                          {story.summary}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {attachedStoryIds.size > 0 && (
            <p className="text-xs text-[#4A90A4] font-medium">
              {attachedStoryIds.size} stor{attachedStoryIds.size === 1 ? "y" : "ies"} attached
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
              <><Loader2 size={16} className="mr-2 animate-spin" /> Saving...</>
            ) : (
              "Save Changes"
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
  );
};

export default EditItemForm;

