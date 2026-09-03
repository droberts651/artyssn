import { useState, useEffect, useCallback, useRef } from "react";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { compressImage, convertHeicToJpeg } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
import { formatLongDate } from "@/lib/dateUtils";
import StoryBlockEditor, { StoryBlock, TextBlock, StepBlock, QuoteBlock } from "@/components/StoryBlockEditor";
import { useUndoableState } from "@/hooks/useUndoableState";
import { useStoryDraft } from "@/hooks/useStoryDraft";
import AIStoryAssistant from "@/components/AIStoryAssistant";
import StoryPreview from "@/components/StoryPreview";
import StoryContent from "@/components/StoryContent";
import ScaledPreview from "@/components/ScaledPreview";
import { useMatchedHeight } from "@/hooks/useMatchedHeight";
import BannerEditor from "@/components/BannerEditor";
import {
  Plus,
  Loader2,
  BookOpen,
  Pencil,
  Trash2,
  X,
  Save,
  FileEdit,
  ChevronDown,
  ChevronUp,
  Upload,
  Eye,
  EyeOff,
  Leaf,
  Heart,
  LayoutGrid,
  Wrench,
  Layers,
  MoreHorizontal,
  Undo2,
  Redo2,
  Tag,
  Search,
  type LucideIcon,
} from "lucide-react";

type Story = {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  blocks: StoryBlock[] | null;
  story_type: string | null;
  cover_image_url: string | null;
  is_published: boolean | null;
  slug: string | null;
  created_at: string | null;
  updated_at: string | null;
};

const STORY_TYPES: { value: string; label: string; description: string; color: string; icon: LucideIcon }[] = [
  { value: "material",   label: "Material source",    description: "Where your materials come from",    color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: Leaf },
  { value: "display",    label: "Display suggestions",description: "How to display or use the item",    color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: LayoutGrid },
  { value: "collection", label: "Collection notes",   description: "About a series or collection",      color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: Layers },
  { value: "care",       label: "Care instructions",  description: "How to care for the item",          color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: Heart },
  { value: "process",    label: "Process notes",      description: "How the item was made",             color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: Wrench },
  { value: "source",     label: "Source story",       description: "The story behind the raw materials",color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: BookOpen },
  { value: "other",      label: "Other",              description: "Anything else you'd like to share", color: "bg-[#EEF5F8] text-[#1A4A5C]", icon: MoreHorizontal },
];

const getType = (value: string | null) =>
  STORY_TYPES.find((t) => t.value === value) || STORY_TYPES[STORY_TYPES.length - 1];

const slugify = (text: string) =>
  text.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim();

const emptyForm = {
  title: "",
  summary: "",
  content: "",
  story_type: "source",
  slug: "",
  is_published: false,
};

type ArtistItem = {
  id: string;
  title: string;
  image_url: string | null;
};

interface StoryCardProps {
  story: Story;
  expandedId: string | null;
  onToggleExpand: (id: string) => void;
  onEdit: (story: Story) => void;
  onDelete: (id: string) => void;
  onTogglePublish: (story: Story) => void;
  onPreview: (story: Story) => void;
  onApplyToItems: (story: Story) => void;
}

const StoryCard = ({ story, expandedId, onToggleExpand, onEdit, onDelete, onTogglePublish, onPreview, onApplyToItems }: StoryCardProps) => {
  const type = getType(story.story_type);
  const TypeIcon = type.icon;
  const isExpanded = expandedId === story.id;

  return (
    <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
      <div
        className="px-3 py-2 flex items-center gap-2 cursor-pointer hover:bg-[#EEF5F8] transition-colors"
        onClick={() => onToggleExpand(story.id)}
      >
        <TypeIcon size={12} className="text-[#4A90A4] flex-shrink-0" />
        <span className="flex-1 text-sm font-medium text-gray-800 truncate min-w-0">{story.title}</span>
        {story.is_published ? (
          <span className="text-xs font-medium px-1.5 py-0.5 rounded-full border border-[#2D6A4F] text-[#2D6A4F] flex-shrink-0">Published</span>
        ) : (
          <span className="text-xs font-medium px-1.5 py-0.5 rounded-full border border-amber-600 text-amber-700 flex-shrink-0">Draft</span>
        )}
        {isExpanded
          ? <ChevronUp size={13} className="text-gray-400 flex-shrink-0" />
          : <ChevronDown size={13} className="text-gray-400 flex-shrink-0" />}
      </div>
      {isExpanded && (
        <div className="px-3 pb-3 pt-2 border-t border-gray-100 space-y-3">
          {story.cover_image_url && (
            <div className="w-full h-32 rounded overflow-hidden bg-gray-100">
              <img src={story.cover_image_url} alt="Cover" loading="lazy" className="w-full h-full object-cover" />
            </div>
          )}
          {story.summary && (
            <p className="text-xs text-gray-600 italic">"{story.summary}"</p>
          )}
          {story.blocks && story.blocks.length > 0 && (
            <div className="space-y-0.5">
              {story.blocks.map((block, i) => (
                <p key={i} className="text-xs text-gray-600">
                  {block.type === "text" && `Text — "${(block as TextBlock).content?.slice(0, 60)}..."`}
                  {block.type === "image" && "Image block"}
                  {block.type === "video" && "Video block"}
                  {block.type === "step" && `Step — "${(block as StepBlock).title}"`}
                  {block.type === "quote" && `Pull quote — "${(block as QuoteBlock).content?.slice(0, 60)}..."`}
                  {block.type === "divider" && "— Divider —"}
                </p>
              ))}
            </div>
          )}
          {story.slug && <p className="text-xs text-gray-600 font-mono">/stories/{story.slug}</p>}
          <div className="flex items-center justify-between pt-1">
            <p className="text-xs text-gray-600">Updated {formatLongDate(story.updated_at ?? story.created_at ?? new Date().toISOString())}</p>
            <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => onPreview(story)} className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors" title="Preview story page">
                <BookOpen size={13} />
              </button>
              <button onClick={() => onTogglePublish(story)} className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors" title={story.is_published ? "Unpublish" : "Publish"}>
                {story.is_published ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
              <button onClick={() => onApplyToItems(story)} className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors" title="Apply to items">
                <Tag size={13} />
              </button>
              <button onClick={() => onEdit(story)} className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors" title="Edit">
                <Pencil size={13} />
              </button>
              <button onClick={() => onDelete(story.id)} className="p-1 rounded text-gray-600 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete">
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Lets an artist attach/detach one story across many of their items at once,
// from the story's own card — an alternate, additive path to the same
// item_stories relationship CreateItemForm/EditItemForm already manage
// per-item. Pre-checks whatever's already attached so this doubles as a
// "where is this story currently used" view, and unchecking removes it.
interface ApplyToItemsModalProps {
  story: Story;
  userId: string;
  onClose: () => void;
  // Called after a "Publish now" toast action succeeds, so the parent's
  // story list (is_published badge, etc.) doesn't go stale behind this
  // modal's own local state.
  onPublished: () => void;
}

const ApplyToItemsModal = ({ story, userId, onClose, onPublished }: ApplyToItemsModalProps) => {
  const [items, setItems] = useState<ArtistItem[]>([]);
  const [initiallyAttached, setInitiallyAttached] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        const [itemsRes, attachedRes] = await Promise.all([
          supabase.from("items").select("id, title, image_url").eq("artist_id", userId).order("created_at", { ascending: false }),
          supabase.from("item_stories").select("item_id").eq("story_id", story.id),
        ]);
        if (itemsRes.error) throw itemsRes.error;
        if (attachedRes.error) throw attachedRes.error;
        if (cancelled) return;

        setItems(itemsRes.data || []);
        const attachedIds = new Set((attachedRes.data || []).map((r) => r.item_id as string));
        setInitiallyAttached(attachedIds);
        setChecked(new Set(attachedIds));
      } catch (err) {
        if (!cancelled) {
          toast({ title: "Failed to load items", description: getErrorMessage(err), variant: "destructive" });
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [story.id, userId]);

  const toggleItem = (itemId: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId); else next.add(itemId);
      return next;
    });
  };

  const hasChanges = () => {
    if (checked.size !== initiallyAttached.size) return true;
    for (const id of checked) if (!initiallyAttached.has(id)) return true;
    return false;
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const toAdd = [...checked].filter((id) => !initiallyAttached.has(id));
      const toRemove = [...initiallyAttached].filter((id) => !checked.has(id));

      // Removed first — a plain delete of exactly the rows that changed,
      // nothing to compute.
      if (toRemove.length > 0) {
        const { error } = await supabase
          .from("item_stories")
          .delete()
          .eq("story_id", story.id)
          .in("item_id", toRemove);
        if (error) throw error;
      }

      // Newly attached — each item's display_order must append after
      // whatever stories it already has, not assume 0, so this never
      // collides with or reorders any OTHER story already on that item.
      // One batched fetch of existing item_stories rows for just these
      // items, counted client-side, instead of a query per item.
      if (toAdd.length > 0) {
        const { data: existingRows, error: countError } = await supabase
          .from("item_stories")
          .select("item_id")
          .in("item_id", toAdd);
        if (countError) throw countError;

        const existingCounts = new Map<string, number>();
        for (const row of existingRows || []) {
          existingCounts.set(row.item_id, (existingCounts.get(row.item_id) ?? 0) + 1);
        }

        const rows = toAdd.map((itemId) => ({
          item_id: itemId,
          story_id: story.id,
          display_order: existingCounts.get(itemId) ?? 0,
        }));
        const { error: insertError } = await supabase.from("item_stories").insert(rows);
        if (insertError) throw insertError;
      }

      const parts: string[] = [];
      if (toAdd.length > 0) parts.push(`Applied to ${toAdd.length} item${toAdd.length === 1 ? "" : "s"}`);
      if (toRemove.length > 0) parts.push(`removed from ${toRemove.length} item${toRemove.length === 1 ? "" : "s"}`);
      toast({ title: parts.join(", ") || "No changes made" });

      // Attaching an unpublished story doesn't fail — it's a perfectly valid
      // way to line items up ahead of publishing — but it's easy to miss that
      // nothing will actually show on those item pages yet, so flag it here
      // rather than let it be a silent surprise.
      if (toAdd.length > 0 && !story.is_published) {
        toast({
          title: "This story is still a draft",
          description: "It won't appear on any item's page until you publish it.",
          action: (
            <ToastAction altText="Publish now" onClick={handlePublishNow}>
              Publish now
            </ToastAction>
          ),
        });
      }

      onClose();
    } catch (err) {
      toast({ title: "Failed to update items", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishNow = async () => {
    const { error } = await supabase.from("artist_stories").update({ is_published: true }).eq("id", story.id);
    if (error) {
      toast({ title: "Failed to publish", description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    toast({ title: "Story published!", description: "It's now visible on the items it's attached to." });
    onPublished();
  };

  const filteredItems = items.filter((i) => i.title.toLowerCase().includes(searchQuery.toLowerCase()));

  // Act on whatever's currently visible under the search filter, not the
  // full item list — so filtering to e.g. "maple" and hitting Select all
  // only selects the matching items, leaving everything else as it was.
  const selectAllFiltered = () => {
    setChecked((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) next.add(item.id);
      return next;
    });
  };

  const deselectAllFiltered = () => {
    setChecked((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) next.delete(item.id);
      return next;
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg flex flex-col max-h-[85dvh] overflow-hidden">
        <DialogHeader className="pb-3 border-b border-gray-100">
          <DialogTitle className="text-base font-semibold text-gray-800 truncate">
            Apply "{story.title}" to items
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-500">
            Select which listings should show this story. Uncheck an item to remove it.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto py-2">
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 size={20} className="animate-spin text-gray-400" />
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-sm text-gray-500">You don't have any listings yet.</p>
              <p className="text-xs text-gray-600 mt-1">Create an item first, then come back to attach this story.</p>
            </div>
          ) : (
            <>
              <div className="relative mb-2">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search your items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#4A90A4] focus:border-[#4A90A4] bg-white"
                />
              </div>
              {filteredItems.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">No items match your search.</p>
              ) : (
                <>
                  <div className="flex items-center justify-between px-1 mb-1.5">
                    <span className="text-xs text-gray-500">
                      {filteredItems.length} item{filteredItems.length === 1 ? "" : "s"}
                    </span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={selectAllFiltered} className="text-xs text-[#4A90A4] hover:underline">
                        Select all
                      </button>
                      <span className="text-gray-300">·</span>
                      <button type="button" onClick={deselectAllFiltered} className="text-xs text-[#4A90A4] hover:underline">
                        Deselect all
                      </button>
                    </div>
                  </div>
                <div className="space-y-1">
                  {filteredItems.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-gray-50 cursor-pointer"
                    >
                      <Checkbox
                        checked={checked.has(item.id)}
                        onCheckedChange={() => toggleItem(item.id)}
                      />
                      <img
                        src={item.image_url || ""}
                        alt=""
                        className="w-10 h-10 rounded object-cover flex-shrink-0 bg-gray-100"
                      />
                      <span className="text-sm text-gray-800 truncate">{item.title}</span>
                    </label>
                  ))}
                </div>
                </>
              )}
            </>
          )}
        </div>

        <DialogFooter className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancel</Button>
          <Button
            onClick={handleSave}
            disabled={isSaving || isLoading || !hasChanges()}
            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
          >
            {isSaving ? <><Loader2 size={14} className="mr-2 animate-spin" /> Saving...</> : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const ArtistStoriesPage = () => {
  const { user, profile } = useAuthStore();
  const [stories, setStories] = useState<Story[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [formData, setFormData] = useState(emptyForm);
  const {
    state: blocks,
    setState: setBlocks,
    undo: undoBlocks,
    redo: redoBlocks,
    canUndo: canUndoBlocks,
    canRedo: canRedoBlocks,
    reset: resetBlocks,
  } = useUndoableState<StoryBlock[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [existingCoverUrl, setExistingCoverUrl] = useState<string | null>(null);
  const [coverEditorSrc, setCoverEditorSrc] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewingStory, setPreviewingStory] = useState<Story | null>(null);
  const [applyingStory, setApplyingStory] = useState<Story | null>(null);
  const [shopLogoUrl, setShopLogoUrl] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string | null>(null);
  const { hasDraft, readDraft, saveDraft, clearDraft } = useStoryDraft(user?.id);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const { refA: formPanelRef, refB: previewPanelRef, matchedHeight: storyPanelMatchedHeight } = useMatchedHeight();
  // Snapshot of {formData, blocks, coverUrl} captured the moment the form opens
  // (emptyForm/[]/null for a new story, or the real story's data when editing) —
  // hasChanges compares the live state against this to know whether closing
  // needs a confirmation, the same way CreateItemForm/EditItemForm use
  // react-hook-form's isDirty against defaultValues.
  const baselineRef = useRef<string>("");

  const hasChanges = () =>
    coverFile !== null ||
    JSON.stringify({ formData, blocks, coverUrl: existingCoverUrl }) !== baselineRef.current;

  useEffect(() => {
    if (!user) return;
    supabase
      .from("artist_accounts")
      .select("shop_logo_url, store_name")
      .eq("user_id", user.id)
      .single()
      .then(({ data }) => {
        setShopLogoUrl(data?.shop_logo_url ?? null);
        setStoreName(data?.store_name ?? null);
      });
  }, [user?.id]);

  const fetchStories = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("artist_stories")
        .select("*")
        .eq("artist_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      // blocks is stored as jsonb (Json in the generated types) but is always
      // written/read as StoryBlock[] by this app — same convention as
      // profiles.bio_blocks.
      setStories((data || []) as unknown as Story[]);
    } catch (err: unknown) {
      toast({ title: "Failed to load stories", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  // Ctrl/Cmd+Z (and Shift/Y for redo) undoes block-editor changes — layout,
  // width, crop ratio, add/remove/reorder — none of which are text input, so
  // the browser's native undo (which does already work for title/summary/
  // caption text) never sees them. Skipped while focus is in a text-editable
  // field so it doesn't fight with that native undo.
  useEffect(() => {
    if (!showForm) return;

    const isTextEditable = (el: Element | null): boolean => {
      if (!el) return false;
      if (el.tagName === "TEXTAREA") return true;
      if (el.tagName === "INPUT") {
        const type = (el as HTMLInputElement).type;
        return !["range", "checkbox", "radio", "button", "submit", "file", "color"].includes(type);
      }
      return (el as HTMLElement).isContentEditable ?? false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      if (isTextEditable(document.activeElement)) return;

      e.preventDefault();
      if (e.shiftKey) redoBlocks();
      else undoBlocks();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showForm, undoBlocks, redoBlocks]);

  // Debounced draft autosave — new stories only. An existing story being
  // edited already lives in the database; there's no "draft" state for it,
  // and autosaving edit-in-progress changes would risk half-finished edits
  // looking like they're already live.
  useEffect(() => {
    if (!showForm || editingId || !user) return;
    const timer = setTimeout(() => {
      saveDraft({ formData, blocks, coverUrl: existingCoverUrl });
    }, 1500);
    return () => clearTimeout(timer);
  }, [formData, blocks, existingCoverUrl, showForm, editingId, user?.id]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === "title") updated.slug = slugify(value);
      return updated;
    });
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    convertHeicToJpeg(file)
      .then((converted) => {
        // Open the banner editor for crop/reframe rather than using the raw file
        setCoverEditorSrc(URL.createObjectURL(converted));
      })
      .catch((err) => {
        toast({ title: "Could not load image", description: getErrorMessage(err), variant: "destructive" });
      });
  };

  const handleCoverEditorConfirm = (croppedFile: File) => {
    if (coverEditorSrc) URL.revokeObjectURL(coverEditorSrc);
    setCoverEditorSrc(null);
    setCoverFile(croppedFile);
    setCoverPreview(URL.createObjectURL(croppedFile));
  };

  const handleCoverEditorCancel = () => {
    if (coverEditorSrc) URL.revokeObjectURL(coverEditorSrc);
    setCoverEditorSrc(null);
  };

  const removeCover = () => {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview(null);
    setExistingCoverUrl(null);
  };

  const handleEdit = (story: Story) => {
    const editFormData = {
      title: story.title,
      summary: story.summary || "",
      content: story.content,
      story_type: story.story_type || STORY_TYPES[0].value,
      slug: story.slug || slugify(story.title),
      is_published: story.is_published ?? false,
    };
    setEditingId(story.id);
    setFormData(editFormData);
    resetBlocks(story.blocks || []);
    setExistingCoverUrl(story.cover_image_url);
    setCoverFile(null);
    setCoverPreview(null);
    setShowForm(true);
    baselineRef.current = JSON.stringify({ formData: editFormData, blocks: story.blocks || [], coverUrl: story.cover_image_url });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openNewStoryForm = () => {
    setEditingId(null);
    setFormData(emptyForm);
    resetBlocks([]);
    setCoverFile(null);
    setCoverPreview(null);
    setExistingCoverUrl(null);
    baselineRef.current = JSON.stringify({ formData: emptyForm, blocks: [], coverUrl: null });
    setShowForm(true);
  };

  const handleContinueDraft = () => {
    const draft = readDraft();
    if (!draft) return;
    setEditingId(null);
    setFormData(draft.formData);
    resetBlocks(draft.blocks);
    setExistingCoverUrl(draft.coverUrl);
    setCoverFile(null);
    setCoverPreview(null);
    // Baseline = the restored content itself, not empty — closing again right
    // away without further edits shouldn't re-prompt, since nothing beyond
    // what's already saved in the draft would be lost.
    baselineRef.current = JSON.stringify({ formData: draft.formData, blocks: draft.blocks, coverUrl: draft.coverUrl });
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
    resetBlocks([]);
    setCoverFile(null);
    setCoverPreview(null);
    setExistingCoverUrl(null);
  };

  const handleCancelClick = () => {
    if (hasChanges()) {
      setShowDiscardDialog(true);
    } else {
      handleCancel();
    }
  };

  const uploadCover = async (file: File): Promise<string> => {
    file = await compressImage(file, { maxWidth: 1600 });
    const ext = file.name.split(".").pop();
    const fileName = `stories/${user!.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("item-media")
      .upload(fileName, file, { cacheControl: "31536000", upsert: false });
    if (error) throw new Error(`Cover upload failed: ${error.message}`);
    const { data } = supabase.storage.from("item-media").getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleSave = async () => {
    if (!user) return;
    if (!formData.title.trim()) {
      toast({ title: "Please add a title", variant: "destructive" });
      return;
    }
    if (!formData.summary.trim()) {
      toast({ title: "Please add a short summary", variant: "destructive" });
      return;
    }
    if (blocks.length === 0) {
      toast({ title: "Please add at least one content block", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      let coverUrl = existingCoverUrl;
      if (coverFile) coverUrl = await uploadCover(coverFile);

      const payload = {
        title: formData.title,
        summary: formData.summary,
        content: formData.summary, // keep content in sync with summary for fallback
        blocks: blocks,
        story_type: formData.story_type,
        slug: formData.slug || slugify(formData.title),
        is_published: formData.is_published,
        cover_image_url: coverUrl,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { error } = await supabase
          .from("artist_stories")
          .update(payload)
          .eq("id", editingId);
        if (error) throw error;
        toast({ title: "Story updated!" });
      } else {
        const { error } = await supabase
          .from("artist_stories")
          .insert({ ...payload, artist_id: user.id });
        if (error) throw error;
        toast({ title: "Story created!" });
        clearDraft();
      }

      handleCancel();
      fetchStories();
    } catch (err: unknown) {
      toast({ title: "Failed to save story", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this story? It will be removed from any listings it's attached to.")) return;
    const { error } = await supabase.from("artist_stories").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      toast({ title: "Story deleted" });
      setStories((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const handleTogglePublish = async (story: Story) => {
    const { error } = await supabase
      .from("artist_stories")
      .update({ is_published: !story.is_published })
      .eq("id", story.id);

    if (error) {
      toast({ title: "Failed to update", variant: "destructive" });
    } else {
      toast({
        title: story.is_published ? "Story unpublished" : "Story published!",
        description: story.is_published
          ? "Story is now hidden from product pages"
          : "Story is now visible on product pages",
      });
      fetchStories();
    }
  };

  const filteredStories = selectedTypes.length === 0
    ? stories
    : stories.filter((s) => selectedTypes.includes(s.story_type ?? ""));

  const groupedStories = STORY_TYPES
    .map((t) => ({ type: t, stories: filteredStories.filter((s) => s.story_type === t.value) }))
    .filter((g) => g.stories.length > 0);

  const displayCover = coverPreview || existingCoverUrl;

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className={`container-custom ${showForm ? "max-w-7xl" : "max-w-4xl"}`}>

          {/* Header */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-[#4A90A4]">Story Library</h1>
              <p className="text-gray-700 mt-1">
                Write once, attach to any listing. Each story gets its own page.
              </p>
            </div>
            {!showForm && (
              <Button
                className="mt-4 md:mt-0 bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                onClick={openNewStoryForm}
              >
                <Plus size={16} className="mr-2" /> New Story
              </Button>
            )}
          </div>

          {!showForm && hasDraft && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <FileEdit size={16} className="text-amber-600 flex-shrink-0" />
                <p className="text-sm text-amber-800 font-medium">
                  You have an unsaved story draft
                </p>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <button type="button" onClick={handleContinueDraft} className="text-sm text-amber-700 font-medium hover:text-amber-900 underline">
                  Continue draft →
                </button>
                <button type="button" onClick={clearDraft} className="text-xs text-amber-500 hover:text-amber-700">
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* Create / Edit Form — side by side with a sticky live preview on lg+ */}
          {showForm && (
          <div className="lg:grid lg:grid-cols-5 lg:gap-8">
            <div className="lg:col-span-2 bg-white rounded-lg shadow-sm mb-8 lg:mb-0 border-l-4 border-[#4A90A4] flex flex-col">
              {/* Independently scrollable on lg+, capped to the preview's
                  natural height (via useMatchedHeight) so this is where the
                  real scrollbar lives — the preview stays uncapped/unscrolled
                  at its full natural height. The scrollbar's job isn't to
                  reveal hidden content, it's to let the artist manually
                  re-align this panel with the preview as they drift apart
                  while editing (this panel is a different width and carries
                  labels/help text the preview doesn't). Same pattern as the
                  bio editor. */}
              <div
                ref={formPanelRef}
                className="p-6 lg:overflow-y-auto lg:overscroll-contain"
                style={storyPanelMatchedHeight ? { maxHeight: storyPanelMatchedHeight } : undefined}
              >
              <h2 className="text-lg font-semibold text-[#4A90A4] mb-6">
                {editingId ? "Edit Story" : "Create New Story"}
              </h2>

              <div className="space-y-6">

                {/* Story Type */}
                <div className="space-y-2">
                  <Label htmlFor="story_type">Story Type</Label>
                  <select
                    id="story_type"
                    name="story_type"
                    value={formData.story_type}
                    onChange={handleChange}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {STORY_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label} — {type.description}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Cover Image */}
                <div className="space-y-2">
                  <Label>Cover Image</Label>
                  {displayCover ? (
                    <div className="relative w-full h-48 rounded-lg overflow-hidden border border-gray-200">
                      <img src={displayCover} alt="Cover" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={removeCover}
                        className="absolute top-2 right-2 bg-white rounded-full p-1 shadow text-red-500"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <label className="border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center h-36 cursor-pointer hover:border-gray-300 transition-colors">
                      <Upload size={24} className="text-gray-600 mb-2" />
                      <span className="text-sm text-gray-500">Upload a cover image</span>
                      <span className="text-xs text-gray-600 mt-1">Appears at the top of your story page</span>
                      <input type="file" accept="image/*,.heic,.heif" className="hidden" onChange={handleCoverUpload} />
                    </label>
                  )}
                </div>

                {/* Title */}
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    name="title"
                    value={formData.title}
                    onChange={handleChange}
                    placeholder='e.g. "The storm-felled maple" or "Caring for your wooden bowl"'
                  />
                </div>

                {/* Slug */}
                <div className="space-y-2">
                  <Label htmlFor="slug">
                    Page URL
                    <span className="text-gray-600 font-normal ml-2 text-xs">auto-generated from title</span>
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600 whitespace-nowrap">/stories/</span>
                    <Input
                      id="slug"
                      name="slug"
                      value={formData.slug}
                      onChange={handleChange}
                      placeholder="the-storm-felled-maple"
                      className="font-mono text-sm"
                    />
                  </div>
                </div>

                {/* Summary */}
                <div className="space-y-2">
                  <Label htmlFor="summary">
                    Short Summary
                    <span className="text-gray-600 font-normal ml-2 text-xs">shown in the accordion on product pages</span>
                  </Label>
                  <Textarea
                    id="summary"
                    name="summary"
                    value={formData.summary}
                    onChange={handleChange}
                    placeholder='e.g. "Hand wash with mild soap and dry immediately. No dishwasher."'
                    className="min-h-20"
                  />
                  <div className="flex justify-between">
                    <p className="text-xs text-gray-600">
                      Keep this to 1–2 sentences. Customers click through for the full story.
                    </p>
                    <p className="text-xs text-gray-600">{formData.summary.length} chars</p>
                  </div>
                </div>

                {/* AI Story Assistant */}
                <AIStoryAssistant
                  storyType={formData.story_type}
                  storyTitle={formData.title}
                  artistName={profile?.full_name || "Artist"}
                  hasExistingBlocks={blocks.length > 0}
                  onApply={(summary, aiBlocks) => {
                    setFormData((prev) => ({ ...prev, summary }));
                    setBlocks(aiBlocks);
                  }}
                />

                {/* Block Editor */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>
                      Story Content
                      <span className="text-gray-600 font-normal ml-2 text-xs">shown on your story page — add blocks below</span>
                    </Label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={undoBlocks}
                        disabled={!canUndoBlocks}
                        title="Undo (Ctrl+Z)"
                        className="p-1.5 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                      >
                        <Undo2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={redoBlocks}
                        disabled={!canRedoBlocks}
                        title="Redo (Ctrl+Shift+Z)"
                        className="p-1.5 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                      >
                        <Redo2 size={15} />
                      </button>
                    </div>
                  </div>
                  <StoryBlockEditor blocks={blocks} onChange={setBlocks} />
                </div>
              </div>
              </div>

              {/* Publish toggle — kept outside the scrollable region above so
                  it (and the actions row, below) stay reachable without
                  scrolling. */}
              <div className="flex items-center justify-between p-4 mx-6 mt-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    {formData.is_published ? "Published" : "Draft"}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formData.is_published
                      ? "This story is visible on product pages"
                      : "Save as draft — won't appear on product pages until published"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({ ...prev, is_published: !prev.is_published }))
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    formData.is_published ? "bg-[#4A90A4]" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      formData.is_published ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-3 px-6 pb-6 pt-4 mt-2 border-t border-gray-100">
  <Button variant="outline" onClick={handleCancelClick}>
    <X size={16} className="mr-2" /> Cancel
  </Button>
  <Button
    variant="outline"
    onClick={() => setShowPreview(true)}
    className="border-[#4A90A4] text-[#4A90A4] hover:bg-[#D1E8E2]"
  >
    <Eye size={16} className="mr-2" /> Preview
  </Button>
  <Button
    onClick={handleSave}
    disabled={isSaving}
    className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
  >
                    {isSaving ? (
                      <><Loader2 size={16} className="mr-2 animate-spin" /> Saving...</>
                    ) : (
                      <><Save size={16} className="mr-2" /> {editingId ? "Update Story" : "Save Story"}</>
                    )}
                  </Button>
                </div>
            </div>

            {/* Live Preview — reuses StoryContent, the exact component the real /stories/:slug
                page renders, so this isn't an approximation. Sticky on lg+ so it stays in
                view while the form (which can run long) scrolls beneath it. Always shows its
                full natural height — no cap, no scroll of its own — only the editor card
                (left) scrolls internally. Still measured via previewPanelRef so
                useMatchedHeight can cap the editor to this panel's natural height. */}
            <div className="lg:col-span-3">
              <div className="lg:sticky lg:top-6">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-gray-800">Live Preview</h2>
                  <p className="text-sm text-gray-500">This is exactly how your story will appear</p>
                </div>
                <div ref={previewPanelRef} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                  {blocks.length === 0 ? (
                    <div className="py-16 text-center text-gray-500">
                      <p className="text-sm">Add content blocks above to see a live preview of your story here.</p>
                    </div>
                  ) : (
                    // Rendered at the real story page's reference width (its
                    // widest section is max-w-6xl, 1152px) and scaled down to
                    // fit this narrower column — otherwise the exact same
                    // component reflows text differently at column width than
                    // it would on the real page, throwing off the image/text
                    // balance. Same fix as the bio editor's preview.
                    <ScaledPreview referenceWidth={1152}>
                      <StoryContent
                        title={formData.title}
                        summary={formData.summary}
                        content={formData.content}
                        storyType={formData.story_type}
                        coverImageUrl={coverPreview || existingCoverUrl}
                        blocks={blocks}
                        artistId={user?.id ?? null}
                        artistName={profile?.full_name || "Artist"}
                        storeName={storeName}
                        avatarUrl={profile?.avatar_url ?? null}
                        shopLogoUrl={shopLogoUrl}
                        relatedItems={[]}
                        onBack={() => {}}
                      />
                    </ScaledPreview>
                  )}
                </div>
              </div>
            </div>
          </div>
          )}

          {/* Filter Bar + Stories List — hidden while the editor is open */}
          {!showForm && stories.length > 0 && (
            <div className="flex gap-3 flex-wrap mb-6">
              <button
                onClick={() => setSelectedTypes([])}
                className={`flex items-center justify-center gap-2 w-32 px-3 py-2.5 rounded-lg font-medium transition-colors border bg-[#4A90A4] text-white border-[#4A90A4] ${
                  selectedTypes.length === 0 ? "ring-2 ring-offset-1 ring-[#4A90A4]" : ""
                }`}
              >
                <span className="text-sm leading-none">All</span>
                <span className="text-xs opacity-75">({stories.length})</span>
              </button>
              {STORY_TYPES.filter((t) =>
                stories.some((s) => s.story_type === t.value)
              ).map((type) => {
                const TypeIcon = type.icon;
                return (
                  <button
                    key={type.value}
                    onClick={() => setSelectedTypes((prev) =>
                      prev.includes(type.value)
                        ? prev.filter((v) => v !== type.value)
                        : [...prev, type.value]
                    )}
                    className={`flex items-center gap-2 w-32 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors border border-transparent ${type.color} ${
                      selectedTypes.includes(type.value)
                        ? "!bg-[#1A4A5C] !text-white ring-2 ring-offset-1 ring-[#1A4A5C]"
                        : "hover:bg-[#D8ECF2]"
                    }`}
                  >
                    <TypeIcon size={24} strokeWidth={1.75} className="flex-shrink-0" />
                    <span className="leading-tight text-left">{type.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Stories List — hidden while the editor is open */}
          {!showForm && (isLoading ? (
            <div className="flex justify-center items-center py-24">
              <LoadingSpinner />
            </div>
          ) : filteredStories.length === 0 ? (
            <div className="bg-neutral-100 rounded-lg shadow-sm p-12 text-center">
              <BookOpen size={48} className="mx-auto text-gray-300 mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                {stories.length === 0 ? "Your story library is empty" : "No stories in this category"}
              </h3>
              <p className="text-gray-500 mb-6 max-w-md mx-auto">
                {stories.length === 0
                  ? "Start by writing a story about your materials, process, or the inspiration behind your work."
                  : "Try selecting a different category above."}
              </p>
              {stories.length === 0 && (
                <Button
                  className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                  onClick={() => setShowForm(true)}
                >
                  <Plus size={16} className="mr-2" /> Write Your First Story
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {groupedStories.map(({ type, stories: group }) => {
                const SectionIcon = type.icon;
                return (
                  <div key={type.value}>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full ${type.color}`}>
                        <SectionIcon size={13} strokeWidth={2} />
                        {type.label}
                      </span>
                      <span className="text-xs text-gray-500">{group.length} {group.length === 1 ? "story" : "stories"}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pl-4 border-l-2 border-gray-100">
                      {group.map((story) => (
                        <StoryCard
                          key={story.id}
                          story={story}
                          expandedId={expandedId}
                          onToggleExpand={(id) => setExpandedId(expandedId === id ? null : id)}
                          onEdit={handleEdit}
                          onDelete={handleDelete}
                          onTogglePublish={handleTogglePublish}
                          onPreview={(s) => setPreviewingStory(s)}
                          onApplyToItems={(s) => setApplyingStory(s)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        </div>

{showPreview && user && (
  <StoryPreview
    title={formData.title}
    summary={formData.summary}
    content={formData.content}
    story_type={formData.story_type}
    cover_image_url={coverPreview || existingCoverUrl}
    blocks={blocks}
    artistId={user.id}
    storyId={editingId}
    artistName={profile?.full_name || "Artist"}
    storeName={storeName}
    avatarUrl={profile?.avatar_url}
    shopLogoUrl={shopLogoUrl}
    onClose={() => setShowPreview(false)}
  />
)}
{previewingStory && user && (
  <StoryPreview
    title={previewingStory.title}
    summary={previewingStory.summary ?? ""}
    content={previewingStory.content}
    story_type={previewingStory.story_type || STORY_TYPES[0].value}
    cover_image_url={previewingStory.cover_image_url}
    blocks={previewingStory.blocks ?? []}
    artistId={user.id}
    storyId={previewingStory.id}
    artistName={profile?.full_name || "Artist"}
    storeName={storeName}
    avatarUrl={profile?.avatar_url}
    shopLogoUrl={shopLogoUrl}
    onClose={() => setPreviewingStory(null)}
  />
)}
{applyingStory && user && (
  <ApplyToItemsModal
    story={applyingStory}
    userId={user.id}
    onClose={() => setApplyingStory(null)}
    onPublished={fetchStories}
  />
)}
{coverEditorSrc && (
  <BannerEditor
    src={coverEditorSrc}
    onConfirm={handleCoverEditorConfirm}
    onCancel={handleCoverEditorCancel}
  />
)}

{/* Unsaved Changes Dialog */}
<AlertDialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
  <AlertDialogContent>
    <AlertDialogTitle>Discard changes?</AlertDialogTitle>
    <AlertDialogDescription>
      You have unsaved changes. Are you sure you want to discard them?
    </AlertDialogDescription>
    <div className="flex justify-end gap-3">
      <button
        onClick={() => {
          setShowDiscardDialog(false);
          if (editingId) {
            // No draft-autosave for an existing story — attempt a real save.
            // handleSave already shows a toast and keeps the form open on
            // validation failure, so there's no silent no-op here.
            handleSave();
          } else {
            // The debounced autosave effect below cleans up its pending timer
            // whenever showForm changes — including the moment this closes
            // the form — so a save still mid-debounce would otherwise be
            // cancelled before it ever writes. Flush synchronously instead of
            // relying on that timer to have already fired.
            saveDraft({ formData, blocks, coverUrl: existingCoverUrl });
            handleCancel();
          }
        }}
        className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-md hover:bg-gray-50"
      >
        {editingId ? "Save Changes" : "Save Draft"}
      </button>
      <AlertDialogAction
        onClick={() => {
          setShowDiscardDialog(false);
          if (!editingId) clearDraft();
          handleCancel();
        }}
        className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
      >
        Discard Changes
      </AlertDialogAction>
    </div>
  </AlertDialogContent>
</AlertDialog>
</>
);
};

export default ArtistStoriesPage;

