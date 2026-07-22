import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { useConnectStripe } from "@/hooks/useConnectStripe";
import { getErrorMessage } from "@/lib/errorUtils";
import { formatRelativeTime } from "@/lib/dateUtils";
import {
  Package,
  BarChart2,
  MessageSquare,
  MessageSquarePlus,
  ThumbsUp,
  ArrowUpRight,
  Plus,
  User,
  ShoppingBag,
  DollarSign,
  Eye,
  Wrench,
  CheckSquare,
  AlertCircle,
  Loader2,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Leaf,
  LayoutTemplate,
  Check,
  CreditCard,
  Pencil,
  Upload,
  X,
  Coffee,
  Settings,
  Info,
} from "lucide-react";
import BannerEditor from "@/components/BannerEditor";
import { CURRENT_TERMS_VERSION, TERMS_CHANGE_SUMMARY } from "@/lib/termsVersion";
import ImageEditor from "@/components/ImageEditor";
import { compressImage, convertHeicToJpeg, isHeicFile } from "@/lib/imageUtils";

type Stats = {
  totalListings: number;
  totalViews: number;
  totalRevenue: number;
  pendingOrders: number;
};

type RecentListing = {
  id: string;
  title: string;
  price: number;
  image_url: string;
  category: string;
  status: string;
  view_count: number;
};

type ListingImage = {
  id: string;
  title: string;
  image_url: string;
  category: string | null;
  created_at: string;
};

type ChecklistStep = {
  id: string;
  label: string;
  description: string;
  complete: boolean;
  actionLabel: string;
  actionPath: string;
};

type ForumPreviewPost = {
  id: string;
  title: string;
  created_at: string;
  is_question: boolean;
  author: { full_name: string | null } | null;
  replyCount: number;
  voteCount: number;
};

const ArtistDashboard = () => {
  const { user, profile } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState<Stats>({
    totalListings: 0,
    totalViews: 0,
    totalRevenue: 0,
    pendingOrders: 0,
  });
  const [recentListings, setRecentListings] = useState<RecentListing[]>([]);
  const [storeName, setStoreName] = useState<string | null>(null);
  const [aiUsage, setAiUsage] = useState<{ count: number; grams: number } | null>(null);
  const [allListingImages, setAllListingImages] = useState<ListingImage[]>([]);
  const [heroImages, setHeroImages] = useState<ListingImage[]>([]);
  const [bannerImageUrl, setBannerImageUrl] = useState<string | null>(null);
  const [pendingBannerUrl, setPendingBannerUrl] = useState<string | null>(null);
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [bannerEditorSrc, setBannerEditorSrc] = useState<string | null>(null);
  const [shopBannerEditItem, setShopBannerEditItem] = useState<{ id: string; file: File; preview: string } | null>(null);
  const [isUploadingCustomBanner, setIsUploadingCustomBanner] = useState(false);
  const [convertingBannerHeic, setConvertingBannerHeic] = useState(false);
  const [customBannerUrls, setCustomBannerUrls] = useState<string[]>([]);
  const [deletingBannerUrls, setDeletingBannerUrls] = useState<Set<string>>(new Set());
  const deleteTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const deletingWasLive = useRef<Map<string, boolean>>(new Map());
  const [bannerSort, setBannerSort] = useState<"date" | "category">("date");
  const [bannerCategory, setBannerCategory] = useState<string | null>(null);
  const { payoutEnabled, isConnectingStripe, handleConnectStripe, refetchStripeStatus, syncStripeStatus } = useConnectStripe();
  const [isShopPublished, setIsShopPublished] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState<boolean>(true);
  const [termsVersion, setTermsVersion] = useState<number | null>(null);
  const [reagreementDismissed, setReagreementDismissed] = useState(
    () => sessionStorage.getItem("reagreement_dismissed_v" + CURRENT_TERMS_VERSION) === "true"
  );
  const [acceptsCustomOrders, setAcceptsCustomOrders] = useState(false);
  const [isTogglingCustomOrders, setIsTogglingCustomOrders] = useState(false);
  const [forumPosts, setForumPosts] = useState<ForumPreviewPost[]>([]);
  const [onBreak, setOnBreak] = useState(false);
  const [breakReturnsAt, setBreakReturnsAt] = useState<string>("");
  const [breakMessage, setBreakMessage] = useState<string>("");
  const [showBreakModal, setShowBreakModal] = useState(false);
  const [heroOptOut, setHeroOptOut] = useState(false);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user) return;
      setIsLoading(true);

      try {
        // Fetch artist account / store name / banner
        const { data: accountData } = await supabase
          .from("artist_accounts")
          .select("store_name, banner_image_url, is_shop_published, on_break, break_returns_at, break_message, hero_opt_out")
          .eq("user_id", user.id)
          .single();
        setStoreName(accountData?.store_name || null);
        setBannerImageUrl(accountData?.banner_image_url || null);
        setIsShopPublished(accountData?.is_shop_published ?? false);
        setOnBreak(accountData?.on_break ?? false);
        setBreakReturnsAt(accountData?.break_returns_at
          ? new Date(accountData.break_returns_at).toISOString().slice(0, 10)
          : "");
        setBreakMessage(accountData?.break_message ?? "");
        setHeroOptOut(accountData?.hero_opt_out ?? false);

        const { data: profileData } = await supabase
          .from("profiles")
          .select("terms_agreed_at, terms_version, terms_reagreement_notified_at, accepts_custom_orders")
          .eq("id", user.id)
          .single();
        setTermsAgreed(!!profileData?.terms_agreed_at);
        setTermsVersion(profileData?.terms_version ?? null);
        setAcceptsCustomOrders(profileData?.accepts_custom_orders ?? false);

        // First time this artist sees the re-agreement banner for the current
        // version, stamp it — this is the clock admin uses to judge how long
        // someone has been on notice. Only stamped once per version bump.
        const needsReagreement = !!profileData?.terms_agreed_at
          && (profileData?.terms_version ?? 0) < CURRENT_TERMS_VERSION;
        if (needsReagreement && !profileData?.terms_reagreement_notified_at) {
          const notifiedAt = new Date().toISOString();
          supabase
            .from("profiles")
            .update({ terms_reagreement_notified_at: notifiedAt })
            .eq("id", user.id)
            .then(({ error }) => { if (error) console.error("Failed to stamp re-agreement notice:", error); });
        }

        // Fetch listings
        const { data: listings } = await supabase
          .from("items")
          .select("id, title, price, image_url, category, status, view_count, created_at")
          .eq("artist_id", user.id)
          .eq("is_addon", false)
          .order("created_at", { ascending: false });

        const allListings = listings || [];
        const totalViews = allListings.reduce(
          (sum, item) => sum + (item.view_count || 0), 0
        );
        setStats((prev) => ({
          ...prev,
          totalListings: allListings.length,
          totalViews,
        }));
        setRecentListings(allListings.slice(0, 4));
        const imageList = allListings
          .filter((item) => item.image_url)
          .map((item) => ({ id: item.id, title: item.title, image_url: item.image_url, category: item.category, created_at: item.created_at }));
        setAllListingImages(imageList);
        const shuffled = [...imageList].sort(() => Math.random() - 0.5);
        setHeroImages(shuffled.slice(0, 3));

        // Fetch revenue from sales
        const { data: salesData } = await supabase
          .from("sales")
          .select("total_amount")
          .eq("artist_id", user.id)
          .eq("status", "completed");

        const totalRevenue = (salesData || []).reduce(
          (sum, sale) => sum + Number(sale.total_amount), 0
        );
        setStats((prev) => ({ ...prev, totalRevenue }));

        // Fetch AI usage
        const { data: aiData } = await supabase
          .from("ai_usage")
          .select("estimated_grams_co2")
          .eq("artist_id", user.id);
        setAiUsage({
          count: aiData?.length ?? 0,
          grams: (aiData ?? []).reduce((sum, r) => sum + Number(r.estimated_grams_co2), 0),
        });

        // Fetch pending orders
        const { data: orderItems } = await supabase
          .from("order_items")
          .select("id, orders(status)")
          .eq("artist_id", user.id);

        const pendingOrders = (orderItems || []).filter((oi) => {
          const order = oi.orders as { status: string } | { status: string }[] | null;
          const status = Array.isArray(order) ? order[0]?.status : order?.status;
          return ["pending", "paid", "processing"].includes(status ?? "");
        }).length;
        setStats((prev) => ({ ...prev, pendingOrders }));

        // Fetch 3 most recent top-level forum posts
        const { data: recentPosts } = await supabase
          .from("forum_posts")
          .select(`
            id,
            title,
            created_at,
            is_question,
            author:author_id ( full_name )
          `)
          .is("parent_id", null)              // top-level posts only, no replies
          .eq("is_feature_request", false)    // exclude feature requests (separate tab)
          .order("created_at", { ascending: false })
          .limit(3);

        // Get reply counts for these posts in one query
        const postIds = (recentPosts || []).map((p) => p.id);
        const { data: replyCounts } = postIds.length > 0
          ? await supabase.from("forum_posts").select("parent_id").in("parent_id", postIds)
          : { data: [] as { parent_id: string | null }[] };

        // Get vote counts for these posts in one query
        const { data: voteCounts } = postIds.length > 0
          ? await supabase.from("forum_votes").select("post_id").in("post_id", postIds)
          : { data: [] as { post_id: string }[] };

        const replyMap: Record<string, number> = {};
        const voteMap: Record<string, number> = {};
        for (const r of replyCounts || []) {
          if (!r.parent_id) continue;
          replyMap[r.parent_id] = (replyMap[r.parent_id] || 0) + 1;
        }
        for (const v of voteCounts || []) {
          voteMap[v.post_id] = (voteMap[v.post_id] || 0) + 1;
        }

        setForumPosts(
          (recentPosts || []).map((p) => ({
            id: p.id,
            title: p.title,
            created_at: p.created_at,
            is_question: p.is_question,
            author: (p.author as unknown as { full_name: string | null }[])?.[0] ?? null,
            replyCount: replyMap[p.id] || 0,
            voteCount: voteMap[p.id] || 0,
          }))
        );

        // Fetch custom uploaded banners from storage
        const { data: storageFiles } = await supabase.storage
          .from("artist-banners")
          .list(user.id, { sortBy: { column: "created_at", order: "desc" } });
        if (storageFiles) {
          const shopFiles = storageFiles.filter(f => f.name.startsWith("banner-"));
          const urls = shopFiles.map(f =>
            supabase.storage.from("artist-banners").getPublicUrl(`${user.id}/${f.name}`).data.publicUrl
          );
          setCustomBannerUrls(urls);
        }

      } catch (err) {
        console.error("Dashboard fetch error:", err instanceof Error ? err.message : err);
        toast({ title: "Could not load dashboard data", description: getErrorMessage(err), variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, [user?.id, location.key]);

  // Scroll to the checklist's target section once its content has actually
  // mounted — React Router's client-side navigation doesn't do the browser's
  // native scroll-to-#hash behavior, so this has to happen manually.
  useEffect(() => {
    if (isLoading || !location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [isLoading, location.hash]);

  // Acknowledge returning from Stripe Connect onboarding — without this the
  // artist just lands back on the same dashboard they started from with no
  // feedback, which reads as "the button just reloaded the page."
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const stripeConnect = params.get("stripe_connect");
    if (!stripeConnect) return;

    // Drop the query param first so it doesn't re-fire if the component re-renders.
    navigate(location.pathname + location.hash, { replace: true });

    if (stripeConnect === "return") {
      toast({ title: "Stripe onboarding submitted", description: "We're verifying your account — this can take a few minutes." });
      syncStripeStatus();
    } else if (stripeConnect === "refresh") {
      // Stripe's refresh_url fires when the hosted-onboarding session expires.
      // Auto-fetch a fresh link and redirect immediately — don't make the user
      // click again, as that loop is exactly what they'd see otherwise.
      handleConnectStripe();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  const handleSetBanner = async (imageUrl: string | null) => {
    if (!user) return;
    setIsSavingBanner(true);
    const { error } = await supabase
      .from("artist_accounts")
      .update({ banner_image_url: imageUrl })
      .eq("user_id", user.id);
    if (!error) {
      setBannerImageUrl(imageUrl);
      setPendingBannerUrl(null);
    }
    setIsSavingBanner(false);
  };

  const handleCustomBannerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ""; // reset synchronously before async work

    if (isHeicFile(file)) setConvertingBannerHeic(true);

    // Convert HEIC before passing to the image editor — Edge/Chrome can't
    // decode HEIC in canvas so the editor would fail silently
    convertHeicToJpeg(file)
      .then((converted) => {
        setBannerEditorSrc(URL.createObjectURL(converted));
      })
      .catch((err) => {
        toast({ title: "Photo format issue", description: getErrorMessage(err), variant: "destructive" });
      })
      .finally(() => setConvertingBannerHeic(false));
  };

  const handleCustomBannerConfirm = (croppedFile: File) => {
    if (bannerEditorSrc) { URL.revokeObjectURL(bannerEditorSrc); setBannerEditorSrc(null); }
    const preview = URL.createObjectURL(croppedFile);
    setShopBannerEditItem({ id: `shop-banner-${Date.now()}`, file: croppedFile, preview });
  };

  const handleShopBannerImageEditorApply = async (updated: { id: string; file: File; preview: string }) => {
    setShopBannerEditItem(null);
    if (!user) return;
    setIsUploadingCustomBanner(true);
    try {
      const compressed = await compressImage(updated.file, { maxWidth: 1600, quality: 0.85 });
      const ext = compressed.name.split(".").pop();
      const fileName = `${user.id}/banner-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("artist-banners").upload(fileName, compressed, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("artist-banners").getPublicUrl(fileName);
      setPendingBannerUrl(data.publicUrl);
      setCustomBannerUrls(prev => [data.publicUrl, ...prev]);
    } catch (err) {
      toast({ title: "Upload failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsUploadingCustomBanner(false);
    }
  };

  const handleCustomBannerCancel = () => {
    if (bannerEditorSrc) URL.revokeObjectURL(bannerEditorSrc);
    setBannerEditorSrc(null);
  };

  const handleDeleteCustomBanner = (url: string) => {
    if (!user) return;
    if (pendingBannerUrl === url) setPendingBannerUrl(null);
    const wasLive = bannerImageUrl === url;
    if (wasLive) setBannerImageUrl(null);

    deletingWasLive.current.set(url, wasLive);
    setDeletingBannerUrls(prev => new Set(prev).add(url));

    const timer = setTimeout(async () => {
      deleteTimers.current.delete(url);
      deletingWasLive.current.delete(url);
      setCustomBannerUrls(prev => prev.filter(u => u !== url));
      setDeletingBannerUrls(prev => { const s = new Set(prev); s.delete(url); return s; });
      const fileName = url.split("/artist-banners/")[1];
      if (fileName) await supabase.storage.from("artist-banners").remove([fileName]);
      if (wasLive) await supabase.from("artist_accounts").update({ banner_image_url: null }).eq("user_id", user.id);
    }, 5000);
    deleteTimers.current.set(url, timer);
  };

  const handleUndoDeleteBanner = (url: string) => {
    const t = deleteTimers.current.get(url);
    if (t) { clearTimeout(t); deleteTimers.current.delete(url); }
    const wasLive = deletingWasLive.current.get(url) ?? false;
    deletingWasLive.current.delete(url);
    setDeletingBannerUrls(prev => { const s = new Set(prev); s.delete(url); return s; });
    if (wasLive) setBannerImageUrl(url);
  };

  const handleToggleCustomOrders = async () => {
    if (!user) return;
    setIsTogglingCustomOrders(true);
    const next = !acceptsCustomOrders;
    const { error } = await supabase
      .from("profiles")
      .update({ accepts_custom_orders: next })
      .eq("id", user.id);
    if (!error) {
      setAcceptsCustomOrders(next);
      toast({ title: next ? "Custom orders enabled" : "Custom orders disabled", description: next ? "The button is now visible on your shop page." : "The button has been removed from your shop page." });
    } else {
      toast({ title: "Failed to update", variant: "destructive" });
    }
    setIsTogglingCustomOrders(false);
  };

  const handleToggleShopPublished = async () => {
    if (!user) return;
    const newValue = !isShopPublished;

    const { error } = await supabase
      .from("artist_accounts")
      .update({ is_shop_published: newValue })
      .eq("user_id", user.id);

    if (error) {
      toast({ title: "Failed to update shop status", description: getErrorMessage(error), variant: "destructive" });
      return;
    }

    setIsShopPublished(newValue);
    toast({
      title: newValue ? "Your shop is now live! 🎉" : "Shop hidden from public",
      description: newValue
        ? "Customers can now browse and buy from your shop"
        : "Your listings are no longer publicly visible",
    });
  };

  const handleToggleBreak = async (activate: boolean) => {
    if (!user) return;
    const update: Record<string, unknown> = { on_break: activate };
    if (activate) {
      update.break_started_at = new Date().toISOString();
      update.break_returns_at = breakReturnsAt
        ? new Date(breakReturnsAt).toISOString()
        : null;
      update.break_message = breakMessage.trim() || null;
    } else {
      // Clearing break — reset all break fields
      update.break_started_at = null;
      update.break_returns_at = null;
      update.break_message = null;
    }

    const { error } = await supabase
      .from("artist_accounts")
      .update(update)
      .eq("user_id", user.id);

    if (error) {
      toast({ title: "Failed to update break status", description: getErrorMessage(error), variant: "destructive" });
      return;
    }

    setOnBreak(activate);
    if (!activate) {
      setBreakReturnsAt("");
      setBreakMessage("");
    }
    setShowBreakModal(false);
    toast({
      title: activate ? "Your shop is now on a break" : "Welcome back — your shop is live again!",
      description: activate
        ? "Your listings are hidden from browse and search while you're away."
        : "Your listings are visible again and customers can purchase.",
    });
  };

  const handleToggleHeroOptOut = async (optOut: boolean) => {
    if (!user) return;
    const { error } = await supabase
      .from("artist_accounts")
      .update({ hero_opt_out: optOut })
      .eq("user_id", user.id);
    if (error) {
      toast({ title: "Failed to update preference", description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    setHeroOptOut(optOut);
    toast({
      title: optOut
        ? "Your images will no longer be featured on platform surfaces"
        : "Your images may now be featured on platform surfaces",
    });
  };

  const handleReagreementDismiss = () => {
    sessionStorage.setItem("reagreement_dismissed_v" + CURRENT_TERMS_VERSION, "true");
    setReagreementDismissed(true);
  };

  const co2Equivalence = (grams: number) => {
    if (grams < 1) {
      const searches = Math.round(grams / 0.3) || 1;
      return `less than ${searches} Google search${searches === 1 ? "" : "es"}`;
    }
    if (grams < 8) return `similar to sending ${(grams / 4).toFixed(0) === "1" ? "one email" : `${(grams / 4).toFixed(0)} emails`}`;
    if (grams < 60) return `similar to ${(grams / 21).toFixed(1)} min of video streaming`;
    return `similar to driving ${(grams / 120).toFixed(1)} km by car`;
  };

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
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

  const checklistSteps: ChecklistStep[] = [
    {
      id: "store_name",
      label: "Set your store name",
      description: "Choose the name customers will see on your shop",
      complete: !!storeName,
      actionLabel: "Set store name",
      actionPath: "/artist/profile?tab=profile",
    },
    {
      id: "avatar",
      label: "Add a profile photo",
      description: "Put a face to your craft",
      complete: !!profile?.avatar_url,
      actionLabel: "Upload photo",
      actionPath: "/artist/profile?tab=profile",
    },
    {
      id: "bio",
      label: "Write and publish your bio",
      description: "Tell your story — customers connect with the maker, not just the product",
      complete: !!profile?.is_bio_published,
      actionLabel: "Write bio",
      actionPath: "/artist/profile?tab=bio",
    },
    {
      id: "banner",
      label: "Upload a banner image",
      description: "Your shop's first impression",
      complete: !!bannerImageUrl,
      actionLabel: "Upload banner",
      actionPath: "/artist/dashboard#shop-banner",
    },
    {
      id: "listing",
      label: "Add at least one listing",
      description: "A shop needs something to sell",
      complete: stats.totalListings > 0,
      actionLabel: "Create listing",
      actionPath: "/artist/listings",
    },
    {
      id: "stripe",
      label: "Connect Stripe to receive payments",
      description: "Required to receive payouts when items sell",
      complete: payoutEnabled,
      actionLabel: "Connect Stripe",
      actionPath: "/artist/dashboard",
    },
  ];

  const completedCount = checklistSteps.filter((s) => s.complete).length;
  const allPrerequisitesDone = completedCount === checklistSteps.length;
  const progressPercent = Math.round((completedCount / checklistSteps.length) * 100);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">

          {/* Welcome Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#1A4A5C]">
              {greeting()}, {profile?.full_name?.split(" ")[0] || "Artist"}
            </h1>
            {storeName && (
              <p className="text-gray-700 mt-1">
                Managing{" "}
                <Link to={`/artists/${user?.id}/shop`} className="font-medium text-[#1A4A5C] hover:underline">
                  {storeName}
                </Link>
              </p>
            )}
            {(bannerImageUrl || allListingImages[0]) && (
              <div className="w-full h-48 mt-5 rounded-xl overflow-hidden shadow-sm">
                <img
                  src={bannerImageUrl || allListingImages[0].image_url}
                  alt={storeName || "Shop banner"}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Onboarding checklist — shown until shop is published and all steps complete */}
          {(!isShopPublished || completedCount < checklistSteps.length) && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">

              {/* Header + progress */}
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-gray-800">
                    {isShopPublished ? "Shop setup" : "Set up your shop"}
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {allPrerequisitesDone
                      ? isShopPublished
                        ? "Your shop is live — all steps complete"
                        : "Everything's ready — publish your shop when you're set"
                      : `${completedCount} of ${checklistSteps.length} steps complete`}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold text-[#4A90A4]">{progressPercent}%</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-5">
                <div
                  className="h-full bg-[#4A90A4] rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Steps */}
              <div className="space-y-2 mb-5">
                {checklistSteps.map((step) => (
                  <div
                    key={step.id}
                    className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                      step.complete ? "bg-emerald-50" : "bg-gray-50"
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                      step.complete ? "bg-emerald-500" : "border-2 border-gray-300"
                    }`}>
                      {step.complete && (
                        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                          <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${step.complete ? "text-emerald-700" : "text-gray-700"}`}>
                        {step.label}
                      </p>
                      {!step.complete && (
                        <p className="text-xs text-gray-400 mt-0.5">{step.description}</p>
                      )}
                    </div>

                    {step.id === "stripe" && !step.complete ? (
                      <button
                        type="button"
                        onClick={handleConnectStripe}
                        disabled={isConnectingStripe}
                        className="text-xs font-medium whitespace-nowrap flex-shrink-0 transition-colors text-[#4A90A4] hover:text-[#1A4A5C] disabled:opacity-60"
                      >
                        {isConnectingStripe ? "Connecting…" : `${step.actionLabel} →`}
                      </button>
                    ) : (
                      <Link
                        to={step.actionPath}
                        className={`text-xs font-medium whitespace-nowrap flex-shrink-0 transition-colors ${
                          step.complete
                            ? "text-emerald-600 hover:text-emerald-800"
                            : "text-[#4A90A4] hover:text-[#1A4A5C]"
                        }`}
                      >
                        {step.complete ? "Edit →" : `${step.actionLabel} →`}
                      </Link>
                    )}
                  </div>
                ))}
              </div>

              {/* Publish button — only enabled when all prerequisites done */}
              {!isShopPublished && (
                <div className={`rounded-lg p-4 ${allPrerequisitesDone ? "bg-[#EEF5F8] border border-[#C2E0EA]" : "bg-gray-50 border border-gray-100"}`}>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className={`text-sm font-medium ${allPrerequisitesDone ? "text-[#1A4A5C]" : "text-gray-400"}`}>
                        {allPrerequisitesDone
                          ? "You're ready to go live"
                          : `Complete all ${checklistSteps.length} steps to publish`}
                      </p>
                      {!allPrerequisitesDone && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          {checklistSteps.length - completedCount} {checklistSteps.length - completedCount === 1 ? "step" : "steps"} remaining
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      onClick={handleToggleShopPublished}
                      disabled={!allPrerequisitesDone}
                      className={`flex-shrink-0 ${
                        allPrerequisitesDone
                          ? "bg-[#2C3E4C] hover:bg-[#2C3E4C]/90 text-white"
                          : "bg-gray-100 text-gray-400 cursor-not-allowed"
                      }`}
                    >
                      Publish Shop
                    </Button>
                  </div>

                  {/* Always show — lets artist preview before publishing */}
                  <div className="mt-2 text-center">
                    <a
                      href={`/artists/${user?.id}/shop`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#4A90A4] hover:underline inline-flex items-center gap-1"
                    >
                      <Eye size={11} />
                      Preview your shop →
                    </a>
                  </div>
                </div>
              )}

              {/* If shop IS published, show a subtle "take offline" option */}
              {isShopPublished && (
                <div className="flex items-center justify-between pt-1">
                  <p className="text-xs text-gray-400">
                    Your shop is live at{" "}
                    <Link to={`/artists/${user?.id}/shop`} className="text-[#4A90A4] hover:underline" target="_blank">
                      artyssn.com/artists/{user?.id}/shop
                    </Link>
                  </p>
                  <button
                    type="button"
                    onClick={handleToggleShopPublished}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    Take offline
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Break status card — shown once shop is published */}
          {isShopPublished && (
            <div className={`rounded-xl border p-4 mb-6 ${
              onBreak
                ? "bg-amber-50 border-amber-200"
                : "bg-white border-gray-100"
            }`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                    onBreak ? "bg-amber-100" : "bg-[#EEF5F8]"
                  }`}>
                    <Coffee size={15} className={onBreak ? "text-amber-600" : "text-[#4A90A4]"} />
                  </div>
                  <div>
                    <p className={`text-sm font-semibold ${onBreak ? "text-amber-800" : "text-gray-800"}`}>
                      {onBreak ? "Your shop is on a break" : "Shop is active"}
                    </p>
                    <p className={`text-xs mt-0.5 ${onBreak ? "text-amber-600" : "text-gray-400"}`}>
                      {onBreak
                        ? breakReturnsAt
                          ? `Expected return: ${new Date(breakReturnsAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
                          : "Return date not set — your listings are hidden from browse and search"
                        : "Your listings are visible and customers can purchase"
                      }
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant={onBreak ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    if (onBreak) {
                      handleToggleBreak(false); // End break immediately, no modal needed
                    } else {
                      setShowBreakModal(true); // Show modal before activating
                    }
                  }}
                  className={onBreak
                    ? "bg-emerald-500 hover:bg-emerald-600 text-white flex-shrink-0"
                    : "border-amber-300 text-amber-700 hover:bg-amber-50 flex-shrink-0"
                  }
                >
                  {onBreak ? "End break" : "Take a break"}
                </Button>
              </div>
            </div>
          )}

          {/* Platform preferences card — shown once shop is published */}
          {isShopPublished && (
            <div className="bg-white rounded-xl border border-gray-100 p-4 mb-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <Settings size={14} className="text-gray-400" />
                Platform Preferences
              </h3>

              {/* Hero / promotional image use */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-700">
                    Feature my images on Artyssn
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                    Allow Artyssn to use images from your listings, bio, and stories
                    in platform hero images and discovery surfaces.{" "}
                    <Link to="/artist/tools" className="text-[#4A90A4] hover:underline">
                      Learn more →
                    </Link>
                  </p>
                </div>
                {/* Toggle */}
                <button
                  type="button"
                  onClick={() => handleToggleHeroOptOut(!heroOptOut)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0 mt-0.5 ${
                    !heroOptOut ? "bg-[#4A90A4]" : "bg-gray-200"
                  }`}
                  aria-label={heroOptOut ? "Enable platform image use" : "Disable platform image use"}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    !heroOptOut ? "translate-x-6" : "translate-x-1"
                  }`} />
                </button>
              </div>

              {heroOptOut && (
                <p className="text-xs text-amber-600 mt-2 flex items-center gap-1.5">
                  <AlertCircle size={11} className="flex-shrink-0" />
                  Your images are excluded from platform hero and promotional surfaces.
                </p>
              )}
            </div>
          )}

          {/* Terms agreement banner */}
          {!termsAgreed && (
            <div className="bg-red-50 border border-red-300 rounded-lg p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-red-800">Please agree to the Artist Agreement before opening your shop</p>
                  <p className="text-sm text-red-700 mt-0.5">Review and accept the platform's seller standards to activate your account.</p>
                </div>
              </div>
              <Link
                to="/artist/agreement"
                className="bg-red-500 hover:bg-red-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shrink-0 text-center"
              >
                Review & Agree
              </Link>
            </div>
          )}

          {/* Re-agreement banner — shown when artist has agreed but to an older version */}
          {termsAgreed && termsVersion !== null && termsVersion < CURRENT_TERMS_VERSION && !reagreementDismissed && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Info size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-800">
                    We've updated our Artist Agreement
                  </p>
                  <p className="text-sm text-amber-700 mt-0.5">
                    {TERMS_CHANGE_SUMMARY[CURRENT_TERMS_VERSION] ||
                      "Some terms have changed. Please take a moment to review the updates."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/artist/agreement"
                  onClick={handleReagreementDismiss}
                  className="bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors text-center"
                >
                  See what's new
                </Link>
                <button
                  type="button"
                  onClick={handleReagreementDismiss}
                  className="text-amber-400 hover:text-amber-600 flex-shrink-0"
                  aria-label="Dismiss"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          {/* Stripe Connect Banner */}
          {!payoutEnabled && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-5 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CreditCard size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-800">Connect your payment account</p>
                  <p className="text-sm text-amber-700 mt-0.5">
                    You need to connect a Stripe account before you can receive payouts from sales. This takes about 2 minutes.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                className="bg-amber-500 hover:bg-amber-600 text-white shrink-0"
                onClick={handleConnectStripe}
                disabled={isConnectingStripe || !termsAgreed}
                title={!termsAgreed ? "You must agree to the Artist Agreement first" : undefined}
              >
                {isConnectingStripe
                  ? <><Loader2 size={14} className="animate-spin mr-1.5" /> Connecting…</>
                  : "Connect Stripe"}
              </Button>
            </div>
          )}

          {/* Stats Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <Link to="/artist/listings" className="bg-white rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md hover:bg-[#EEF5F8] transition-all">
              <div className="w-12 h-12 bg-[#C2E0EA] rounded-full flex items-center justify-center flex-shrink-0">
                <Package size={22} className="text-[#4A90A4]" />
              </div>
              <div>
                <p className="text-2xl font-bold text-[#4A90A4]">{stats.totalListings}</p>
                <p className="text-sm text-gray-500">Listings</p>
              </div>
            </Link>

            <Link to="/artist/analytics" className="bg-white rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md hover:bg-[#EEF5F8] transition-all">
              <div className="w-12 h-12 bg-[#C2E0EA] rounded-full flex items-center justify-center flex-shrink-0">
                <Eye size={22} className="text-[#4A90A4]" />
              </div>
              <div>
                <p className="text-2xl font-bold text-[#4A90A4]">{stats.totalViews}</p>
                <p className="text-sm text-gray-500">Total Views</p>
              </div>
            </Link>

            <Link to="/artist/financials" className="bg-white rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md hover:bg-[#EEF5F8] transition-all">
              <div className="w-12 h-12 bg-[#C2E0EA] rounded-full flex items-center justify-center flex-shrink-0">
                <DollarSign size={22} className="text-[#4A90A4]" />
              </div>
              <div>
                <p className="text-2xl font-bold text-[#4A90A4]">${stats.totalRevenue.toFixed(2)}</p>
                <p className="text-sm text-gray-500">Gross Sales</p>
                <p className="text-xs text-gray-600">before platform fees</p>
              </div>
            </Link>

            <Link to="/artist/orders" className={`rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md transition-all ${stats.pendingOrders > 0 ? "bg-[#1A4A5C] hover:bg-[#1A4A5C]/90" : "bg-white hover:bg-[#EEF5F8]"}`}>
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${stats.pendingOrders > 0 ? "bg-white/20" : "bg-[#C2E0EA]"}`}>
                <ShoppingBag size={22} className={stats.pendingOrders > 0 ? "text-white" : "text-[#4A90A4]"} />
              </div>
              <div>
                <p className={`text-2xl font-bold ${stats.pendingOrders > 0 ? "text-white" : "text-[#4A90A4]"}`}>{stats.pendingOrders}</p>
                <p className={`text-sm ${stats.pendingOrders > 0 ? "text-white/70" : "text-gray-500"}`}>Pending Orders</p>
              </div>
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

            {/* Left Column */}
            <div className="lg:col-span-2 space-y-8">

              {/* To-Do List */}
              <div className="bg-white rounded-lg shadow-sm p-6">
                <h2 className="text-[1.7rem] font-semibold text-[#4A90A4] mb-4">
                  To-Do
                </h2>
                {stats.pendingOrders === 0 ? (
                  <div className="flex items-center gap-3 text-[#1A4A5C] bg-[#D8ECF2] rounded-lg p-4">
                    <CheckSquare size={20} />
                    <p className="text-sm font-medium">You're all caught up! Nothing needs attention right now.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {stats.pendingOrders > 0 && (
                      <div className="flex items-center justify-between p-3 bg-[#EEF5F8] rounded-lg border border-[#4A90A4]">
                        <div className="flex items-center gap-3">
                          <AlertCircle size={18} className="text-[#4A90A4]" />
                          <div>
                            <p className="text-sm font-medium text-gray-800">
                              {stats.pendingOrders} order{stats.pendingOrders > 1 ? "s" : ""} need{stats.pendingOrders === 1 ? "s" : ""} shipping
                            </p>
                            <p className="text-xs text-gray-500">Mark as shipped once sent</p>
                          </div>
                        </div>
                        <Button variant="outline" size="sm" asChild>
                          <Link to="/artist/orders">View Orders</Link>
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* Terms agreement nudge */}
                {!termsAgreed && (
                  <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-300 mt-3">
                    <div className="flex items-center gap-3">
                      <AlertCircle size={18} className="text-red-500 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-gray-800">Agree to the Artist Agreement</p>
                        <p className="text-xs text-gray-500">Required before your shop can go live</p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/artist/agreement">Review</Link>
                    </Button>
                  </div>
                )}

                {/* Stripe connect nudge */}
                {!payoutEnabled && (
                  <div className="flex items-center justify-between p-3 bg-amber-50 rounded-lg border border-amber-300 mt-3">
                    <div className="flex items-center gap-3">
                      <CreditCard size={18} className="text-amber-500 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-gray-800">Connect your payment account</p>
                        <p className="text-xs text-gray-500">Required to receive payouts from sales</p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleConnectStripe}
                      disabled={isConnectingStripe}
                    >
                      {isConnectingStripe ? <Loader2 size={14} className="animate-spin" /> : "Connect"}
                    </Button>
                  </div>
                )}

                {/* Profile completion nudge */}
                {!storeName && (
                  <div className="flex items-center justify-between p-3 bg-[#D8ECF2] rounded-lg border border-[#C2E0EA] mt-3">
                    <div className="flex items-center gap-3">
                      <AlertCircle size={18} className="text-[#4A90A4]" />
                      <div>
                        <p className="text-sm font-medium text-gray-800">Complete your profile</p>
                        <p className="text-xs text-gray-500">Add a store name and bio to attract buyers</p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/artist/profile">Edit Profile</Link>
                    </Button>
                  </div>
                )}

                {/* Bio publish nudge */}
                {!profile?.is_bio_published && (
                  <div className="flex items-center justify-between p-3 bg-[#EEF5F8] rounded-lg border border-[#C2E0EA] mt-3">
                    <div className="flex items-center gap-3">
                      <BookOpen size={18} className="text-[#4A90A4] flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-gray-800">Your bio page isn't live yet</p>
                        <p className="text-xs text-gray-500">
                          Tell your story — customers sent to your bio are redirected to your shop until you publish it.
                        </p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" asChild className="flex-shrink-0">
                      <Link to="/artist/profile">Write Bio</Link>
                    </Button>
                  </div>
                )}
              </div>

              {/* Recent Listings */}
              <div className="bg-white rounded-lg shadow-sm p-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-[1.7rem] font-semibold text-[#4A90A4]">
                    Recent Listings
                  </h2>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/artist/listings" className="flex items-center gap-1 text-[#4A90A4]">
                      View All <ArrowRight size={14} />
                    </Link>
                  </Button>
                </div>

                {recentListings.length === 0 ? (
                  <div className="text-center py-8 text-gray-600">
                    <Package size={40} className="mx-auto mb-3 opacity-40" />
                    <p className="mb-4">No listings yet</p>
                    <Button className="bg-[#4A90A4] hover:bg-[#62A8BC]" asChild>
                      <Link to="/artist/listings">
                        <Plus size={16} className="mr-2" /> Add Your First Item
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentListings.map((item) => (
                      <Link
                        key={item.id}
                        to={`/product/${item.id}`}
                        className="flex items-center gap-4 p-3 rounded-lg hover:bg-[#EEF5F8] transition-colors group"
                      >
                        <div className="w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100">
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-800 truncate group-hover:text-[#4A90A4] transition-colors">{item.title}</p>
                          <p className="text-sm text-gray-500">{item.category}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="font-semibold text-[#4A90A4]">${item.price.toFixed(2)}</p>
                          <div className="flex items-center gap-1 text-xs text-gray-600 justify-end">
                            <Eye size={11} /> {item.view_count || 0}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Shop Banner */}
              <div id="shop-banner" className="bg-white rounded-lg shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[1.7rem] font-semibold text-[#4A90A4] flex items-center gap-2">
                    <LayoutTemplate size={22} /> Shop Banner
                  </h2>
                  {bannerImageUrl && (
                    <button
                      onClick={() => handleSetBanner(null)}
                      disabled={isSavingBanner}
                      className="text-xs text-gray-600 hover:text-gray-800 disabled:opacity-50"
                    >
                      Reset to auto
                    </button>
                  )}
                </div>
                <p className="text-xs text-gray-600 mb-3">
                  {bannerImageUrl
                    ? "Using your selected image below."
                    : "Auto — defaults to your first featured item's image, or your most recent listing if none are featured."}
                </p>
                {/* Preview */}
                <div className="relative w-full h-32 rounded-lg overflow-hidden bg-gray-100 mb-4">
                  {(pendingBannerUrl || bannerImageUrl || allListingImages[0]?.image_url) ? (
                    <>
                    <img
                      src={pendingBannerUrl || bannerImageUrl || allListingImages[0]?.image_url}
                      alt="Banner preview"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/40" />
                    <div className="absolute bottom-0 left-0 right-0 px-4 py-3 bg-gradient-to-t from-black/70 via-black/30 to-transparent">
                      <p className="text-sm font-bold text-white font-fraunces leading-tight drop-shadow-md">
                        {storeName || profile?.full_name || "Shop"}
                      </p>
                      {storeName && profile?.full_name && (
                        <p className="text-white/70 text-[10px] mt-0.5">{profile.full_name}</p>
                      )}
                    </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">
                      <LayoutTemplate size={32} />
                    </div>
                  )}
                  {!bannerImageUrl && !pendingBannerUrl && allListingImages.length > 0 && (
                    <div className="absolute bottom-2 left-2 bg-black/50 text-white text-xs px-2 py-0.5 rounded">
                      Auto
                    </div>
                  )}
                  {pendingBannerUrl && pendingBannerUrl !== bannerImageUrl && (
                    <div className="absolute bottom-2 left-2 bg-amber-500/80 text-white text-xs px-2 py-0.5 rounded">
                      Unsaved
                    </div>
                  )}
                </div>

                {/* Image picker */}
                <div className="mb-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-gray-500">
                      Choose from your listing images or upload a custom one.{" "}
                      <Link to="/artist/listings" className="text-[#4A90A4] hover:underline">Manage listings</Link>.
                    </p>
                    <div className="flex gap-1 ml-3 flex-shrink-0">
                      <button
                        onClick={() => { setBannerSort("date"); setBannerCategory(null); }}
                        className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${bannerSort === "date" ? "bg-[#4A90A4] text-white border-[#4A90A4]" : "text-gray-500 border-gray-300 hover:border-[#4A90A4]"}`}
                      >
                        Date
                      </button>
                      <button
                        onClick={() => setBannerSort("category")}
                        className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${bannerSort === "category" ? "bg-[#4A90A4] text-white border-[#4A90A4]" : "text-gray-500 border-gray-300 hover:border-[#4A90A4]"}`}
                      >
                        Category
                      </button>
                    </div>
                  </div>
                  {bannerSort === "category" && (() => {
                    const cats = [...new Set(allListingImages.map(i => i.category).filter(Boolean))] as string[];
                    return cats.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {cats.map(cat => (
                          <button
                            key={cat}
                            onClick={() => setBannerCategory(prev => prev === cat ? null : cat)}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${bannerCategory === cat ? "bg-[#2E7D7A] text-white border-[#2E7D7A]" : "text-gray-500 border-gray-300 hover:border-[#4A90A4]"}`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    ) : null;
                  })()}
                </div>
                <div className="grid grid-cols-8 gap-1 max-h-48 overflow-y-auto pr-0.5">
                  {/* Custom upload tile */}
                  <label className={`relative aspect-square rounded-md overflow-hidden border-2 border-dashed cursor-pointer transition-all flex flex-col items-center justify-center gap-0.5 ${isUploadingCustomBanner || convertingBannerHeic ? "opacity-50 pointer-events-none" : "border-gray-300 hover:border-[#4A90A4] hover:bg-[#EEF5F8]"}`}>
                    {isUploadingCustomBanner || convertingBannerHeic
                      ? <Loader2 size={12} className="animate-spin text-[#4A90A4]" />
                      : <Upload size={12} className="text-gray-400" />}
                    <span className="text-[8px] text-gray-500 text-center leading-tight px-0.5">
                      {convertingBannerHeic ? "Converting…" : isUploadingCustomBanner ? "…" : "Upload"}
                    </span>
                    <input type="file" accept="image/*,.heic,.heif" className="hidden" onChange={handleCustomBannerFile} disabled={isUploadingCustomBanner || convertingBannerHeic} />
                  </label>

                  {/* Custom uploaded banner tiles */}
                  {customBannerUrls.map((url) => {
                    const isDeleting = deletingBannerUrls.has(url);
                    return (
                      <div
                        key={url}
                        className={`relative aspect-square rounded-md overflow-hidden border-2 transition-all group ${
                          isDeleting
                            ? "border-transparent opacity-50"
                            : (pendingBannerUrl ?? bannerImageUrl) === url
                              ? "border-[#4A90A4] scale-105"
                              : "border-transparent hover:border-gray-300"
                        }`}
                      >
                        <img src={url} alt="Custom banner" className="w-full h-full object-cover" />
                        {isDeleting ? (
                          <div className="absolute inset-0 bg-black/50" />
                        ) : (
                          <>
                            <button
                              onClick={() => setPendingBannerUrl(url)}
                              disabled={isSavingBanner}
                              title="Custom upload"
                              className="absolute inset-0 w-full h-full"
                            />
                            <div className="absolute bottom-0 left-0 right-0 bg-[#2E7D7A]/70 text-[7px] text-white text-center py-0.5 leading-tight pointer-events-none">
                              Custom
                            </div>
                            {(pendingBannerUrl ?? bannerImageUrl) === url && (
                              <div className="absolute inset-0 bg-[#4A90A4]/20 flex items-center justify-center pointer-events-none">
                                <Check size={16} className="text-white drop-shadow" />
                              </div>
                            )}
                            <button
                              onClick={() => handleDeleteCustomBanner(url)}
                              title="Delete"
                              className="absolute top-0.5 right-0.5 z-10 bg-black/60 hover:bg-red-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <X size={8} />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}

                  {/* Listing image tiles */}
                  {[...allListingImages]
                    .filter(item => bannerSort !== "category" || !bannerCategory || item.category === bannerCategory)
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setPendingBannerUrl(item.image_url)}
                      disabled={isSavingBanner}
                      title={item.title}
                      className={`relative aspect-square rounded-md overflow-hidden border-2 transition-all disabled:opacity-50 ${
                        (pendingBannerUrl ?? bannerImageUrl) === item.image_url
                          ? "border-[#4A90A4] scale-105"
                          : "border-transparent hover:border-gray-300"
                      }`}
                    >
                      <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                      {(pendingBannerUrl ?? bannerImageUrl) === item.image_url && (
                        <div className="absolute inset-0 bg-[#4A90A4]/20 flex items-center justify-center">
                          <Check size={16} className="text-white drop-shadow" />
                        </div>
                      )}
                    </button>
                  ))}

                  {allListingImages.length === 0 && (
                    <p className="col-span-3 text-xs text-gray-500 self-center">No listing images yet.</p>
                  )}
                </div>

                {deletingBannerUrls.size > 0 && (
                  <div className="mt-2 flex items-center justify-between bg-gray-100 rounded-lg px-3 py-2 text-xs text-gray-600">
                    <span>{deletingBannerUrls.size === 1 ? "Image removed" : `${deletingBannerUrls.size} images removed`}</span>
                    <button
                      onClick={() => [...deletingBannerUrls].forEach(url => handleUndoDeleteBanner(url))}
                      className="text-[#4A90A4] font-medium hover:underline ml-4"
                    >
                      Undo
                    </button>
                  </div>
                )}

                {pendingBannerUrl && pendingBannerUrl !== bannerImageUrl && (
                  <button
                    onClick={() => handleSetBanner(pendingBannerUrl)}
                    disabled={isSavingBanner}
                    className="mt-3 w-full py-2 rounded-lg bg-[#4A90A4] hover:bg-[#4A90A4]/90 text-white text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSavingBanner ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                    Save banner
                  </button>
                )}
              </div>

            </div>

            {/* Right Column */}
            <div className="space-y-6">

              {/* Quick Actions */}
              <div className="bg-white rounded-lg shadow-sm p-6">
                <h2 className="text-lg font-semibold text-[#4A90A4] mb-4">Quick Actions</h2>
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]"
                    asChild
                  >
                    <Link to="/artist/listings">
                      <Plus size={16} className="mr-2" /> Add New Listing
                    </Link>
                  </Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
                    <Link to={`/artists/${user?.id}/shop`}>
                      <ExternalLink size={16} className="mr-2" /> View My Shop
                    </Link>
                  </Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
                    <Link to="/artist/listings">
                      <Package size={16} className="mr-2" /> Manage Listings
                    </Link>
                  </Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
  <Link to="/artist/orders">
    <ShoppingBag size={16} className="mr-2" /> Orders
  </Link>
</Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
                    <Link to="/artist/profile">
                      <User size={16} className="mr-2" /> Edit Profile
                    </Link>
                  </Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
  <Link to="/artist/stories">
    <BookOpen size={16} className="mr-2" /> Story Library
  </Link>
</Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
                    <Link to="/artist/analytics">
                      <BarChart2 size={16} className="mr-2" /> View Analytics
                    </Link>
                  </Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
                    <Link to="/artist/forum">
                      <MessageSquare size={16} className="mr-2" /> Artist Forum
                    </Link>
                  </Button>
                  <Button variant="outline" className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]" asChild>
                    <Link to="/artist/tools">
                      <Wrench size={16} className="mr-2" /> Artist Tools
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Custom Orders */}
              <div className="bg-white rounded-lg shadow-sm p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Pencil size={16} className="text-[#4A90A4]" />
                      <h2 className="text-lg font-semibold text-[#4A90A4]">Custom Orders</h2>
                    </div>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      {acceptsCustomOrders
                        ? "Customers can send you custom work inquiries from your shop page."
                        : "Enable to show a \"Commission Custom Work\" button on your shop page."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCustomOrders}
                    disabled={isTogglingCustomOrders}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 ${
                      acceptsCustomOrders ? "bg-[#4A90A4]" : "bg-gray-200"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        acceptsCustomOrders ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Platform Tips */}
              <div className="bg-[#4A90A4] rounded-lg shadow-sm p-6 text-white">
                <h2 className="text-lg font-semibold mb-3">Quick Tip</h2>
                <p className="text-sm text-white/80 leading-relaxed">
                  Listings with 3 or more photos get significantly more views. 
                  Try adding multiple angles of your work to attract more buyers!
                </p>
                <Button
                  size="sm"
                  className="mt-4 bg-[#C2E0EA] hover:bg-[#A8CDD9] text-[#1A4A5C] font-semibold"
                  asChild
                >
                  <Link to="/artist/tools">View All Tips</Link>
                </Button>
              </div>

              {/* AI Usage */}
              {aiUsage !== null && aiUsage.count > 0 && (
                <div className="bg-[#C2E0EA] border border-[#4A90A4]/30 rounded-lg shadow-sm p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <Leaf size={16} className="text-[#1A4A5C]" />
                    <h2 className="text-sm font-semibold text-[#1A4A5C]">Your AI Usage</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div className="bg-white rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-[#1A4A5C]">{aiUsage.count}</p>
                      <p className="text-xs text-gray-500 mt-0.5">AI assists</p>
                    </div>
                    <div className="bg-white rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-[#1A4A5C]">{aiUsage.grams.toFixed(1)}g</p>
                      <p className="text-xs text-gray-500 mt-0.5">est. CO₂</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#1A4A5C]/80 mb-3">
                    {aiUsage.grams.toFixed(1)}g is roughly {co2Equivalence(aiUsage.grams)}.
                  </p>
                  <p className="text-xs text-[#1A4A5C]/70 leading-relaxed mb-3">
                    Artyssn purchases carbon offsets to cover AI emissions across the platform.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4] text-xs"
                    asChild
                  >
                    <Link to="/artist/tools">Learn more in Artist Tools</Link>
                  </Button>
                </div>
              )}

              {/* Forum Activity Feed */}
              <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                <div className="px-5 pt-5 pb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
                      <MessageSquare size={15} className="text-[#4A90A4]" />
                      Artist Community
                    </h2>
                    <p className="text-xs text-gray-400 mt-0.5">Recent discussions</p>
                  </div>
                  <Link
                    to="/artist/forum"
                    className="text-xs text-[#4A90A4] hover:text-[#1A4A5C] font-medium transition-colors flex items-center gap-1"
                  >
                    View all <ArrowUpRight size={11} />
                  </Link>
                </div>

                {forumPosts.length === 0 ? (
                  /* Empty state — forum exists but has no posts yet */
                  <div className="px-5 pb-5">
                    <div className="bg-[#EEF5F8] rounded-lg p-4 text-center">
                      <p className="text-sm text-gray-500 mb-3">
                        Be the first to start a conversation in the artist community.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-[#4A90A4] text-[#4A90A4] hover:bg-[#EEF5F8]"
                        asChild
                      >
                        <Link to="/artist/forum">
                          <MessageSquarePlus size={13} className="mr-1.5" /> Start a discussion
                        </Link>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Post list */}
                    <div className="divide-y divide-gray-50">
                      {forumPosts.map((post) => (
                        <Link
                          key={post.id}
                          to="/artist/forum"
                          className="flex items-start gap-3 px-5 py-3.5 hover:bg-gray-50 transition-colors group"
                        >
                          {/* Question/discussion indicator */}
                          <div className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            post.is_question
                              ? "bg-amber-100 text-amber-700"
                              : "bg-[#EEF5F8] text-[#4A90A4]"
                          }`}>
                            {post.is_question ? "?" : "·"}
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate group-hover:text-[#1A4A5C] transition-colors">
                              {post.title}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs text-gray-400">
                                {post.author?.full_name || "Artist"}
                              </span>
                              <span className="text-gray-200 text-xs">·</span>
                              <span className="text-xs text-gray-400">
                                {formatRelativeTime(post.created_at)}
                              </span>
                            </div>
                          </div>

                          {/* Stats */}
                          <div className="flex items-center gap-2.5 flex-shrink-0 text-xs text-gray-400">
                            {post.replyCount > 0 && (
                              <span className="flex items-center gap-0.5">
                                <MessageSquare size={10} />
                                {post.replyCount}
                              </span>
                            )}
                            {post.voteCount > 0 && (
                              <span className="flex items-center gap-0.5">
                                <ThumbsUp size={10} />
                                {post.voteCount}
                              </span>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>

                    {/* Footer CTA */}
                    <div className="px-5 py-3 border-t border-gray-50">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-[#4A90A4] hover:bg-[#EEF5F8] hover:text-[#1A4A5C] justify-center text-xs"
                        asChild
                      >
                        <Link to="/artist/forum">
                          <MessageSquarePlus size={12} className="mr-1.5" /> Start a new discussion
                        </Link>
                      </Button>
                    </div>
                  </>
                )}
              </div>

            </div>
          </div>
        </div>
      </div>
      <Footer />
      {showBreakModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-gray-800">Take a break</h3>
              <p className="text-xs text-gray-500 mt-1">
                Your listings will be hidden from browse and search. Customers can still view
                your shop page and see that you're on a break. Existing orders are unaffected.
              </p>
            </div>

            {/* Unfulfilled orders warning */}
            {stats.pendingOrders > 0 && (
              <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertCircle size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-800">
                    You have {stats.pendingOrders} unfulfilled {stats.pendingOrders === 1 ? "order" : "orders"}
                  </p>
                  <p className="text-xs text-amber-600 mt-0.5">
                    Please ship these before your break or customers will be waiting.{" "}
                    <Link
                      to="/artist/orders"
                      onClick={() => setShowBreakModal(false)}
                      className="underline hover:no-underline"
                    >
                      View orders →
                    </Link>
                  </p>
                </div>
              </div>
            )}

            {/* Optional return date */}
            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">
                Expected return date <span className="text-gray-400">(optional — shown on your shop page)</span>
              </label>
              <input
                type="date"
                value={breakReturnsAt}
                onChange={(e) => setBreakReturnsAt(e.target.value)}
                min={new Date().toISOString().slice(0, 10)}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
              />
            </div>

            {/* Optional message */}
            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">
                Message to customers <span className="text-gray-400">(optional)</span>
              </label>
              <textarea
                value={breakMessage}
                onChange={(e) => setBreakMessage(e.target.value)}
                placeholder="e.g. Taking some time to restock materials. Back soon!"
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
                rows={2}
                maxLength={200}
              />
              <p className="text-xs text-gray-400 mt-1 text-right">{breakMessage.length}/200</p>
            </div>

            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowBreakModal(false)}
                className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2 border border-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleToggleBreak(true)}
                className="text-sm bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg"
              >
                Start break
              </button>
            </div>
          </div>
        </div>
      )}
      {bannerEditorSrc && (
        <BannerEditor
          src={bannerEditorSrc}
          onConfirm={handleCustomBannerConfirm}
          onCancel={handleCustomBannerCancel}
          viewHeight={102}
          outputHeight={256}
        />
      )}
      <ImageEditor
        image={shopBannerEditItem as any}
        open={!!shopBannerEditItem}
        onClose={() => setShopBannerEditItem(null)}
        onApply={handleShopBannerImageEditorApply as any}
      />
    </>
  );
};

export default ArtistDashboard;
