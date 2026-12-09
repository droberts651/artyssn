import { useState, useRef } from "react";
import { Link, Navigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import CategoryCombobox from "@/components/ui/CategoryCombobox";
import { getErrorMessage } from "@/lib/errorUtils";
import { compressImage } from "@/lib/imageUtils";
import { CheckCircle, Loader2, X, Upload } from "lucide-react";
import { useArtistSignupMode } from "@/hooks/useArtistSignupMode";

type Step = 1 | 2 | 3 | 4;

type FormState = {
  fullName: string;
  email: string;
  location: string;
  craftType: string;
  craftSummary: string;
  processDescription: string;
  websiteUrl: string;
  instagramUrl: string;
  otherUrl: string;
};

const EMPTY_FORM: FormState = {
  fullName: "",
  email: "",
  location: "",
  craftType: "",
  craftSummary: "",
  processDescription: "",
  websiteUrl: "",
  instagramUrl: "",
  otherUrl: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "About You" },
  { n: 2, label: "Your Craft" },
  { n: 3, label: "Portfolio" },
  { n: 4, label: "Review" },
];

const ArtistApplyPage = () => {
  const { mode, isLoading: modeLoading } = useArtistSignupMode();
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const canProceed = (s: Step): boolean => {
    if (s === 1) return form.fullName.trim().length > 0 && EMAIL_RE.test(form.email.trim());
    if (s === 2) {
      return (
        form.craftType.trim().length > 0 &&
        form.craftSummary.trim().length >= 50 && form.craftSummary.trim().length <= 500 &&
        form.processDescription.trim().length >= 50 && form.processDescription.trim().length <= 500
      );
    }
    if (s === 3) return photoUrls.length >= 3;
    return true;
  };

  const uploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const rawFile of Array.from(files).slice(0, 6 - photoUrls.length)) {
        const file = await compressImage(rawFile);
        const ext = file.name.split(".").pop()?.toLowerCase();
        const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("application-photos")
          .upload(filename, file, { contentType: file.type, cacheControl: "31536000" });
        if (uploadError) throw uploadError;
        const { data: { publicUrl } } = supabase.storage
          .from("application-photos")
          .getPublicUrl(filename);
        setPhotoUrls((prev) => [...prev, publicUrl]);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Photo upload failed — please try again."));
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (url: string) => setPhotoUrls((prev) => prev.filter((u) => u !== url));

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    const { error: insertError } = await supabase.from("artist_applications").insert({
      full_name: form.fullName.trim(),
      email: form.email.toLowerCase().trim(),
      location: form.location.trim() || null,
      craft_type: form.craftType,
      craft_summary: form.craftSummary.trim(),
      process_description: form.processDescription.trim(),
      website_url: form.websiteUrl.trim() || null,
      instagram_url: form.instagramUrl.trim() || null,
      other_url: form.otherUrl.trim() || null,
      photo_urls: photoUrls,
    });
    setSubmitting(false);

    if (insertError) {
      if (insertError.code === "23505" || insertError.message?.includes("unique")) {
        setError("You already have an application under review. If you were previously declined and would like to reapply, please contact us at support@artyssn.com.");
      } else {
        setError(getErrorMessage(insertError, "Something went wrong — please try again."));
      }
      return;
    }

    setSubmitted(true);
  };

  if (modeLoading) return <LoadingSpinner fullScreen />;
  if (mode === "open") return <Navigate to="/auth?role=artist" replace />;

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-2xl">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 md:p-12">
            {submitted ? (
              <div className="text-center py-12 space-y-4">
                <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle size={28} className="text-emerald-500" />
                </div>
                <h2 className="text-xl font-semibold text-[#1A4A5C]">Application received!</h2>
                <p className="text-gray-600 max-w-sm mx-auto">
                  Thank you {form.fullName}. We review applications personally and will be in touch
                  at <strong>{form.email}</strong> within a few days.
                </p>
                <p className="text-sm text-gray-400">
                  Questions? Email us at{" "}
                  <a href="mailto:hello@artyssn.com" className="text-[#4A90A4] hover:underline">
                    hello@artyssn.com
                  </a>
                </p>
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-bold text-craft-navy mb-2">Apply to Sell on Artyssn</h1>

                <p className="text-xs text-gray-400 mb-8">
                  Already have an invite code?{" "}
                  <Link to="/artist/invite" className="text-[#4A90A4] hover:underline">
                    Enter it here →
                  </Link>
                </p>

                <div className="flex items-center justify-between mb-8">
                  {STEPS.map(({ n, label }) => (
                    <div key={n} className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium ${
                        step === n ? "bg-[#4A90A4] text-white" :
                        step > n  ? "bg-emerald-500 text-white" :
                                    "bg-gray-100 text-gray-400"
                      }`}>
                        {step > n ? "✓" : n}
                      </div>
                      <span className={`text-xs hidden sm:block ${step === n ? "text-[#1A4A5C] font-medium" : "text-gray-400"}`}>
                        {label}
                      </span>
                      {n < 4 && <div className="w-8 sm:w-16 h-px bg-gray-200 mx-1" />}
                    </div>
                  ))}
                </div>

                {step === 1 && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label>Full name</Label>
                      <Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Jane Doe" />
                    </div>
                    <div className="space-y-1">
                      <Label>Email</Label>
                      <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="jane@example.com" />
                    </div>
                    <div className="space-y-1">
                      <Label>Location (optional)</Label>
                      <Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="City, State" />
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label>Craft type</Label>
                      <CategoryCombobox value={form.craftType} onChange={(v) => set("craftType", v)} />
                    </div>
                    <div className="space-y-1">
                      <Label>What you make</Label>
                      <Textarea
                        value={form.craftSummary}
                        onChange={(e) => set("craftSummary", e.target.value)}
                        placeholder="Describe what you make — the materials, the style, who it's for"
                        rows={4}
                      />
                      <p className="text-xs text-gray-400">{form.craftSummary.trim().length}/500 (min 50)</p>
                    </div>
                    <div className="space-y-1">
                      <Label>Your process (this is how we verify handmade)</Label>
                      <Textarea
                        value={form.processDescription}
                        onChange={(e) => set("processDescription", e.target.value)}
                        placeholder="Describe how you make your work. We're looking for handmade — tell us about your process, your tools, your studio."
                        rows={4}
                      />
                      <p className="text-xs text-gray-400">{form.processDescription.trim().length}/500 (min 50)</p>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label>Website (optional)</Label>
                      <Input value={form.websiteUrl} onChange={(e) => set("websiteUrl", e.target.value)} placeholder="https://..." />
                    </div>
                    <div className="space-y-1">
                      <Label>Instagram (optional)</Label>
                      <Input value={form.instagramUrl} onChange={(e) => set("instagramUrl", e.target.value)} placeholder="@yourhandle or full URL" />
                    </div>
                    <div className="space-y-1">
                      <Label>Other link (optional)</Label>
                      <Input value={form.otherUrl} onChange={(e) => set("otherUrl", e.target.value)} placeholder="Etsy shop, portfolio, or other link" />
                    </div>

                    <div className="space-y-1 pt-2">
                      <Label>Photos of your work (3–6 required)</Label>
                      <p className="text-xs text-gray-400 mb-2">
                        Upload photos of the items you make — not stock photos or inspiration.
                        These help us understand your craft.
                      </p>

                      <div className="flex gap-2 flex-wrap mb-2">
                        {photoUrls.map((url) => (
                          <div key={url} className="relative w-20 h-20">
                            <img src={url} alt="Work sample" className="w-20 h-20 object-cover rounded-lg border border-gray-100" />
                            <button
                              type="button"
                              onClick={() => removePhoto(url)}
                              className="absolute -top-1.5 -right-1.5 bg-white border border-gray-200 rounded-full p-0.5 hover:bg-red-50"
                            >
                              <X size={12} className="text-gray-500" />
                            </button>
                          </div>
                        ))}
                        {photoUrls.length < 6 && (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="w-20 h-20 rounded-lg border-2 border-dashed border-gray-200 flex items-center justify-center hover:border-[#4A90A4] transition-colors"
                          >
                            {uploading ? <Loader2 size={16} className="animate-spin text-gray-400" /> : <Upload size={16} className="text-gray-400" />}
                          </button>
                        )}
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,.heic,.heif"
                        multiple
                        className="hidden"
                        onChange={(e) => uploadPhotos(e.target.files)}
                      />
                      <p className="text-xs text-gray-400">{photoUrls.length}/6 uploaded</p>
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="space-y-5">
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between border-b border-gray-100 pb-2">
                        <span className="text-gray-500">Name</span>
                        <span className="text-gray-800 font-medium">{form.fullName}</span>
                      </div>
                      <div className="flex justify-between border-b border-gray-100 pb-2">
                        <span className="text-gray-500">Email</span>
                        <span className="text-gray-800 font-medium">{form.email}</span>
                      </div>
                      <div className="flex justify-between border-b border-gray-100 pb-2">
                        <span className="text-gray-500">Craft</span>
                        <span className="text-gray-800 font-medium">{form.craftType}</span>
                      </div>
                      <div className="flex justify-between border-b border-gray-100 pb-2">
                        <span className="text-gray-500">Photos</span>
                        <span className="text-gray-800 font-medium">{photoUrls.length} uploaded</span>
                      </div>
                    </div>

                    <p className="text-sm text-gray-600">
                      By submitting this application, you confirm that all items you intend to sell
                      on Artyssn are genuinely handmade by you.
                    </p>

                    <p className="text-sm text-gray-600">
                      Shipping on Artyssn goes exclusively through our integrated EasyPost labels —
                      there's no self-ship option. By applying, you agree to fulfill every order this way.
                    </p>

                    <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
                      <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(!!v)} className="mt-0.5" />
                      I confirm my work is handmade by me
                    </label>
                  </div>
                )}

                {error && <p className="text-sm text-red-600 mt-4">{error}</p>}

                <div className="flex justify-between mt-8">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep((s) => (s - 1) as Step)}
                    disabled={step === 1}
                  >
                    Back
                  </Button>
                  {step < 4 ? (
                    <Button
                      type="button"
                      onClick={() => setStep((s) => (s + 1) as Step)}
                      disabled={!canProceed(step)}
                      className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                    >
                      Next
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={handleSubmit}
                      disabled={!confirmed || submitting}
                      className="bg-[#2C3E4C] hover:bg-[#2C3E4C]/90 text-white"
                    >
                      {submitting
                        ? <><Loader2 size={14} className="mr-2 animate-spin" /> Submitting...</>
                        : "Submit Application"
                      }
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistApplyPage;
