import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import {
  Package,
  BarChart2,
  MessageSquare,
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
} from "lucide-react";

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
};

const ArtistDashboard = () => {
  const { user, profile } = useAuthStore();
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
  const [payoutEnabled, setPayoutEnabled] = useState<boolean>(true);
  const [isConnectingStripe, setIsConnectingStripe] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState<boolean>(true);
  const [acceptsCustomOrders, setAcceptsCustomOrders] = useState(false);
  const [isTogglingCustomOrders, setIsTogglingCustomOrders] = useState(false);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user) return;
      setIsLoading(true);

      try {
        // Fetch artist account / store name / banner
        const { data: accountData } = await supabase
          .from("artist_accounts")
          .select("store_name, banner_image_url, payout_enabled, stripe_connect_id")
          .eq("user_id", user.id)
          .single();
        setStoreName(accountData?.store_name || null);
        setBannerImageUrl(accountData?.banner_image_url || null);
        setPayoutEnabled(accountData?.payout_enabled === true && !!accountData?.stripe_connect_id);

        const { data: profileData } = await supabase
          .from("profiles")
          .select("terms_agreed_at, accepts_custom_orders")
          .eq("id", user.id)
          .single();
        setTermsAgreed(!!profileData?.terms_agreed_at);
        setAcceptsCustomOrders(profileData?.accepts_custom_orders ?? false);

        // Fetch listings
        const { data: listings } = await supabase
          .from("items")
          .select("id, title, price, image_url, category, status, view_count")
          .eq("artist_id", user.id)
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
          .map((item) => ({ id: item.id, title: item.title, image_url: item.image_url }));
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

      } catch (err) {
        console.error("Dashboard fetch error:", err instanceof Error ? err.message : err);
        toast({ title: "Could not load dashboard data", description: getErrorMessage(err), variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, [user?.id]);

  const handleConnectStripe = async () => {
    if (!user) return;
    setIsConnectingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("artist-onboarding", {
        body: {
          storeName: storeName || profile?.full_name || "My Shop",
          email: user.email,
          url: window.location.origin,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.url) window.location.href = data.url;
    } catch (err) {
      toast({ title: "Failed to connect Stripe", description: getErrorMessage(err, "Could not start the Stripe connection. Please try again."), variant: "destructive" });
    } finally {
      setIsConnectingStripe(false);
    }
  };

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
                Managing <span className="font-medium text-[#1A4A5C]">{storeName}</span>
              </p>
            )}
            {heroImages[0] && (
              <div className="w-full h-48 mt-5 rounded-xl overflow-hidden shadow-sm">
                <img
                  src={heroImages[0].image_url}
                  alt={heroImages[0].title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Terms agreement banner */}
          {!termsAgreed && (
            <div className="bg-red-50 border border-red-300 rounded-lg p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-red-800">You must agree to the Artist Agreement before opening your shop</p>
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
              <div className="bg-white rounded-lg shadow-sm p-6">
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
                    <img
                      src={pendingBannerUrl || bannerImageUrl || allListingImages[0]?.image_url}
                      alt="Banner preview"
                      className="w-full h-full object-cover"
                    />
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

                {/* Thumbnail picker */}
                {allListingImages.length > 0 ? (
                  <>
                    <p className="text-xs text-gray-600 mb-2">Click an image to select, then save</p>
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {allListingImages.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setPendingBannerUrl(item.image_url)}
                          disabled={isSavingBanner}
                          title={item.title}
                          className={`relative flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all disabled:opacity-50 ${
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
                    </div>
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
                  </>
                ) : (
                  <p className="text-sm text-gray-600">Add listings to choose a banner image.</p>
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

              {/* Forum Teaser */}
              <div className="bg-white rounded-lg shadow-sm p-6">
                <h2 className="text-lg font-semibold text-[#4A90A4] mb-2">
                  Artist Community
                </h2>
                <p className="text-sm text-gray-500 mb-4">
                  Connect with fellow artists, share tips, and get support from the Artyssn community.
                </p>
                <Button
                  variant="outline"
                  className="w-full justify-start bg-[#4A90A4] hover:bg-[#62A8BC] text-white border-[#4A90A4]"
                  asChild
                >
                  <Link to="/artist/forum">
                    <MessageSquare size={16} className="mr-2" /> Join the Conversation
                  </Link>
                </Button>
              </div>

            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistDashboard;
