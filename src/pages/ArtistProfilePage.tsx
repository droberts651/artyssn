import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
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
import { compressImage, convertHeicToJpeg, isHeicFile } from "@/lib/imageUtils";
import { getErrorMessage } from "@/lib/errorUtils";
import { Loader2, Camera, User, BookOpen, Package, Eye, ImageIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TAX_CATEGORIES } from "@/lib/taxCategories";
import AvatarEditor from "@/components/AvatarEditor";
import { FaInstagram, FaPinterest, FaFacebook, FaTiktok, FaYoutube } from "react-icons/fa";
import StoryBlockEditor, { StoryBlock } from "@/components/StoryBlockEditor";
import BannerEditor from "@/components/BannerEditor";
import ImageEditor, { type EditedImage } from "@/components/ImageEditor";
import BioContent from "@/components/BioContent";
import ScaledPreview from "@/components/ScaledPreview";
import { useMatchedHeight } from "@/hooks/useMatchedHeight";
import type { ShipFromAddress, SocialLinks } from "@/lib/artistAccountTypes";
import type { Database } from "@/integrations/supabase/types";

// Artists only type their handle — the domain (and, for platforms that use one, the
// leading @) is fixed and shown as a prefix in the input. Full URLs are still stored
// in social_links so existing consumers (ArtistBioPage, etc.) don't need to change.
const SOCIAL_PLATFORMS = [
  { name: "instagram", label: "Instagram", icon: FaInstagram, color: "text-pink-500",  prefix: "https://instagram.com/" },
  { name: "pinterest", label: "Pinterest", icon: FaPinterest, color: "text-red-500",   prefix: "https://pinterest.com/" },
  { name: "facebook",  label: "Facebook",  icon: FaFacebook,  color: "text-blue-600",  prefix: "https://facebook.com/" },
  { name: "tiktok",    label: "TikTok",    icon: FaTiktok,    color: "text-gray-800",  prefix: "https://tiktok.com/@" },
  { name: "youtube",   label: "YouTube",   icon: FaYoutube,   color: "text-red-600",   prefix: "https://youtube.com/@" },
] as const;

// Known variants of a prefix (protocol, www) to recognize when pulling a handle back
// out of a previously-saved full URL.
const prefixVariants = (prefix: string): string[] => {
  const withoutProtocol = prefix.replace(/^https?:\/\//, "");
  return [
    prefix,
    prefix.replace("https://", "http://"),
    `https://www.${withoutProtocol}`,
    `http://www.${withoutProtocol}`,
    withoutProtocol,
  ];
};

const extractSocialHandle = (value: string, prefix: string): string => {
  if (!value) return "";
  const lower = value.toLowerCase();
  for (const variant of prefixVariants(prefix)) {
    if (lower.startsWith(variant.toLowerCase())) return value.slice(variant.length);
  }
  // Doesn't match the expected pattern (a custom/legacy URL) — show it as-is so nothing is lost.
  return value;
};

const buildSocialUrl = (handle: string, prefix: string): string => {
  const trimmed = handle.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed; // pasted a full URL — keep it verbatim
  const withoutLeadingAt = prefix.endsWith("@") ? trimmed.replace(/^@/, "") : trimmed;
  return prefix + withoutLeadingAt.replace(/^\/+/, "");
};

const ArtistProfilePage = () => {
  const { user, profile, fetchProfile } = useAuthStore();
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as "profile" | "bio" | "shipping") || "profile";
  const [activeTab, setActiveTab] = useState<"profile" | "bio" | "shipping">(initialTab);
  // Bio tab, lg+ only: caps both the form panel and preview panel to
  // whichever of the two is naturally shorter, so that one shows in full
  // (no cropping) while the taller one gets a real scrollbar — see the two
  // refs below for where these attach.
  const { refA: formPanelRef, refB: previewPanelRef, matchedHeight: bioPanelMatchedHeight } = useMatchedHeight();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [bioBlocks, setBioBlocks] = useState<StoryBlock[]>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarEditorSrc, setAvatarEditorSrc] = useState<string | null>(null);
  const [bioBannerFile, setBioBannerFile] = useState<File | null>(null);
  const [bioBannerPreview, setBioBannerPreview] = useState<string | null>(null);
  const [bioBannerEditorSrc, setBioBannerEditorSrc] = useState<string | null>(null);
  const [bioBannerEditItem, setBioBannerEditItem] = useState<{ id: string; file: File; preview: string } | null>(null);
  const [convertingAvatarHeic, setConvertingAvatarHeic] = useState(false);
  const [convertingBioBannerHeic, setConvertingBioBannerHeic] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoEditItem, setLogoEditItem] = useState<{ id: string; file: File; preview: string } | null>(null);

  const [formData, setFormData] = useState({
    full_name: "",
    bio: "",
    location: "",
    store_name: "",
    accepts_custom_orders: false,
    is_bio_published: false,
    instagram: "",
    pinterest: "",
    facebook: "",
    tiktok: "",
    youtube: "",
    ship_from_name: "",
    ship_from_street1: "",
    ship_from_city: "",
    ship_from_state: "",
    ship_from_zip: "",
    ship_from_phone: "",
    ship_from_email: "",
    default_tax_category: "general",
  });

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;
      setIsLoading(true);
      try {
        // Fetch profile — get_own_profile() (auth.uid()-scoped) rather than a
        // direct table read, consistent with every other own-row profile read.
        const { data: profileData, error: profileError } = await supabase
          .rpc("get_own_profile")
          .single();

        if (profileError) throw profileError;

        // Fetch artist account
        const { data: accountData } = await supabase
          .from("artist_accounts")
          .select("store_name, banner_image_url, bio_banner_image_url, ship_from_address, social_links, shop_logo_url, default_tax_category")
          .eq("user_id", user.id)
          .single();

        const sfa = (accountData?.ship_from_address as ShipFromAddress | null) || {};
        const sl = (accountData?.social_links as SocialLinks | null) || {};

        setFormData({
          full_name: profileData?.full_name || "",
          bio: profileData?.bio || "",
          location: profileData?.location || "",
          store_name: accountData?.store_name || "",
          accepts_custom_orders: profileData?.accepts_custom_orders ?? false,
          is_bio_published: profileData?.is_bio_published ?? false,
          instagram: extractSocialHandle(sl.instagram || "", "https://instagram.com/"),
          pinterest: extractSocialHandle(sl.pinterest || "", "https://pinterest.com/"),
          facebook: extractSocialHandle(sl.facebook || "", "https://facebook.com/"),
          tiktok: extractSocialHandle(sl.tiktok || "", "https://tiktok.com/@"),
          youtube: extractSocialHandle(sl.youtube || "", "https://youtube.com/@"),
          ship_from_name: sfa.name || "",
          ship_from_street1: sfa.street1 || "",
          ship_from_city: sfa.city || "",
          ship_from_state: sfa.state || "",
          ship_from_zip: sfa.zip || "",
          ship_from_phone: sfa.phone || "",
          ship_from_email: sfa.email || "",
          default_tax_category: accountData?.default_tax_category || "general",
        });

        if (profileData?.bio_blocks) {
          setBioBlocks(profileData.bio_blocks as StoryBlock[]);
        }

        if (profileData?.avatar_url) {
          setAvatarPreview(profileData.avatar_url);
        }
        if (accountData?.bio_banner_image_url) {
          setBioBannerPreview(accountData.bio_banner_image_url);
        }
        if (accountData?.shop_logo_url) {
          setLogoPreview(accountData.shop_logo_url);
        }
      } catch (err) {
        console.error("Failed to load profile:", err instanceof Error ? err.message : err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [user?.id]);

  // Checklist links now land on a specific tab (?tab=profile/bio/shipping)
  // rather than a scroll position within one long page, so jump to the top
  // on every tab change — otherwise the artist could land mid-scroll and
  // miss the tab navigation entirely.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ""; // reset synchronously before async work

    if (isHeicFile(file)) setConvertingAvatarHeic(true);

    // Convert HEIC before passing to the image editor — Edge/Chrome can't
    // decode HEIC in canvas so the editor would fail silently
    convertHeicToJpeg(file)
      .then((converted) => {
        setAvatarEditorSrc(URL.createObjectURL(converted));
      })
      .catch((err) => {
        toast({ title: "Photo format issue", description: getErrorMessage(err), variant: "destructive" });
      })
      .finally(() => setConvertingAvatarHeic(false));
  };

  const handleAvatarEditorConfirm = (croppedFile: File) => {
    setAvatarFile(croppedFile);
    setAvatarPreview(URL.createObjectURL(croppedFile));
    if (avatarEditorSrc) URL.revokeObjectURL(avatarEditorSrc);
    setAvatarEditorSrc(null);
  };

  const handleAvatarEditorCancel = () => {
    if (avatarEditorSrc) URL.revokeObjectURL(avatarEditorSrc);
    setAvatarEditorSrc(null);
  };

  const handleBioBannerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ""; // reset synchronously before async work

    if (isHeicFile(file)) setConvertingBioBannerHeic(true);

    // Convert HEIC before passing to the image editor — Edge/Chrome can't
    // decode HEIC in canvas so the editor would fail silently
    convertHeicToJpeg(file)
      .then((converted) => {
        setBioBannerEditorSrc(URL.createObjectURL(converted));
      })
      .catch((err) => {
        toast({ title: "Photo format issue", description: getErrorMessage(err), variant: "destructive" });
      })
      .finally(() => setConvertingBioBannerHeic(false));
  };

  const handleBioBannerEditorConfirm = (croppedFile: File) => {
    if (bioBannerEditorSrc) URL.revokeObjectURL(bioBannerEditorSrc);
    setBioBannerEditorSrc(null);
    const preview = URL.createObjectURL(croppedFile);
    setBioBannerEditItem({ id: `bio-banner-${Date.now()}`, file: croppedFile, preview });
  };

  const handleBioBannerImageEditorApply = (updated: EditedImage) => {
    setBioBannerFile(updated.file);
    setBioBannerPreview(updated.preview);
    setBioBannerEditItem(null);
  };

  const handleBioBannerEditorCancel = () => {
    if (bioBannerEditorSrc) URL.revokeObjectURL(bioBannerEditorSrc);
    setBioBannerEditorSrc(null);
  };

  // Logos have no forced crop (they come in various shapes, pre-prepared by the
  // artist) — go straight to ImageEditor for optional brightness/contrast only.
  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    convertHeicToJpeg(file)
      .then((converted) => {
        setLogoEditItem({ id: "shop-logo", file: converted, preview: URL.createObjectURL(converted) });
      })
      .catch((err) => {
        toast({ title: "Could not load image", description: getErrorMessage(err), variant: "destructive" });
      });
  };

  // Staged like avatar/bio banner — uploaded together with the rest of the
  // profile in handleSave, not immediately, so "Save Changes" stays the single
  // point where edits actually persist.
  const handleLogoEditorApply = (updated: EditedImage) => {
    if (logoEditItem) URL.revokeObjectURL(logoEditItem.preview);
    setLogoEditItem(null);
    setLogoFile(updated.file);
    setLogoPreview(updated.preview);
  };

  const handleLogoEditorCancel = () => {
    if (logoEditItem) URL.revokeObjectURL(logoEditItem.preview);
    setLogoEditItem(null);
  };

  // Removal is immediate rather than staged — there's no further editing step
  // to lose, so there's no benefit to deferring it to "Save Changes".
  const handleLogoRemove = async () => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from("artist_accounts")
        .update({ shop_logo_url: null })
        .eq("user_id", user.id);
      if (error) throw error;
      setLogoFile(null);
      setLogoPreview(null);
      toast({ title: "Logo removed" });
    } catch (err) {
      toast({ title: "Failed to remove logo", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async () => {
    if (!user) return;
    setIsSaving(true);

    try {
      let avatarUrl: string | null = null;

      // Upload avatar if changed
      if (avatarFile) {
        const compressed = await compressImage(avatarFile, { maxWidth: 400, quality: 0.85 });
        const ext = compressed.name.split(".").pop();
        const fileName = `${user.id}/avatar.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(fileName, compressed, { upsert: true });

        if (uploadError) throw new Error(`Avatar upload failed: ${uploadError.message}`);

        const { data } = supabase.storage.from("avatars").getPublicUrl(fileName);
        avatarUrl = data.publicUrl;
      }

      // Upload bio banner if changed
      let bioBannerUrl: string | null = null;
      if (bioBannerFile) {
        const compressed = await compressImage(bioBannerFile, { maxWidth: 1600, quality: 0.85 });
        const ext = compressed.name.split(".").pop();
        const fileName = `${user.id}/bio-banner-${Date.now()}.${ext}`;
        const { error: bioBannerUploadError } = await supabase.storage
          .from("artist-banners")
          .upload(fileName, compressed, { cacheControl: "31536000", upsert: true });
        if (bioBannerUploadError) throw new Error(`Bio banner upload failed: ${bioBannerUploadError.message}`);
        const { data: bioBannerData } = supabase.storage.from("artist-banners").getPublicUrl(fileName);
        bioBannerUrl = bioBannerData.publicUrl;
      }

      // Upload shop logo if changed — no forced resize dimensions since logos vary
      // in shape; just cap file size the same way other images are compressed.
      let logoUrl: string | null = null;
      if (logoFile) {
        const compressed = await compressImage(logoFile, { maxWidth: 800 });
        const ext = compressed.name.split(".").pop();
        const fileName = `${user.id}/logo-${Date.now()}.${ext}`;
        const { error: logoUploadError } = await supabase.storage
          .from("artist-logos")
          .upload(fileName, compressed, { cacheControl: "31536000", upsert: true });
        if (logoUploadError) throw new Error(`Logo upload failed: ${logoUploadError.message}`);
        const { data: logoData } = supabase.storage.from("artist-logos").getPublicUrl(fileName);
        logoUrl = logoData.publicUrl;
      }

      // Update profiles table
      const profileUpdate: Database["public"]["Tables"]["profiles"]["Update"] = {
        full_name: formData.full_name,
        bio: formData.bio,
        bio_blocks: bioBlocks.length > 0 ? bioBlocks : null,
        location: formData.location,
        accepts_custom_orders: formData.accepts_custom_orders,
        is_bio_published: formData.is_bio_published,
        updated_at: new Date().toISOString(),
      };
      if (avatarUrl) profileUpdate.avatar_url = avatarUrl;

      const { error: profileError } = await supabase
        .from("profiles")
        .update(profileUpdate)
        .eq("id", user.id);

      if (profileError) throw new Error(profileError.message);

      // Upsert artist_accounts
      const shipFromAddress = formData.ship_from_street1 ? {
        name: formData.ship_from_name,
        street1: formData.ship_from_street1,
        city: formData.ship_from_city,
        state: formData.ship_from_state,
        zip: formData.ship_from_zip,
        phone: formData.ship_from_phone,
        email: formData.ship_from_email,
      } : null;

      const socialLinks: Record<string, string> = {};
      if (formData.instagram.trim()) socialLinks.instagram = buildSocialUrl(formData.instagram, "https://instagram.com/");
      if (formData.pinterest.trim()) socialLinks.pinterest = buildSocialUrl(formData.pinterest, "https://pinterest.com/");
      if (formData.facebook.trim())  socialLinks.facebook  = buildSocialUrl(formData.facebook, "https://facebook.com/");
      if (formData.tiktok.trim())    socialLinks.tiktok    = buildSocialUrl(formData.tiktok, "https://tiktok.com/@");
      if (formData.youtube.trim())   socialLinks.youtube   = buildSocialUrl(formData.youtube, "https://youtube.com/@");

      const { error: accountError } = await supabase
        .from("artist_accounts")
        .upsert({
          user_id: user.id,
          store_name: formData.store_name,
          default_tax_category: formData.default_tax_category,
          ...(bioBannerUrl ? { bio_banner_image_url: bioBannerUrl } : {}),
          ...(logoUrl ? { shop_logo_url: logoUrl } : {}),
          ship_from_address: shipFromAddress,
          social_links: socialLinks,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });

      if (accountError) throw new Error(accountError.message);

      // Refresh auth store profile
      await fetchProfile();

      toast({
        title: "Profile updated!",
        description: "Your artist profile has been saved.",
      });
      setAvatarFile(null);
      setBioBannerFile(null);
    } catch (err) {
      console.error("[handleSave] raw error:", err);
      toast({
        title: "Failed to save profile",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const getInitials = (name: string) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const tabSubtitles = {
    profile:  "Your name, store name, avatar, location and social links.",
    bio:      "Your artist bio and the hero image shown on your bio page.",
    shipping: "Manage your ship-from address and listing defaults.",
  };

  if (isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center">
          <LoadingSpinner />
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className={`container-custom ${activeTab === "bio" ? "max-w-7xl" : "max-w-3xl"}`}>
          <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">My Profile</h1>
          <p className="text-gray-600 mb-6">{tabSubtitles[activeTab]}</p>

          <div className="flex gap-1 mb-6 bg-white rounded-xl p-1 border border-gray-100 w-fit">
            {([
              { id: "profile",  label: "Profile",  icon: User },
              { id: "bio",      label: "Bio",      icon: BookOpen },
              { id: "shipping", label: "Shipping", icon: Package },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === id
                    ? "bg-[#4A90A4] text-white"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          {activeTab === "profile" && (
            <div className="bg-white rounded-lg shadow-sm p-8 space-y-8">

              {/* Avatar */}
              <div id="avatar" className="flex items-center gap-6">
                <div className="relative">
                  <div className="w-24 h-24 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center">
                    {avatarPreview ? (
                      <img
                        src={avatarPreview}
                        alt="Avatar"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#4A90A4] flex items-center justify-center">
                        <span className="text-white text-2xl font-bold">
                          {getInitials(formData.full_name)}
                        </span>
                      </div>
                    )}
                  </div>
                  <label className="absolute bottom-0 right-0 bg-[#4A90A4] rounded-full p-1.5 cursor-pointer hover:bg-[#4A90A4]/90">
                    {convertingAvatarHeic
                      ? <Loader2 size={14} className="text-white animate-spin" />
                      : <Camera size={14} className="text-white" />
                    }
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      className="hidden"
                      onChange={handleAvatarChange}
                      disabled={convertingAvatarHeic}
                    />
                  </label>
                </div>
                <div>
                  <p className="font-medium text-gray-800">Profile Photo</p>
                  <p className="text-sm text-gray-500">
                    {convertingAvatarHeic ? "Converting photo…" : "Click the camera icon to upload a photo."}
                  </p>
                </div>
              </div>

              {/* Shop Logo */}
              <div className="space-y-2">
                <div>
                  <Label>Shop Logo</Label>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Optional. Appears on your shop page and story bylines.
                    Use a PNG with transparent background for best results.
                  </p>
                </div>

                {logoPreview ? (
                  <div className="flex items-center gap-4">
                    <div
                      className="w-20 h-20 rounded-xl flex-shrink-0 shadow-sm"
                      style={{
                        backgroundImage: `url(${logoPreview})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                        backgroundRepeat: "no-repeat",
                      }}
                    />
                    <div className="flex flex-col gap-2">
                      <label className="cursor-pointer text-xs text-[#4A90A4] hover:underline">
                        Change logo
                        <input
                          type="file"
                          accept="image/*,.heic,.heif"
                          className="hidden"
                          onChange={handleLogoChange}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleLogoRemove}
                        className="text-xs text-red-400 hover:text-red-600 text-left"
                      >
                        Remove logo
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex items-center gap-3 border-2 border-dashed border-gray-200 rounded-xl p-4 cursor-pointer hover:border-[#4A90A4] transition-colors w-fit">
                    <ImageIcon size={20} className="text-gray-400" />
                    <span className="text-sm text-gray-500">Upload shop logo</span>
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      className="hidden"
                      onChange={handleLogoChange}
                    />
                  </label>
                )}
              </div>

              {/* Full Name */}
              <div className="space-y-2">
                <Label htmlFor="full_name">Full Name</Label>
                <Input
                  id="full_name"
                  name="full_name"
                  value={formData.full_name}
                  onChange={handleChange}
                  placeholder="Your full name"
                />
              </div>

              {/* Store Name */}
              <div className="space-y-2">
                <Label htmlFor="store_name">Store Name</Label>
                <Input
                  id="store_name"
                  name="store_name"
                  value={formData.store_name}
                  onChange={handleChange}
                  placeholder="Your shop name (e.g. Emma's Ceramics)"
                />
                <p className="text-xs text-gray-500">
                  This is the name customers will see on your shop page.
                </p>
              </div>

              {/* Location */}
              <div className="space-y-2">
                <Label htmlFor="location">Location</Label>
                <Input
                  id="location"
                  name="location"
                  value={formData.location}
                  onChange={handleChange}
                  placeholder="e.g. Portland, OR"
                />
              </div>

              {/* Social Media */}
              <div className="space-y-4 pt-4 border-t border-gray-100">
                <div>
                  <h2 className="text-base font-semibold text-gray-800">Social Media</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Only links you fill in will appear on your shop page. Leave blank to hide.</p>
                </div>
                {SOCIAL_PLATFORMS.map(({ name, label, icon: Icon, color, prefix }) => (
                  <div key={name} className="flex items-center gap-3">
                    <Icon size={20} className={`${color} flex-shrink-0`} />
                    <div className="flex-1 space-y-1">
                      <Label htmlFor={name} className="text-sm">{label}</Label>
                      <div className="flex h-10 w-full items-center rounded-md border border-input bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 overflow-hidden">
                        <span className="h-full flex items-center px-3 text-sm text-muted-foreground bg-muted border-r border-input select-none whitespace-nowrap">
                          {prefix.replace(/^https:\/\//, "")}
                        </span>
                        <input
                          id={name}
                          name={name}
                          value={formData[name as keyof typeof formData] as string}
                          onChange={handleChange}
                          placeholder="yourname"
                          className="flex-1 min-w-0 h-full px-3 text-sm bg-transparent placeholder:text-muted-foreground focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Custom Orders */}
              <div className="flex items-start justify-between gap-6 pt-4 border-t border-gray-100">
                <div>
                  <p className="font-medium text-gray-800">Accept Custom Orders</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Show a "Commission Custom Work" button on your shop page so customers can send you custom inquiries directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, accepts_custom_orders: !prev.accepts_custom_orders }))}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                    formData.accepts_custom_orders ? "bg-[#4A90A4]" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      formData.accepts_custom_orders ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Save */}
              <div className="flex justify-end pt-4 border-t border-gray-100">
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="bg-[#4A90A4] hover:bg-[#4A90A4]/90"
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={16} className="mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Profile"
                  )}
                </Button>
              </div>
            </div>
          )}

          {activeTab === "bio" && (
          <div className="lg:grid lg:grid-cols-5 lg:gap-8">
            <div className="lg:col-span-2 bg-white rounded-lg shadow-sm mb-8 lg:mb-0 border-l-4 border-[#4A90A4] flex flex-col">
              {/* The only scrollable panel on this tab — the user's cursor
                  lives here while editing, so this is the one that needs
                  its own scrollbar, not the preview. Capped to
                  bioPanelMatchedHeight (effectively the preview's natural
                  height, via useMatchedHeight's min() of the two — the
                  preview is normally the shorter one, having no labels or
                  help text) so this scrolls right alongside the fields it
                  contains, to manually line a given field up with its
                  corresponding preview content below. */}
              <div
                ref={formPanelRef}
                className="p-8 space-y-8 lg:overflow-y-auto lg:overscroll-contain"
                style={bioPanelMatchedHeight ? { maxHeight: bioPanelMatchedHeight } : undefined}
              >

              {/* Bio Page Banner Image */}
              <div className="space-y-2">
                <Label>Bio Page Hero Image</Label>
                <p className="text-xs text-gray-500">
                  Displayed at the top of your bio/about page. Landscape images work best (at least 1200 × 400 px).
                </p>
                {/* Preview styled like the actual bio page hero */}
                <div className="relative w-full h-56 rounded-lg overflow-hidden bg-gray-200">
                  {bioBannerPreview ? (
                    <img src={bioBannerPreview} alt="Bio banner preview" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full" style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 60%, #B8D4D0 100%)" }} />
                  )}
                  <div className="absolute inset-0 bg-black/40" />
                  <div className="absolute bottom-0 left-0 right-0 px-4 py-3 bg-gradient-to-t from-black/70 via-black/20 to-transparent">
                    <p className="text-white text-sm font-bold font-fraunces leading-tight drop-shadow-md truncate">
                      {formData.full_name || "Your Name"}
                    </p>
                  </div>
                  <label className="absolute top-2 right-2 bg-[#4A90A4] text-white text-xs px-3 py-1.5 rounded-md cursor-pointer hover:bg-[#4A90A4]/90 flex items-center gap-1.5">
                    {convertingBioBannerHeic
                      ? <><Loader2 size={13} className="animate-spin" /> Converting…</>
                      : <><Camera size={13} /> {bioBannerPreview ? "Change" : "Upload"}</>
                    }
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      className="hidden"
                      onChange={handleBioBannerChange}
                      disabled={convertingBioBannerHeic}
                    />
                  </label>
                </div>
              </div>

              {/* Bio */}
              <div className="space-y-3">
                <div>
                  <Label>Bio</Label>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Use blocks to tell your story — text, pull quotes, photos, and more.
                    This appears on your public profile page.
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-baseline">
                    <Label htmlFor="bio" className="text-xs font-normal text-gray-600">
                      Short summary <span className="text-gray-600">(shown on artist cards and in search results)</span>
                    </Label>
                    <span className={`text-xs tabular-nums ${formData.bio.length >= 52 ? "text-red-500" : "text-gray-600"}`}>
                      {62 - formData.bio.length} left
                    </span>
                  </div>
                  <Textarea
                    id="bio"
                    name="bio"
                    value={formData.bio}
                    onChange={handleChange}
                    placeholder="e.g. Hand-thrown stoneware from a small studio in rural New Hampshire."
                    className="min-h-[3rem] text-sm"
                    rows={2}
                    maxLength={62}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-normal text-gray-600">
                    Full bio <span className="text-gray-600">(shown on your profile page)</span>
                  </Label>
                  <StoryBlockEditor blocks={bioBlocks} onChange={setBioBlocks} />
                </div>
              </div>
              </div>

              {/* Bio publish toggle — kept outside the scrollable region above
                  so it (and Save, below) stay reachable without scrolling. */}
              <div className="flex items-center justify-between p-4 mx-8 mt-4 bg-gray-50 rounded-lg border border-gray-100">
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    {formData.is_bio_published ? "Bio page is live" : "Bio page is draft"}
                  </p>
                  <span className="text-xs text-gray-500 mt-0.5 flex items-center gap-2 flex-wrap">
                    {formData.is_bio_published
                      ? "Your bio page is live."
                      : "Your bio page is hidden — customers are sent to your shop instead."
                    }
                    <a
                      href={`/artists/${user?.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#4A90A4] hover:underline inline-flex items-center gap-1 text-xs"
                    >
                      <Eye size={11} />
                      {formData.is_bio_published ? "View live page →" : "Preview →"}
                    </a>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, is_bio_published: !prev.is_bio_published }))}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    formData.is_bio_published ? "bg-[#4A90A4]" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      formData.is_bio_published ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Save */}
              <div className="flex justify-end px-8 pb-8 pt-4 mt-4 border-t border-gray-100">
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="bg-[#4A90A4] hover:bg-[#4A90A4]/90"
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={16} className="mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Bio"
                  )}
                </Button>
              </div>
            </div>

            {/* Live Preview — reuses BioContent, the exact rendering ArtistBioPage
                uses for the real /artists/:id page, so this isn't an approximation.
                Sticky on lg+ so it stays in view while the form scrolls beneath it.
                No independent scroll here — only the editor card (left) scrolls
                internally, so there's just one box to hover + scroll to manually
                re-sync once the sticky effect releases and they drift apart.

                Wrapped in ScaledPreview: the real bio page renders BioContent at
                up to max-w-6xl (1152px) with no internal column split, but this
                side-by-side column is only ~750px — rendering the same component
                at that narrower width isn't just "smaller", the percentage-based
                block layouts (image/text side-by-side widthPct splits) reflow
                text differently at different absolute widths, which is what was
                making this look unbalanced compared to the real page. Rendering
                at the real 1152px width and scaling the result down keeps the
                exact same wrapping and proportions, just shown smaller. */}
            <div className="lg:col-span-3">
              <div className="lg:sticky lg:top-6">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-gray-800">Live Preview</h2>
                  <p className="text-sm text-gray-500">This is exactly how your bio will appear</p>
                </div>
                {/* No cap, no scroll of its own — always shows its full natural
                    height. previewPanelRef stays attached purely so
                    useMatchedHeight can measure it; that measurement feeds
                    the form panel's cap (below), not this one. The user's
                    cursor lives in the form while editing, so that's the
                    one panel that actually needs its own scrollbar — this
                    one doesn't. overflow-x-hidden (not overflow-hidden) so
                    rounded corners still clip horizontally. */}
                <div
                  ref={previewPanelRef}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-hidden"
                >
                  {bioBlocks.length === 0 ? (
                    <div className="py-16 text-center text-gray-500">
                      <p className="text-sm">Add content blocks above to see a live preview of your bio here.</p>
                    </div>
                  ) : (
                    <ScaledPreview referenceWidth={1152}>
                      <div className="px-4 md:px-8 py-10">
                        <BioContent bioBlocks={bioBlocks} legacyBio={null} />
                      </div>
                    </ScaledPreview>
                  )}
                </div>
              </div>
            </div>
          </div>
          )}

          {activeTab === "shipping" && (
            <div className="bg-white rounded-lg shadow-sm p-8 space-y-8">

              {/* Listing Defaults */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-gray-800">Listing Defaults</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Pre-filled when you create a new listing — change anytime per listing.</p>
                </div>
                <div className="space-y-2">
                  <Label>Default Tax Category</Label>
                  <Select
                    value={formData.default_tax_category}
                    onValueChange={(v) => setFormData(prev => ({ ...prev, default_tax_category: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TAX_CATEGORIES.map(cat => (
                        <SelectItem key={cat.key} value={cat.key}>{cat.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-gray-500">Most artists working in the same medium use the same category every time.</p>
                </div>
              </div>

              <div className="border-t border-gray-100" />

              {/* Ship-From Address */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-gray-800">Ship-From Address</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Used to generate shipping labels for your orders.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ship_from_name">Full Name / Business Name</Label>
                  <Input id="ship_from_name" name="ship_from_name" value={formData.ship_from_name} onChange={handleChange} placeholder="e.g. Emma Rivera" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ship_from_street1">Street Address</Label>
                  <Input id="ship_from_street1" name="ship_from_street1" value={formData.ship_from_street1} onChange={handleChange} placeholder="e.g. 123 Main St" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-1 space-y-2">
                    <Label htmlFor="ship_from_city">City</Label>
                    <Input id="ship_from_city" name="ship_from_city" value={formData.ship_from_city} onChange={handleChange} placeholder="Portland" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ship_from_state">State</Label>
                    <Input id="ship_from_state" name="ship_from_state" value={formData.ship_from_state} onChange={handleChange} placeholder="OR" maxLength={2} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ship_from_zip">ZIP</Label>
                    <Input id="ship_from_zip" name="ship_from_zip" value={formData.ship_from_zip} onChange={handleChange} placeholder="97201" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="ship_from_phone">Phone</Label>
                    <Input id="ship_from_phone" name="ship_from_phone" value={formData.ship_from_phone} onChange={handleChange} placeholder="555-123-4567" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ship_from_email">Email</Label>
                    <Input id="ship_from_email" name="ship_from_email" type="email" value={formData.ship_from_email} onChange={handleChange} placeholder="you@example.com" />
                  </div>
                </div>
              </div>

              {/* Save */}
              <div className="flex justify-end pt-4 border-t border-gray-100">
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="bg-[#4A90A4] hover:bg-[#4A90A4]/90"
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={16} className="mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Shipping"
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
      {avatarEditorSrc && (
        <AvatarEditor
          src={avatarEditorSrc}
          onConfirm={handleAvatarEditorConfirm}
          onCancel={handleAvatarEditorCancel}
        />
      )}
      {bioBannerEditorSrc && (
        <BannerEditor
          src={bioBannerEditorSrc}
          onConfirm={handleBioBannerEditorConfirm}
          onCancel={handleBioBannerEditorCancel}
        />
      )}
      <ImageEditor
        image={bioBannerEditItem}
        open={!!bioBannerEditItem}
        onClose={() => setBioBannerEditItem(null)}
        onApply={handleBioBannerImageEditorApply}
      />
      <ImageEditor
        image={logoEditItem}
        open={!!logoEditItem}
        onClose={handleLogoEditorCancel}
        onApply={handleLogoEditorApply}
      />
    </>
  );
};

export default ArtistProfilePage;
