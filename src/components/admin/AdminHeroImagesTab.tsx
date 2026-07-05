import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { compressImage } from "@/lib/imageUtils";
import {
  Image, Upload, Trash2, Eye, EyeOff,
  GripVertical, Loader2, Plus,
} from "lucide-react";

type HeroImage = {
  id: string;
  url: string;
  storage_path: string;
  label: string | null;
  sort_order: number;
  is_active: boolean;
};

const AdminHeroImagesTab = () => {
  const [images, setImages] = useState<HeroImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchImages = useCallback(async () => {
    const { data } = await supabase
      .from("hero_images")
      .select("*")
      .order("sort_order", { ascending: true });
    setImages(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchImages(); }, [fetchImages]);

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
          .upload(filename, file, { contentType: file.type, upsert: false });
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
              className={`flex items-center gap-3 bg-white rounded-xl border p-3 transition-all ${
                !image.is_active ? "opacity-50" : ""
              } ${dragId === image.id ? "border-[#4A90A4] shadow-sm" : "border-gray-100"}`}
            >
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
          ))}
        </div>
      )}

      <p className="text-xs text-gray-400">
        Changes take effect immediately — the live site fetches active images on each page load.
        Drag the grip handle to reorder.
      </p>
    </div>
  );
};

export default AdminHeroImagesTab;
