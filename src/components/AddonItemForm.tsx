import { useState } from "react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Image, Loader2, X, RotateCcw, Check } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { compressImage } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";

const addonFormSchema = z.object({
  title: z.string().min(3, { message: "Name must be at least 3 characters" }).max(100),
  description: z.string().max(1000).optional(),
  price: z.coerce.number().positive({ message: "Price must be a positive number" }),
  quantity: z.coerce.number().int().positive(),
  freeShipping: z.boolean(),
  weightOz: z.coerce.number().min(0.1, { message: "Weight must be greater than 0" }),
  lengthIn: z.coerce.number().min(0.1, { message: "Length must be greater than 0" }),
  widthIn: z.coerce.number().min(0.1, { message: "Width must be greater than 0" }),
  heightIn: z.coerce.number().min(0.1, { message: "Height must be greater than 0" }),
});

type FormValues = z.infer<typeof addonFormSchema>;

export type AddonRecord = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  quantity: number;
  free_shipping: boolean | null;
  weight_oz: number | null;
  length_in: number | null;
  width_in: number | null;
  height_in: number | null;
  image_url: string | null;
};

type PhotoStatus = "idle" | "uploading" | "done" | "error";
type PhotoState = { file?: File; preview: string; status: PhotoStatus };

const AddonItemForm = ({
  addon,
  onSuccess,
  onCancel,
}: {
  addon?: AddonRecord | null;
  onSuccess: () => void;
  onCancel: () => void;
}) => {
  const { user } = useAuthStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photo, setPhoto] = useState<PhotoState | null>(
    addon?.image_url ? { preview: addon.image_url, status: "done" } : null
  );
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(addon?.image_url ?? null);

  const form = useForm<FormValues>({
    resolver: zodResolver(addonFormSchema),
    defaultValues: {
      title: addon?.title ?? "",
      description: addon?.description ?? "",
      price: addon?.price ?? 0,
      quantity: addon?.quantity ?? 1,
      freeShipping: addon?.free_shipping ?? false,
      weightOz: addon?.weight_oz ?? 4,
      lengthIn: addon?.length_in ?? 8,
      widthIn: addon?.width_in ?? 6,
      heightIn: addon?.height_in ?? 3,
    },
  });

  const uploadPhoto = async (file: File) => {
    const preview = URL.createObjectURL(file);
    setPhoto({ file, preview, status: "uploading" });
    try {
      const compressed = await compressImage(file, { maxWidth: 1600 });
      const ext = compressed.name.split(".").pop();
      const fileName = `images/${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from("item-media").upload(fileName, compressed, { cacheControl: "31536000", upsert: false });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from("item-media").getPublicUrl(fileName);
      setUploadedUrl(data.publicUrl);
      setPhoto({ file, preview, status: "done" });
    } catch (err) {
      setPhoto({ file, preview, status: "error" });
      toast({ title: "Photo upload failed", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      toast({ title: "Photo too large", description: "Photo must be under 25MB.", variant: "destructive" });
      return;
    }
    uploadPhoto(file);
  };

  const onSubmit = async (data: FormValues) => {
    if (!user) return;
    if (!uploadedUrl) {
      toast({ title: "Please add a photo", variant: "destructive" });
      return;
    }
    if (photo?.status === "uploading") {
      toast({ title: "Still uploading the photo", description: "Please wait a moment." });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: data.title,
        description: data.description || null,
        price: data.price,
        quantity: data.quantity,
        free_shipping: data.freeShipping,
        weight_oz: data.freeShipping ? null : data.weightOz,
        length_in: data.freeShipping ? null : data.lengthIn,
        width_in: data.freeShipping ? null : data.widthIn,
        height_in: data.freeShipping ? null : data.heightIn,
        image_url: uploadedUrl,
      };

      if (addon) {
        const { error } = await supabase.from("items").update(payload).eq("id", addon.id);
        if (error) throw new Error(error.message);
        toast({ title: "Add-on updated!" });
      } else {
        const { error } = await supabase.from("items").insert({
          ...payload,
          artist_id: user.id,
          category: "Add-on",
          tax_category: "general",
          is_addon: true,
          status: "active",
        });
        if (error) throw new Error(error.message);
        toast({ title: "Add-on created!" });
      }
      onSuccess();
    } catch (err) {
      toast({ title: "Failed to save add-on", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Photo */}
        <div className="space-y-2">
          <FormLabel>Photo <span className="text-red-500">*</span></FormLabel>
          {photo ? (
            <div className="relative w-32 h-32 rounded overflow-hidden border border-gray-200 bg-gray-50">
              <img src={photo.preview} alt="Add-on preview" className="w-full h-full object-cover" />
              {photo.status === "uploading" && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                  <Loader2 size={18} className="text-white animate-spin" />
                </div>
              )}
              {photo.status === "done" && (
                <div className="absolute bottom-1 left-1 bg-green-500 rounded-full p-0.5">
                  <Check size={11} className="text-white" />
                </div>
              )}
              {photo.status === "error" && (
                <button
                  type="button"
                  onClick={() => photo.file && uploadPhoto(photo.file)}
                  title="Retry upload"
                  className="absolute bottom-1 left-1 bg-red-500 hover:bg-red-600 rounded-full p-0.5"
                >
                  <RotateCcw size={11} className="text-white" />
                </button>
              )}
              <button
                type="button"
                onClick={() => { setPhoto(null); setUploadedUrl(null); }}
                title="Remove photo"
                className="absolute top-1 right-1 bg-white rounded-full p-0.5 shadow text-red-500 hover:text-red-700"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <label className="w-32 h-32 border-2 border-dashed border-gray-200 rounded flex flex-col items-center justify-center cursor-pointer hover:border-gray-300 transition-colors">
              <Image size={20} className="text-gray-400 mb-1" />
              <span className="text-xs text-gray-600">Upload photo</span>
              <input type="file" accept="image/*,.heic,.heif" className="hidden" onChange={handlePhotoChange} />
            </label>
          )}
        </div>

        {/* Name */}
        <FormField control={form.control} name="title" render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl><Input placeholder="e.g. Walnut Oil (2oz)" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />

        {/* Description */}
        <FormField control={form.control} name="description" render={({ field }) => (
          <FormItem>
            <FormLabel>Description <span className="text-gray-500 font-normal">(optional)</span></FormLabel>
            <FormControl><Textarea placeholder="A short note about this add-on..." className="min-h-20" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />

        {/* Price / Quantity */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField control={form.control} name="price" render={({ field }) => (
            <FormItem>
              <FormLabel>Price ($)</FormLabel>
              <FormControl><Input type="number" min="0.01" step="0.01" {...field} onFocus={(e) => e.target.select()} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="quantity" render={({ field }) => (
            <FormItem>
              <FormLabel>Quantity Available</FormLabel>
              <FormControl><Input type="number" min="1" step="1" {...field} onFocus={(e) => e.target.select()} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Shipping */}
        <div className="space-y-4">
          <FormField control={form.control} name="freeShipping" render={({ field }) => (
            <FormItem className="flex items-start gap-3 rounded-lg border border-gray-200 p-4">
              <FormControl>
                <Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
              </FormControl>
              <div>
                <FormLabel className="text-sm font-medium cursor-pointer">Offer free shipping</FormLabel>
                <FormDescription className="text-xs mt-0.5">
                  Build the shipping cost into the add-on's price if you turn this on.
                </FormDescription>
                <Link to="/artist/tools#shipping" className="text-xs text-[#4A90A4] hover:underline block mt-1">
                  Estimate your shipping cost from your profile address →
                </Link>
              </div>
            </FormItem>
          )} />
          {!form.watch("freeShipping") && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Package Dimensions (inches)</p>
              <div className="grid grid-cols-3 gap-4">
                {(["lengthIn", "widthIn", "heightIn"] as const).map((name) => (
                  <FormField key={name} control={form.control} name={name} render={({ field }) => (
                    <FormItem>
                      <FormLabel>{name === "lengthIn" ? "Length" : name === "widthIn" ? "Width" : "Height"}</FormLabel>
                      <FormControl><Input type="number" min="0.1" step="0.1" {...field} onFocus={(e) => e.target.select()} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                ))}
              </div>
              <FormField control={form.control} name="weightOz" render={({ field }) => (
                <FormItem className="mt-4">
                  <FormLabel>Weight (oz)</FormLabel>
                  <FormControl><Input type="number" min="0.1" step="0.1" className="max-w-[10rem]" {...field} onFocus={(e) => e.target.select()} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <p className="text-xs text-gray-500 mt-1">Used to calculate real-time shipping rates at checkout.</p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={isSubmitting} className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
            {isSubmitting
              ? <><Loader2 size={16} className="mr-2 animate-spin" /> Saving...</>
              : addon ? "Save Changes" : "Create Add-on"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default AddonItemForm;
