import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { compressImage } from "@/lib/imageUtils";
import {
  Image, Upload, Trash2, Eye, EyeOff,
  GripVertical, Loader2, Plus, Images,
} from "lucide-react";

type HeroImage = {
  id: string;
  url: string;
  storage_path: string;
  label: string | null;
  sort_order: number;
  is_active: boolean;
  attribution_name: string | null;
  attribution_url: string | null;
};

type BrowseImage = {
  url: string;
  sourceType: "listing" | "bio" | "story";
  sourceTitle: string | null;
  artistId: string;
  artistName: string | null;
  artistShopUrl: string;
};

const AdminHeroImagesTab = () => {
  const [images, setImages] = useState<HeroImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [attributionEdits, setAttributionEdits] = useState<Record<string, { name?: string; url?: string }>>({});
  const [browserImages, setBrowserImages] = useState<BrowseImage[]>([]);
  const [browserLoading, setBrowserLoading] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserFilter, setBrowserFilter] = useState<"all" | "listing" | "bio" | "story">("all");
  const [addingUrl, setAddingUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchImages = useCallback(async () => {
    const { data } = await supabase
      .from("hero_images")
      .select("id, url, storage_path, label, sort_order, is_active, attribution_name, attribution_url")
      .order("sort_order", { ascending: true });
    setImages(data || []);
    setLoading(false);
  }, []);

  const handleSaveAttribution = async (imageId: string) => {
    const edits = attributionEdits[imageId];
    if (!edits) return;
    const { error } = await supabase
      .from("hero_images")
      .update({
        attribution_name: edits.name || null,
        attribution_url: edits.url || null,
      })
      .eq("id", imageId);
    if (error) {
      toast({ title: "Failed to save attribution", description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    toast({ title: "Attribution saved" });
    setAttributionEdits((prev) => {
      const next = { ...prev };
      delete next[imageId];
      return next;
    });
    fetchImages();
  };

  useEffect(() => { fetchImages(); }, [fetchImages]);

  const fetchBrowserImages = async () => {
    setBrowserLoading(true);
    try {
      // Get opted-out artist IDs first
      const { data: optedOut } = await supabase
        .from("artist_accounts")
        .select("user_id")
        .eq("hero_opt_out", true);
      const excludedIds = new Set((optedOut || []).map((a) => a.user_id));

      // Fetch all three image sources in parallel. artist_accounts is nested inside
      // profiles (not embedded directly on items/artist_stories) since the only FK
      // path from those tables to artist_accounts runs through profiles.id.
      const [listingsRes, storiesRes, accountsRes] = await Promise.all([
        supabase
          .from("items")
          .select(`
            id, title, image_url, artist_id,
            profiles:artist_id ( full_name, artist_accounts ( store_name ) )
          `)
          .eq("status", "active")
          .not("image_url", "is", null)
          .order("created_at", { ascending: false })
          .limit(100),

        supabase
          .from("artist_stories")
          .select(`
            id, title, cover_image_url, artist_id,
            profiles:artist_id ( full_name, artist_accounts ( store_name ) )
          `)
          .eq("is_published", true)
          .not("cover_image_url", "is", null)
          .order("created_at", { ascending: false })
          .limit(100),

        supabase
          .from("artist_accounts")
          .select("user_id, store_name, banner_image_url, profiles:user_id(full_name)")
          .not("banner_image_url", "is", null),
      ]);

      const browsed: BrowseImage[] = [];

      // Listing images
      for (const item of (listingsRes.data || []) as any[]) {
        if (excludedIds.has(item.artist_id)) continue;
        const artistName = item.profiles?.artist_accounts?.store_name || item.profiles?.full_name || null;
        browsed.push({
          url: item.image_url,
          sourceType: "listing",
          sourceTitle: item.title,
          artistId: item.artist_id,
          artistName,
          artistShopUrl: `/artists/${item.artist_id}/shop`,
        });
      }

      // Story cover images
      for (const story of (storiesRes.data || []) as any[]) {
        if (!story.artist_id || excludedIds.has(story.artist_id)) continue;
        const artistName = story.profiles?.artist_accounts?.store_name || story.profiles?.full_name || null;
        browsed.push({
          url: story.cover_image_url,
          sourceType: "story",
          sourceTitle: story.title,
          artistId: story.artist_id,
          artistName,
          artistShopUrl: `/artists/${story.artist_id}/shop`,
        });
      }

      // Bio banner images
      for (const account of (accountsRes.data || []) as any[]) {
        if (excludedIds.has(account.user_id)) continue;
        const artistName = account.store_name || account.profiles?.full_name || null;
        browsed.push({
          url: account.banner_image_url,
          sourceType: "bio",
          sourceTitle: "Bio banner",
          artistId: account.user_id,
          artistName,
          artistShopUrl: `/artists/${account.user_id}/shop`,
        });
      }

      setBrowserImages(browsed);
    } catch (err) {
      toast({ title: "Failed to load images", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setBrowserLoading(false);
    }
  };

  const handleAddToHero = async (image: BrowseImage) => {
    setAddingUrl(image.url);
    try {
      const { data: existing } = await supabase
        .from("hero_images")
        .select("id")
        .eq("url", image.url)
        .maybeSingle();

      if (existing) {
        toast({ title: "Already in hero rotation", description: "This image is already added." });
        return;
      }

      const nextOrder = images.length > 0
        ? Math.max(...images.map((i) => i.sort_order)) + 1
        : 0;

      const sourceLabel = image.sourceType === "listing" ? "Listing" : image.sourceType === "story" ? "Story" : "Bio";
      const { error } = await supabase
        .from("hero_images")
        .insert({
          url: image.url,
          // Platform-sourced images live in their original bucket, not hero-images —
          // the "platform/" prefix tells the delete handler not to touch storage for them.
          storage_path: `platform/${image.artistId}`,
          label: `${sourceLabel}: ${image.sourceTitle || ""}`,
          attribution_name: image.artistName,
          attribution_url: image.artistShopUrl,
          sort_order: nextOrder,
          is_active: true,
        });

      if (error) throw error;
      toast({ title: "Added to hero rotation", description: `Attribution set to ${image.artistName || "unknown"}` });
      fetchImages();
    } catch (err) {
      toast({ title: "Failed to add", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setAddingUrl(null);
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    for (const rawFile of Array.from(files)) {
      try {
        const file = await compressImage(rawFile, { maxWidth: 1600 });
        const ext = file.name.split(".").pop()?.toLowerCase();
        const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("hero-images")
          .upload(filename, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from("hero-images")
          .getPublicUrl(filename);

        const nextOrder = images.length > 0
          ? Math.max(...images.map((i) => i.sort_order)) + 1
          : 0;

        const { error: insertError } = await supabase
          .from("hero_images")
          .insert({
            url: publicUrl,
            storage_path: `hero-images/${filename}`,
            label: file.name.replace(/\.[^.]+$/, ""),
            sort_order: nextOrder,
            is_active: true,
          });
        if (insertError) throw insertError;

        toast({ title: `${rawFile.name} uploaded` });
      } catch (err) {
        toast({ title: "Upload failed", description: getErrorMessage(err), variant: "destructive" });
      }
    }
    setUploading(false);
    fetchImages();
  };

  const toggleActive = async (image: HeroImage) => {
    const { error } = await supabase
      .from("hero_images")
      .update({ is_active: !image.is_active })
      .eq("id", image.id);
    if (error) {
      toast({ title: "Update failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      setImages((prev) => prev.map((i) => (i.id === image.id ? { ...i, is_active: !i.is_active } : i)));
    }
  };

  const deleteImage = async (image: HeroImage) => {
    if (!confirm(`Delete "${image.label || image.url}"? This cannot be undone.`)) return;

    if (image.storage_path.startsWith("hero-images/")) {
      const filename = image.storage_path.replace("hero-images/", "");
      await supabase.storage.from("hero-images").remove([filename]);
    }

    const { error } = await supabase.from("hero_images").delete().eq("id", image.id);
    if (error) {
      toast({ title: "Delete failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      setImages((prev) => prev.filter((i) => i.id !== image.id));
      toast({ title: "Image deleted" });
    }
  };

  const handleDrop = async (targetId: string) => {
    if (!dragId || dragId === targetId) { setDragId(null); return; }

    const reordered = [...images];
    const fromIdx = reordered.findIndex((i) => i.id === dragId);
    const toIdx = reordered.findIndex((i) => i.id === targetId);
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);

    const updated = reordered.map((img, idx) => ({ ...img, sort_order: idx }));
    setImages(updated);
    setDragId(null);

    await Promise.all(
      updated.map((img) =>
        supabase.from("hero_images").update({ sort_order: img.sort_order }).eq("id", img.id)
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Hero Images</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Images that rotate on the landing page. Drag to reorder. Toggle to show/hide.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
        >
          {uploading
            ? <><Loader2 size={14} className="mr-2 animate-spin" /> Uploading...</>
            : <><Plus size={14} className="mr-2" /> Add Image</>
          }
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          className="hidden"
          onChange={(e) => handleUpload(e.target.files)}
        />
      </div>

      <div
        className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
          dragOver ? "border-[#4A90A4] bg-[#EEF5F8]" : "border-gray-200 bg-gray-50"
        }`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleUpload(e.dataTransfer.files);
        }}
      >
        <Upload size={20} className="mx-auto text-gray-400 mb-2" />
        <p className="text-sm text-gray-500">
          Drop images here or{" "}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-[#4A90A4] hover:underline"
          >
            browse to upload
          </button>
        </p>
        <p className="text-xs text-gray-400 mt-1">JPG, PNG, WebP — recommended 1600×900px or wider</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={20} className="animate-spin text-[#4A90A4]" />
        </div>
      ) : images.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <Image size={32} className="mx-auto mb-2 opacity-40" />
          <p className="text-sm">No hero images yet — upload one above</p>
        </div>
      ) : (
        <div className="space-y-2">
          {images.map((image, idx) => (
            <div
              key={image.id}
              draggable
              onDragStart={() => setDragId(image.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(image.id)}
              className={`bg-white rounded-xl border p-3 transition-all ${
                !image.is_active ? "opacity-50" : ""
              } ${dragId === image.id ? "border-[#4A90A4] shadow-sm" : "border-gray-100"}`}
            >
              <div className="flex items-center gap-3">
                <GripVertical size={16} className="text-gray-300 cursor-grab flex-shrink-0" />

                <div
                  className="w-20 h-12 rounded-lg bg-cover bg-center flex-shrink-0 bg-gray-100"
                  style={{ backgroundImage: `url(${image.url})` }}
                />

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {image.label || `Image ${idx + 1}`}
                  </p>
                  <p className="text-xs text-gray-400">
                    Position {idx + 1} · {image.is_active ? "Showing" : "Hidden"}
                  </p>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    title={image.is_active ? "Hide from rotation" : "Show in rotation"}
                    onClick={() => toggleActive(image)}
                    className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    {image.is_active
                      ? <Eye size={15} className="text-[#4A90A4]" />
                      : <EyeOff size={15} className="text-gray-400" />
                    }
                  </button>
                  <button
                    type="button"
                    title="Delete image"
                    onClick={() => deleteImage(image)}
                    className="p-2 rounded-lg hover:bg-red-50 transition-colors"
                  >
                    <Trash2 size={15} className="text-gray-400 hover:text-red-500" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 mt-3 pt-3 border-t border-gray-50">
                <p className="text-xs font-medium text-gray-500">Attribution (optional)</p>
                <input
                  type="text"
                  value={attributionEdits[image.id]?.name ?? image.attribution_name ?? ""}
                  onChange={(e) => setAttributionEdits((prev) => ({
                    ...prev,
                    [image.id]: { ...prev[image.id], name: e.target.value },
                  }))}
                  placeholder="Artist or photographer name"
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                />
                <input
                  type="text"
                  value={attributionEdits[image.id]?.url ?? image.attribution_url ?? ""}
                  onChange={(e) => setAttributionEdits((prev) => ({
                    ...prev,
                    [image.id]: { ...prev[image.id], url: e.target.value },
                  }))}
                  placeholder="/artists/[id]/shop (optional link)"
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                />
                {attributionEdits[image.id] && (
                  <button
                    type="button"
                    onClick={() => handleSaveAttribution(image.id)}
                    className="text-xs text-[#4A90A4] hover:underline"
                  >
                    Save attribution
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-gray-400">
        Changes take effect immediately — the live site fetches active images on each page load.
        Drag the grip handle to reorder.
      </p>

      {/* Platform Image Browser */}
      <div className="border-t border-gray-100 pt-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-700">Browse Platform Images</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Select any image from listings, bios, or stories to add to the hero rotation.
              Artists who have opted out are excluded.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setBrowserOpen(!browserOpen);
              if (!browserOpen && browserImages.length === 0) fetchBrowserImages();
            }}
            className="flex items-center gap-1.5"
          >
            <Images size={13} />
            {browserOpen ? "Hide browser" : "Browse images"}
          </Button>
        </div>

        {browserOpen && (
          <>
            {/* Filter tabs */}
            <div className="flex gap-1 mb-4">
              {([
                ["all", "All"],
                ["listing", "Listings"],
                ["story", "Stories"],
                ["bio", "Bio banners"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setBrowserFilter(value)}
                  className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                    browserFilter === value
                      ? "bg-[#2C3E4C] text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {label}
                  {value !== "all" && (
                    <span className="ml-1 text-[10px] opacity-60">
                      ({browserImages.filter((i) => i.sourceType === value).length})
                    </span>
                  )}
                </button>
              ))}
            </div>

            {browserLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 size={20} className="animate-spin text-[#4A90A4]" />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {browserImages
                  .filter((img) => browserFilter === "all" || img.sourceType === browserFilter)
                  .map((image, idx) => {
                    const alreadyAdded = images.some((h) => h.url === image.url);
                    return (
                      <div
                        key={`${image.url}-${idx}`}
                        className="relative group rounded-xl overflow-hidden border border-gray-100 bg-gray-50 aspect-[4/3]"
                      >
                        <img
                          src={image.url}
                          alt={image.sourceTitle || "Platform image"}
                          className="w-full h-full object-cover"
                        />

                        {/* Hover overlay */}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-colors duration-200 flex flex-col justify-between p-2">
                          {/* Source badge */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded text-white ${
                              image.sourceType === "listing" ? "bg-[#4A90A4]" :
                              image.sourceType === "story" ? "bg-amber-500" :
                              "bg-purple-500"
                            }`}>
                              {image.sourceType}
                            </span>
                          </div>

                          {/* Artist + add button */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity space-y-1">
                            {image.artistName && (
                              <p className="text-white text-[10px] truncate">{image.artistName}</p>
                            )}
                            {alreadyAdded ? (
                              <p className="text-emerald-400 text-[10px] font-medium">✓ In rotation</p>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddToHero(image)}
                                disabled={addingUrl === image.url}
                                className="w-full text-[10px] font-medium bg-white text-[#1A4A5C] rounded-lg py-1 hover:bg-[#EEF5F8] transition-colors disabled:opacity-50"
                              >
                                {addingUrl === image.url ? "Adding…" : "+ Add to hero"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {!browserLoading && browserImages.filter((img) => browserFilter === "all" || img.sourceType === browserFilter).length === 0 && (
              <p className="text-center text-gray-400 text-sm py-8">
                No images found for this filter.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminHeroImagesTab;
