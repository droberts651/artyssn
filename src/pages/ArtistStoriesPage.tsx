import { useState, useEffect, useCallback } from "react";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { compressImage } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
import { formatLongDate } from "@/lib/dateUtils";
import StoryBlockEditor, { StoryBlock, TextBlock, StepBlock, QuoteBlock } from "@/components/StoryBlockEditor";
import AIStoryAssistant from "@/components/AIStoryAssistant";
import StoryPreview from "@/components/StoryPreview";
import {
  Plus,
  Loader2,
  BookOpen,
  Pencil,
  Trash2,
  X,
  Save,
  ChevronDown,
  ChevronUp,
  Upload,
  Eye,
  EyeOff,
  Leaf,
  Heart,
  Frame,
  Hammer,
  Layers,
  MoreHorizontal,
  type LucideIcon,
} from "lucide-react";

type Story = {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  blocks: StoryBlock[] | null;
  story_type: string;
  cover_image_url: string | null;
  is_published: boolean;
  slug: string | null;
  created_at: string;
  updated_at: string;
};

const STORY_TYPES: { value: string; label: string; description: string; color: string; icon: LucideIcon }[] = [
  { value: "material",   label: "Material source",    description: "Where your materials come from",    color: "bg-[#1A4A5C] text-white",      icon: Leaf },
  { value: "care",       label: "Care instructions",  description: "How to care for the item",          color: "bg-[#D8ECF2] text-[#1A4A5C]", icon: Heart },
  { value: "display",    label: "Display suggestions",description: "How to display or use the item",    color: "bg-[#3D6B7A] text-white",      icon: Frame },
  { value: "process",    label: "Process notes",      description: "How the item was made",             color: "bg-[#1A4A5C] text-white",      icon: Hammer },
  { value: "collection", label: "Collection notes",   description: "About a series or collection",      color: "bg-[#D8ECF2] text-[#1A4A5C]", icon: Layers },
  { value: "source",     label: "Source story",       description: "The story behind the raw materials",color: "bg-[#3D6B7A] text-white",      icon: BookOpen },
  { value: "other",      label: "Other",              description: "Anything else you'd like to share", color: "bg-[#EEF5F8] text-[#2C3E4C]",  icon: MoreHorizontal },
];

const getType = (value: string) =>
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

const ArtistStoriesPage = () => {
  const { user, profile } = useAuthStore();
  const [stories, setStories] = useState<Story[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState("all");
  const [formData, setFormData] = useState(emptyForm);
  const [blocks, setBlocks] = useState<StoryBlock[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [existingCoverUrl, setExistingCoverUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);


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
      setStories(data || []);
    } catch (err: unknown) {
      toast({ title: "Failed to load stories", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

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
    if (e.target.files?.[0]) {
      const file = e.target.files[0];
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const removeCover = () => {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview(null);
    setExistingCoverUrl(null);
  };

  const handleEdit = (story: Story) => {
    setEditingId(story.id);
    setFormData({
      title: story.title,
      summary: story.summary || "",
      content: story.content,
      story_type: story.story_type,
      slug: story.slug || slugify(story.title),
      is_published: story.is_published,
    });
    setBlocks(story.blocks || []);
    setExistingCoverUrl(story.cover_image_url);
    setCoverFile(null);
    setCoverPreview(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
    setBlocks([]);
    setCoverFile(null);
    setCoverPreview(null);
    setExistingCoverUrl(null);
  };

  const uploadCover = async (file: File): Promise<string> => {
    file = await compressImage(file, { maxWidth: 1600 });
    const ext = file.name.split(".").pop();
    const fileName = `stories/${user!.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("item-media")
      .upload(fileName, file, { upsert: false });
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

  const filteredStories = stories.filter(
    (s) => filterType === "all" || s.story_type === filterType
  );

  const groupedStories = STORY_TYPES
    .map((t) => ({ type: t, stories: filteredStories.filter((s) => s.story_type === t.value) }))
    .filter((g) => g.stories.length > 0);

  const displayCover = coverPreview || existingCoverUrl;

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-4xl">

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
                onClick={() => setShowForm(true)}
              >
                <Plus size={16} className="mr-2" /> New Story
              </Button>
            )}
          </div>

          {/* Create / Edit Form */}
          {showForm && (
            <div className="bg-white rounded-lg shadow-sm p-6 mb-8 border-l-4 border-[#4A90A4]">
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
                      <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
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
                  <Label>
                    Story Content
                    <span className="text-gray-600 font-normal ml-2 text-xs">shown on your story page — add blocks below</span>
                  </Label>
                  <StoryBlockEditor blocks={blocks} onChange={setBlocks} />
                </div>

                {/* Publish toggle */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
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
                <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
  <Button variant="outline" onClick={handleCancel}>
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
            </div>
          )}

          {/* Filter Bar */}
          {stories.length > 0 && (
            <div className="flex gap-2 flex-wrap mb-6">
              <button
                onClick={() => setFilterType("all")}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  filterType === "all"
                    ? "bg-[#4A90A4] text-white"
                    : "bg-white text-gray-600 hover:bg-gray-50 border"
                }`}
              >
                All ({stories.length})
              </button>
              {STORY_TYPES.filter((t) =>
                stories.some((s) => s.story_type === t.value)
              ).map((type) => {
                const TypeIcon = type.icon;
                return (
                  <button
                    key={type.value}
                    onClick={() => setFilterType(type.value)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                      filterType === type.value
                        ? "bg-[#4A90A4] text-white"
                        : "bg-white text-gray-600 hover:bg-gray-50 border"
                    }`}
                  >
                    <TypeIcon size={12} strokeWidth={2} />
                    {type.label} ({stories.filter((s) => s.story_type === type.value).length})
                  </button>
                );
              })}
            </div>
          )}

          {/* Stories List */}
          {isLoading ? (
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
          ) : filterType !== "all" ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4 items-start">
              {filteredStories.map((story) => {
                const type = getType(story.story_type);
                const TypeIcon = type.icon;
                return (
                  <div key={story.id} className="bg-neutral-100 rounded-lg shadow-sm overflow-hidden">
                    <div
                      className="p-5 flex items-start justify-between cursor-pointer hover:bg-neutral-50 transition-colors"
                      onClick={() => setExpandedId(expandedId === story.id ? null : story.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${type.color}`}>
                            <TypeIcon size={11} strokeWidth={2} />
                            {type.label}
                          </span>
                          {story.is_published ? (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-[#2D6A4F] text-[#2D6A4F]">
                              Published
                            </span>
                          ) : (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-amber-700 text-amber-700">
                              Draft
                            </span>
                          )}
                          {story.blocks && story.blocks.length > 0 && (
                            <span className="text-xs text-gray-600">
                              {story.blocks.length} block{story.blocks.length !== 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <h3 className="font-semibold text-gray-800 text-lg">{story.title}</h3>
                      </div>
                      <div className="flex items-center gap-1 ml-4 flex-shrink-0">
                        {expandedId === story.id ? (
                          <ChevronUp size={18} className="text-gray-600" />
                        ) : (
                          <ChevronDown size={18} className="text-gray-600" />
                        )}
                      </div>
                    </div>

                    {expandedId === story.id && (
                      <div className="px-5 pb-5">
                        {story.cover_image_url && (
                          <div className="w-full h-40 rounded-lg overflow-hidden mb-4 bg-gray-100">
                            <img src={story.cover_image_url} alt="Cover" loading="lazy" className="w-full h-full object-cover" />
                          </div>
                        )}

                        {story.summary && (
                          <div className="mb-3">
                            <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-1">Accordion summary</p>
                            <div className="bg-white rounded-lg p-3">
                              <p className="text-sm text-gray-600 italic">"{story.summary}"</p>
                            </div>
                          </div>
                        )}

                        {story.blocks && story.blocks.length > 0 && (
                          <div className="mb-4">
                            <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-1">Content blocks</p>
                            <div className="bg-white rounded-lg p-3 space-y-1">
                              {story.blocks.map((block, i) => (
                                <p key={i} className="text-xs text-gray-500">
                                  {block.type === "text" && `Text — "${(block as TextBlock).content?.slice(0, 60)}..."`}
                                  {block.type === "image" && "Image block"}
                                  {block.type === "video" && "Video block"}
                                  {block.type === "step" && `Step — "${(block as StepBlock).title}"`}
                                  {block.type === "quote" && `Pull quote — "${(block as QuoteBlock).content?.slice(0, 60)}..."`}
                                  {block.type === "divider" && "— Divider —"}
                                </p>
                              ))}
                            </div>
                          </div>
                        )}

                        {story.slug && (
                          <p className="text-xs text-gray-600 mb-4 font-mono">/stories/{story.slug}</p>
                        )}

                        <div className="flex items-center justify-between">
                          <p className="text-xs text-gray-600">
                            Updated {formatLongDate(story.updated_at)}
                          </p>
                          <div className="flex gap-2 flex-wrap">
                            <Button variant="outline" size="sm" onClick={() => handleTogglePublish(story)}>
                              {story.is_published ? (
                                <><EyeOff size={14} className="mr-1" /> Unpublish</>
                              ) : (
                                <><Eye size={14} className="mr-1" /> Publish</>
                              )}
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => handleEdit(story)}>
                              <Pencil size={14} className="mr-1" /> Edit
                            </Button>
                            <Button
                              variant="outline" size="sm"
                              className="text-red-500 border-red-200 hover:bg-red-50"
                              onClick={() => handleDelete(story.id)}
                            >
                              <Trash2 size={14} className="mr-1" /> Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-8">
              {groupedStories.map(({ type, stories: group }) => {
                const SectionIcon = type.icon;
                return (
                <div key={type.value}>
                  <div className="flex items-center gap-3 mb-3">
                    <span className={`inline-flex items-center gap-2 text-sm font-medium px-3 py-1.5 rounded-full ${type.color}`}>
                      <SectionIcon size={14} strokeWidth={2} />
                      {type.label}
                    </span>
                    <span className="text-sm text-gray-500">{group.length} {group.length === 1 ? "story" : "stories"}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4 items-start">
                    {group.map((story) => (
                        <div key={story.id} className="bg-neutral-100 rounded-lg shadow-sm overflow-hidden">
                          <div
                            className="p-5 flex items-start justify-between cursor-pointer hover:bg-neutral-50 transition-colors"
                            onClick={() => setExpandedId(expandedId === story.id ? null : story.id)}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                {story.is_published ? (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-[#2D6A4F] text-[#2D6A4F]">Published</span>
                                ) : (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-amber-700 text-amber-700">Draft</span>
                                )}
                                {story.blocks && story.blocks.length > 0 && (
                                  <span className="text-xs text-gray-600">{story.blocks.length} block{story.blocks.length !== 1 ? "s" : ""}</span>
                                )}
                              </div>
                              <h3 className="font-semibold text-gray-800 text-lg">{story.title}</h3>
                            </div>
                            <div className="flex items-center gap-1 ml-4 flex-shrink-0">
                              {expandedId === story.id
                                ? <ChevronUp size={18} className="text-gray-600" />
                                : <ChevronDown size={18} className="text-gray-600" />}
                            </div>
                          </div>

                          {expandedId === story.id && (
                            <div className="px-5 pb-5">
                              {story.cover_image_url && (
                                <div className="w-full h-40 rounded-lg overflow-hidden mb-4 bg-gray-100">
                                  <img src={story.cover_image_url} alt="Cover" loading="lazy" className="w-full h-full object-cover" />
                                </div>
                              )}
                              {story.summary && (
                                <div className="mb-3">
                                  <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-1">Accordion summary</p>
                                  <div className="bg-white rounded-lg p-3">
                                    <p className="text-sm text-gray-600 italic">"{story.summary}"</p>
                                  </div>
                                </div>
                              )}
                              {story.blocks && story.blocks.length > 0 && (
                                <div className="mb-4">
                                  <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-1">Content blocks</p>
                                  <div className="bg-white rounded-lg p-3 space-y-1">
                                    {story.blocks.map((block, i) => (
                                      <p key={i} className="text-xs text-gray-500">
                                        {block.type === "text" && `Text — "${(block as TextBlock).content?.slice(0, 60)}..."`}
                                        {block.type === "image" && "Image block"}
                                        {block.type === "video" && "Video block"}
                                        {block.type === "step" && `Step — "${(block as StepBlock).title}"`}
                                        {block.type === "quote" && `Pull quote — "${(block as QuoteBlock).content?.slice(0, 60)}..."`}
                                        {block.type === "divider" && "— Divider —"}
                                      </p>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {story.slug && (
                                <p className="text-xs text-gray-600 mb-4 font-mono">/stories/{story.slug}</p>
                              )}
                              <div className="flex items-center justify-between">
                                <p className="text-xs text-gray-600">Updated {formatLongDate(story.updated_at)}</p>
                                <div className="flex gap-2 flex-wrap">
                                  <Button variant="outline" size="sm" onClick={() => handleTogglePublish(story)}>
                                    {story.is_published ? <><EyeOff size={14} className="mr-1" /> Unpublish</> : <><Eye size={14} className="mr-1" /> Publish</>}
                                  </Button>
                                  <Button variant="outline" size="sm" onClick={() => handleEdit(story)}>
                                    <Pencil size={14} className="mr-1" /> Edit
                                  </Button>
                                  <Button variant="outline" size="sm" className="text-red-500 border-red-200 hover:bg-red-50" onClick={() => handleDelete(story.id)}>
                                    <Trash2 size={14} className="mr-1" /> Delete
                                  </Button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                    ))}
                  </div>
                </div>
              );
              })}
            </div>
          )}
        </div>
        </div>

{showPreview && (
  <StoryPreview
    title={formData.title}
    summary={formData.summary}
    story_type={formData.story_type}
    cover_image_url={coverPreview || existingCoverUrl}
    blocks={blocks}
    artistName={profile?.full_name || "Artist"}
    storeName={null}
    onClose={() => setShowPreview(false)}
  />
)}
</>
);
};

export default ArtistStoriesPage;

