import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { supabase } from "@/lib/supabaseClient";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { toast } from "@/hooks/use-toast";
import {
  LayoutDashboard, ShoppingBag, Users, Star,
  TrendingUp, Package, Trash2, ExternalLink, ChevronDown,
  Flag, Lightbulb, ThumbsUp, ArrowRight, ArrowUp, ArrowDown, ChevronsUpDown, RotateCcw, AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import LoadingSpinner from "@/components/LoadingSpinner";

// ── Types ──────────────────────────────────────────────
type Order = {
  id: string;
  created_at: string;
  status: string;
  total_amount: number;
  user_id: string;
  tracking_number: string | null;
  customer_name: string | null;
};

type RevenueBreakdown = { weekly: number; monthly: number; ytd: number; allTime: number };
type RevenueFilter = "weekly" | "monthly" | "ytd" | "allTime";
type ArtistSortField = "name" | "revenue" | "listings" | "rating" | "lastSale" | "joined";

type Artist = {
  id: string;
  full_name: string | null;
  created_at: string;
  store_name: string | null;
  item_count: number;
  revenue: RevenueBreakdown;
  rating: number | null;
  lastSaleAt: string | null;
};

type Review = {
  id: string;
  created_at: string;
  rating: number;
  comment: string | null;
  reviewer_name: string | null;
  item_title: string | null;
  item_id: string;
};

type FeedbackSubmission = {
  id: string;
  created_at: string;
  submitter_name: string | null;
  title: string;
  description: string;
  status: string;
  user_id: string | null;
};

type Listing = {
  id: string;
  title: string;
  price: number;
  category: string | null;
  created_at: string;
  artist_id: string;
  artist_name: string | null;
  image_url: string | null;
};

type FeatureRequest = {
  id: string;
  title: string;
  content: string;
  created_at: string;
  author_name: string | null;
  vote_count: number;
};

type ReturnRecord = {
  id: string;
  order_id: string;
  created_at: string;
  reason: string;
  status: string;
  is_full_refund: boolean;
  carrier_claim_needed: boolean;
  dispute_flagged: boolean;
  customer_photo_url: string | null;
  artist_condition: string | null;
  artist_condition_photo_url: string | null;
  label_cost_cents: number;
  refund_amount_cents: number | null;
  customer_name: string | null;
};

type Stats = {
  totalRevenueCents: number;
  orderCount: number;
  artistCount: number;
  listingCount: number;
  reviewCount: number;
  feedbackCount: number;
  featureRequestCount: number;
  returnCount: number;
};

// ── Helpers ────────────────────────────────────────────
const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const fmtDate = (s: string) =>
  new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const STATUS_BADGE: Record<string, string> = {
  pending:          "bg-amber-50 text-amber-700 border-amber-200",
  paid:             "bg-amber-50 text-amber-700 border-amber-200",
  processing:       "bg-amber-50 text-amber-700 border-amber-200",
  shipped:          "bg-blue-50 text-blue-700 border-blue-200",
  delivered:        "bg-emerald-50 text-emerald-700 border-emerald-200",
  completed:        "bg-green-50 text-green-700 border-green-200",
  cancelled:        "bg-red-50 text-red-700 border-red-200",
  return_requested: "bg-purple-50 text-purple-700 border-purple-200",
  return_received:  "bg-violet-50 text-violet-700 border-violet-200",
};

const FEEDBACK_BADGE: Record<string, string> = {
  open:      "bg-amber-50 text-amber-700 border-amber-200",
  in_review: "bg-blue-50 text-blue-700 border-blue-200",
  resolved:  "bg-green-50 text-green-700 border-green-200",
};

const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "completed", "cancelled", "return_requested", "return_received"];

type Tab = "overview" | "revenue" | "orders" | "listings" | "artists" | "reviews" | "feature-requests" | "bug-reports" | "returns";

// ── Component ──────────────────────────────────────────
const AdminDashboard = () => {
  const { profile, isAdmin } = useAuthStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>("overview");
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState<Stats>({
    totalRevenueCents: 0, orderCount: 0, artistCount: 0,
    listingCount: 0, reviewCount: 0, feedbackCount: 0, featureRequestCount: 0, returnCount: 0,
  });
  const [orders, setOrders] = useState<Order[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackSubmission[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [featureRequests, setFeatureRequests] = useState<FeatureRequest[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [orderFilter, setOrderFilter] = useState("all");
  const [revenueFilter, setRevenueFilter] = useState<RevenueFilter>("allTime");
  const [artistSort, setArtistSort] = useState<{ field: ArtistSortField; dir: "asc" | "desc" }>({ field: "revenue", dir: "desc" });
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (profile && !isAdmin()) navigate("/unauthorized");
  }, [profile, isAdmin, navigate]);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [ordersRes, artistsRes, reviewsRes, itemsRes, feedbackRes, featureReqRes, orderItemsRes, returnsRes] = await Promise.all([
        supabase.from("orders").select("id, created_at, status, total_amount, user_id, tracking_number").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name, created_at, artist_accounts(store_name)").eq("role", "artist").order("created_at", { ascending: false }),
        supabase.from("product_reviews").select("id, created_at, rating, comment, reviewer_name, item_id, items(title)").order("created_at", { ascending: false }),
        supabase.from("items").select("id, title, price, category, created_at, image_url, artist_id").eq("status", "active").order("created_at", { ascending: false }),
        supabase.from("feedback_submissions").select("id, created_at, submitter_name, title, description, status, user_id").order("created_at", { ascending: false }),
        supabase.from("forum_posts").select("id, title, content, created_at, author_id, author:profiles(full_name)").eq("is_feature_request", true).order("created_at", { ascending: false }),
        supabase.from("order_items").select("price, quantity, items(artist_id), orders(created_at, status)"),
        supabase.from("return_requests").select("id, order_id, created_at, reason, status, is_full_refund, carrier_claim_needed, dispute_flagged, customer_photo_url, artist_condition, artist_condition_photo_url, label_cost_cents, refund_amount_cents, user_id").order("created_at", { ascending: false }),
      ]);

      // Customer names
      const rawOrders = (ordersRes.data || []) as Omit<Order, "customer_name">[];
      const uniqueUserIds = [...new Set(rawOrders.map((o) => o.user_id))];
      const profilesData = uniqueUserIds.length > 0
        ? (await supabase.from("profiles").select("id, full_name").in("id", uniqueUserIds)).data || []
        : [];
      const profileMap = new Map(profilesData.map((p: { id: string; full_name: string | null }) => [p.id, p.full_name]));
      const enrichedOrders: Order[] = rawOrders.map((o) => ({
        ...o,
        customer_name: profileMap.get(o.user_id) ?? null,
      }));

      // Artist item counts
      const countMap: Record<string, number> = {};
      for (const item of (itemsRes.data || []) as { artist_id: string }[]) {
        countMap[item.artist_id] = (countMap[item.artist_id] || 0) + 1;
      }

      // Per-artist revenue, last sale, and rating
      const now = new Date();
      const weekAgo  = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      const yearStart = new Date(now.getFullYear(), 0, 1);
      const revenueMap: Record<string, RevenueBreakdown> = {};
      const lastSaleMap: Record<string, string> = {};

      for (const oi of (orderItemsRes.data || []) as {
        price: number; quantity: number;
        items: { artist_id: string }[] | null;
        orders: { created_at: string; status: string }[] | null;
      }[]) {
        const item0 = oi.items?.[0];
        const order0 = oi.orders?.[0];
        if (!item0?.artist_id || !order0 || order0.status === "cancelled") continue;
        const aid = item0.artist_id;
        const d   = new Date(order0.created_at);
        const amt = oi.price * oi.quantity;
        if (!revenueMap[aid]) revenueMap[aid] = { weekly: 0, monthly: 0, ytd: 0, allTime: 0 };
        revenueMap[aid].allTime += amt;
        if (d >= yearStart) revenueMap[aid].ytd     += amt;
        if (d >= monthAgo)  revenueMap[aid].monthly += amt;
        if (d >= weekAgo)   revenueMap[aid].weekly  += amt;
        if (!lastSaleMap[aid] || order0.created_at > lastSaleMap[aid]) {
          lastSaleMap[aid] = order0.created_at;
        }
      }

      // Average rating per artist via item→artist lookup
      const itemArtistMap = new Map<string, string>(
        (itemsRes.data || []).map((item: { id: string; artist_id: string }) => [item.id, item.artist_id])
      );
      const ratingAccum: Record<string, { sum: number; count: number }> = {};
      for (const review of (reviewsRes.data || []) as { item_id: string; rating: number }[]) {
        const aid = itemArtistMap.get(review.item_id);
        if (!aid) continue;
        if (!ratingAccum[aid]) ratingAccum[aid] = { sum: 0, count: 0 };
        ratingAccum[aid].sum   += review.rating;
        ratingAccum[aid].count += 1;
      }

      const enrichedArtists: Artist[] = ((artistsRes.data || []) as {
        id: string; full_name: string | null; created_at: string;
        artist_accounts: { store_name: string | null }[] | null;
      }[]).map((a) => ({
        id: a.id, full_name: a.full_name, created_at: a.created_at,
        store_name: a.artist_accounts?.[0]?.store_name ?? null,
        item_count: countMap[a.id] || 0,
        revenue:    revenueMap[a.id] ?? { weekly: 0, monthly: 0, ytd: 0, allTime: 0 },
        rating:     ratingAccum[a.id] ? ratingAccum[a.id].sum / ratingAccum[a.id].count : null,
        lastSaleAt: lastSaleMap[a.id] ?? null,
      }));

      const enrichedReviews: Review[] = ((reviewsRes.data || []) as {
        id: string; created_at: string; rating: number; comment: string | null;
        reviewer_name: string | null; item_id: string; items: { title: string }[] | null;
      }[]).map((r) => ({
        id: r.id, created_at: r.created_at, rating: r.rating, comment: r.comment,
        reviewer_name: r.reviewer_name, item_id: r.item_id, item_title: r.items?.[0]?.title ?? null,
      }));

      // Listings with artist names
      const artistNameMap = new Map(enrichedArtists.map((a) => [a.id, a.full_name]));
      const enrichedListings: Listing[] = ((itemsRes.data || []) as {
        id: string; title: string; price: number; category: string | null;
        created_at: string; image_url: string | null; artist_id: string;
      }[]).map((item) => ({
        ...item,
        artist_name: artistNameMap.get(item.artist_id) ?? null,
      }));

      // Feature requests + vote counts
      const rawFeatureReqs = (featureReqRes.data || []) as {
        id: string; title: string; content: string; created_at: string;
        author_id: string | null; author: { full_name: string | null }[] | null;
      }[];
      const featureIds = rawFeatureReqs.map((p) => p.id);
      const voteMap: Record<string, number> = {};
      if (featureIds.length > 0) {
        const { data: votes } = await supabase.from("forum_votes").select("post_id").in("post_id", featureIds);
        for (const v of (votes || []) as { post_id: string }[]) {
          voteMap[v.post_id] = (voteMap[v.post_id] || 0) + 1;
        }
      }
      const enrichedFeatureReqs: FeatureRequest[] = rawFeatureReqs.map((p) => ({
        id: p.id, title: p.title, content: p.content, created_at: p.created_at,
        author_name: p.author?.[0]?.full_name ?? null,
        vote_count: voteMap[p.id] || 0,
      })).sort((a, b) => b.vote_count - a.vote_count);

      const enrichedFeedbacks = (feedbackRes.data || []) as FeedbackSubmission[];

      // Returns — join customer name from profileMap
      const rawReturns = (returnsRes.data || []) as (ReturnRecord & { user_id: string | null })[];
      const returnUserIds = [...new Set(rawReturns.map((r) => r.user_id).filter(Boolean))] as string[];
      const returnProfilesData = returnUserIds.length > 0
        ? (await supabase.from("profiles").select("id, full_name").in("id", returnUserIds)).data || []
        : [];
      const returnProfileMap = new Map(returnProfilesData.map((p: { id: string; full_name: string | null }) => [p.id, p.full_name]));
      const enrichedReturns: ReturnRecord[] = rawReturns.map((r) => ({
        ...r,
        customer_name: r.user_id ? (returnProfileMap.get(r.user_id) ?? null) : null,
      }));

      const revenue = enrichedOrders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total_amount, 0);

      setStats({
        totalRevenueCents: revenue,
        orderCount: enrichedOrders.length,
        artistCount: enrichedArtists.length,
        listingCount: enrichedListings.length,
        reviewCount: enrichedReviews.length,
        feedbackCount: enrichedFeedbacks.length,
        featureRequestCount: enrichedFeatureReqs.length,
        returnCount: enrichedReturns.length,
      });
      setOrders(enrichedOrders);
      setArtists(enrichedArtists);
      setReviews(enrichedReviews);
      setFeedbacks(enrichedFeedbacks);
      setListings(enrichedListings);
      setFeatureRequests(enrichedFeatureReqs);
      setReturns(enrichedReturns);
    } catch (err) {
      toast({ title: "Failed to load dashboard", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const updateOrderStatus = async (orderId: string, status: string) => {
    setUpdatingOrderId(orderId);
    const { error } = await supabase.from("orders").update({ status }).eq("id", orderId);
    setUpdatingOrderId(null);
    if (error) {
      toast({ title: "Failed to update status", variant: "destructive" });
    } else {
      setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status } : o));
    }
  };

  const updateFeedbackStatus = async (feedbackId: string, status: string) => {
    const { error } = await supabase.from("feedback_submissions").update({ status }).eq("id", feedbackId);
    if (error) {
      toast({ title: "Failed to update status", variant: "destructive" });
    } else {
      setFeedbacks((prev) => prev.map((f) => f.id === feedbackId ? { ...f, status } : f));
    }
  };

  const deleteReview = async (reviewId: string) => {
    const { error } = await supabase.from("product_reviews").delete().eq("id", reviewId);
    if (error) {
      toast({ title: "Failed to delete review", variant: "destructive" });
    } else {
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      toast({ title: "Review removed" });
    }
  };

  if (!profile || isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-neutral-200 flex items-center justify-center">
          <LoadingSpinner />
        </div>
        <Footer />
      </>
    );
  }

  const filteredOrders = orderFilter === "all" ? orders : orders.filter((o) => o.status === orderFilter);

  const toggleArtistSort = (field: ArtistSortField) => {
    setArtistSort((prev) =>
      prev.field === field
        ? { field, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { field, dir: "desc" }
    );
  };

  const sortedArtists = [...artists].sort((a, b) => {
    const { field, dir } = artistSort;
    let cmp = 0;
    if (field === "name")     cmp = (a.full_name || "").localeCompare(b.full_name || "");
    if (field === "revenue")  cmp = a.revenue[revenueFilter] - b.revenue[revenueFilter];
    if (field === "listings") cmp = a.item_count - b.item_count;
    if (field === "rating")   cmp = (a.rating ?? -1) - (b.rating ?? -1);
    if (field === "lastSale") cmp = (a.lastSaleAt ?? "").localeCompare(b.lastSaleAt ?? "");
    if (field === "joined")   cmp = a.created_at.localeCompare(b.created_at);
    return dir === "asc" ? cmp : -cmp;
  });

  // Revenue breakdown by month
  const monthlyRevenue = Object.entries(
    orders
      .filter((o) => o.status !== "cancelled")
      .reduce((acc: Record<string, number>, o) => {
        const key = new Date(o.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" });
        acc[key] = (acc[key] || 0) + o.total_amount;
        return acc;
      }, {})
  ).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "overview",         label: "Overview",         icon: LayoutDashboard },
    { id: "revenue",          label: "Revenue",          icon: TrendingUp },
    { id: "orders",           label: "Orders",           icon: ShoppingBag },
    { id: "listings",         label: "Listings",         icon: Package },
    { id: "artists",          label: "Artists",          icon: Users },
    { id: "reviews",          label: "Reviews",          icon: Star },
    { id: "feature-requests", label: "Feature Requests", icon: Lightbulb },
    { id: "bug-reports",      label: "Bug Reports",      icon: Flag },
    { id: "returns",          label: "Returns",          icon: RotateCcw },
  ];

  const OVERVIEW_CARDS: { label: string; value: string; icon: React.ElementType; note: string; tab: Tab }[] = [
    { label: "Total Revenue",     value: fmt(stats.totalRevenueCents),          icon: TrendingUp, note: "non-cancelled orders",  tab: "revenue" },
    { label: "Total Orders",      value: stats.orderCount.toString(),            icon: ShoppingBag, note: "all time",            tab: "orders" },
    { label: "Active Listings",   value: stats.listingCount.toString(),          icon: Package,    note: "currently live",       tab: "listings" },
    { label: "Artists",           value: stats.artistCount.toString(),           icon: Users,      note: "registered",           tab: "artists" },
    { label: "Reviews",           value: stats.reviewCount.toString(),           icon: Star,       note: "all products",         tab: "reviews" },
    { label: "Feature Requests",  value: stats.featureRequestCount.toString(),   icon: Lightbulb,  note: "from artists",         tab: "feature-requests" },
    { label: "Bug Reports",       value: stats.feedbackCount.toString(),         icon: Flag,       note: "open + in review",     tab: "bug-reports" },
    { label: "Returns",           value: stats.returnCount.toString(),           icon: RotateCcw,  note: "all time",             tab: "returns" },
  ];

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-6xl">

          <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">Admin Dashboard</h1>
          <p className="text-gray-500 mb-8">Platform overview and management</p>

          {/* Tab nav */}
          <div className="flex flex-wrap gap-1 mb-8 bg-white rounded-xl p-1 border border-gray-100">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  tab === id ? "bg-[#4A90A4] text-white" : "text-gray-500 hover:text-gray-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>

          {/* ── Overview ── */}
          {tab === "overview" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {OVERVIEW_CARDS.map(({ label, value, icon: Icon, note, tab: target }) => (
                <button
                  key={label}
                  onClick={() => setTab(target)}
                  className="group bg-white rounded-xl border border-gray-100 p-6 text-left hover:shadow-md hover:-translate-y-0.5 hover:border-[#4A90A4]/30 transition-all"
                >
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-medium text-gray-500">{label}</p>
                    <div className="h-9 w-9 bg-[#EEF5F8] rounded-lg flex items-center justify-center group-hover:bg-[#4A90A4] transition-colors">
                      <Icon className="h-4 w-4 text-[#4A90A4] group-hover:text-white transition-colors" />
                    </div>
                  </div>
                  <p className="text-3xl font-bold text-gray-800">{value}</p>
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-xs text-gray-400">{note}</p>
                    <ArrowRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-[#4A90A4] transition-colors" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* ── Revenue ── */}
          {tab === "revenue" && (
            <div className="space-y-6">
              {/* Summary cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {[
                  { label: "Gross Revenue",    value: fmt(stats.totalRevenueCents),                                    note: "non-cancelled orders" },
                  { label: "Artyssn Fees (15%)", value: fmt(Math.round(stats.totalRevenueCents * 0.15)),               note: "platform fee" },
                  { label: "Artist Payouts (85%)", value: fmt(Math.round(stats.totalRevenueCents * 0.85)),             note: "paid to artists" },
                ].map(({ label, value, note }) => (
                  <div key={label} className="bg-white rounded-xl border border-gray-100 p-6">
                    <p className="text-sm font-medium text-gray-500 mb-2">{label}</p>
                    <p className="text-3xl font-bold text-gray-800">{value}</p>
                    <p className="text-xs text-gray-400 mt-1">{note}</p>
                  </div>
                ))}
              </div>

              {/* Monthly breakdown */}
              <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <p className="text-sm font-semibold text-gray-700">Monthly Breakdown</p>
                </div>
                {monthlyRevenue.length === 0 ? (
                  <p className="text-center text-gray-400 py-16 text-sm">No revenue data yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {["Month", "Orders", "Gross", "Artyssn Fee", "Artist Payout"].map((h) => (
                          <th key={h} className="text-left px-5 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {monthlyRevenue.map(([month, total]) => {
                        const monthOrders = orders.filter((o) => {
                          const key = new Date(o.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" });
                          return key === month && o.status !== "cancelled";
                        });
                        return (
                          <tr key={month} className="hover:bg-gray-50 transition-colors">
                            <td className="px-5 py-3 font-medium text-gray-800">{month}</td>
                            <td className="px-5 py-3 text-gray-600">{monthOrders.length}</td>
                            <td className="px-5 py-3 font-semibold text-gray-800">{fmt(total)}</td>
                            <td className="px-5 py-3 text-gray-600">{fmt(Math.round(total * 0.15))}</td>
                            <td className="px-5 py-3 text-gray-600">{fmt(Math.round(total * 0.85))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ── Orders ── */}
          {tab === "orders" && (
            <div>
              <div className="flex gap-2 mb-5 flex-wrap">
                {["all", ...ORDER_STATUSES].map((s) => (
                  <button
                    key={s}
                    onClick={() => setOrderFilter(s)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      orderFilter === s
                        ? "bg-[#4A90A4] text-white border-[#4A90A4]"
                        : "bg-white text-gray-600 border-gray-200 hover:border-[#4A90A4]"
                    }`}
                  >
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
              <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                {filteredOrders.length === 0 ? (
                  <p className="text-center text-gray-400 py-16 text-sm">No orders match this filter.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {["Date", "Customer", "Total", "Status", "Tracking", "Actions"].map((h) => (
                          <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(order.created_at)}</td>
                          <td className="px-4 py-3 text-gray-800 font-medium">
                            {order.customer_name || <span className="text-gray-400 font-mono text-xs">{order.user_id.slice(0, 8)}…</span>}
                          </td>
                          <td className="px-4 py-3 text-gray-800 font-semibold">{fmt(order.total_amount)}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE[order.status] || STATUS_BADGE.pending}`}>
                              {order.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-500 font-mono text-xs">{order.tracking_number || "—"}</td>
                          <td className="px-4 py-3">
                            <div className="relative inline-block">
                              <select
                                value={order.status}
                                disabled={updatingOrderId === order.id}
                                onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                                className="text-xs border border-gray-200 rounded-md px-2 py-1 pr-6 bg-white text-gray-600 appearance-none cursor-pointer hover:border-[#4A90A4] transition-colors disabled:opacity-50"
                              >
                                {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                              <ChevronDown className="h-3 w-3 text-gray-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ── Listings ── */}
          {tab === "listings" && (
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {listings.length === 0 ? (
                <p className="text-center text-gray-400 py-16 text-sm">No active listings.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {["Item", "Artist", "Category", "Price", "Listed", ""].map((h) => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {listings.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {item.image_url && (
                              <img src={item.image_url} alt={item.title} className="w-9 h-9 rounded object-cover flex-shrink-0" />
                            )}
                            <span className="font-medium text-gray-800 line-clamp-1">{item.title}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{item.artist_name || "—"}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{item.category || "—"}</td>
                        <td className="px-4 py-3 font-semibold text-gray-800">{fmt(item.price)}</td>
                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{fmtDate(item.created_at)}</td>
                        <td className="px-4 py-3">
                          <Link to={`/product/${item.id}`} className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline">
                            View <ExternalLink className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ── Artists ── */}
          {tab === "artists" && (
            <div>
              {/* Revenue period toggle */}
              <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                <p className="text-sm text-gray-500">{artists.length} artist{artists.length !== 1 ? "s" : ""}</p>
                <div className="flex gap-1 bg-white rounded-lg p-1 border border-gray-100">
                  {(["weekly", "monthly", "ytd", "allTime"] as RevenueFilter[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => setRevenueFilter(f)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        revenueFilter === f ? "bg-[#4A90A4] text-white" : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      {f === "weekly" ? "7 Days" : f === "monthly" ? "30 Days" : f === "ytd" ? "Year to Date" : "All Time"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                {artists.length === 0 ? (
                  <p className="text-center text-gray-400 py-16 text-sm">No artists yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {([
                          { label: "Artist",    field: "name"     as ArtistSortField },
                          { label: "Store",     field: null },
                          { label: "Listings",  field: "listings" as ArtistSortField },
                          { label: "Revenue",   field: "revenue"  as ArtistSortField },
                          { label: "Rating",    field: "rating"   as ArtistSortField },
                          { label: "Last Sale", field: "lastSale" as ArtistSortField },
                          { label: "Joined",    field: "joined"   as ArtistSortField },
                          { label: "",          field: null },
                        ] as { label: string; field: ArtistSortField | null }[]).map(({ label, field }) => (
                          <th
                            key={label || "actions"}
                            onClick={field ? () => toggleArtistSort(field) : undefined}
                            className={`text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider ${field ? "cursor-pointer hover:text-gray-700 select-none" : ""}`}
                          >
                            {field ? (
                              <span className="inline-flex items-center gap-1">
                                {label}
                                {artistSort.field === field
                                  ? artistSort.dir === "asc"
                                    ? <ArrowUp className="h-3 w-3 text-[#4A90A4]" />
                                    : <ArrowDown className="h-3 w-3 text-[#4A90A4]" />
                                  : <ChevronsUpDown className="h-3 w-3 text-gray-300" />
                                }
                              </span>
                            ) : label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {sortedArtists.map((artist) => (
                        <tr key={artist.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3 font-medium text-gray-800">{artist.full_name || "—"}</td>
                          <td className="px-4 py-3 text-gray-600">{artist.store_name || "—"}</td>
                          <td className="px-4 py-3 text-gray-600">{artist.item_count}</td>
                          <td className="px-4 py-3">
                            <span className={`font-semibold ${artist.revenue[revenueFilter] > 0 ? "text-emerald-600" : "text-gray-300"}`}>
                              {fmt(artist.revenue[revenueFilter])}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {artist.rating !== null
                              ? <span className="font-medium">{artist.rating.toFixed(1)} <span className="text-yellow-500">★</span></span>
                              : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                            {artist.lastSaleAt ? fmtDate(artist.lastSaleAt) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-4 py-3 text-gray-500">{fmtDate(artist.created_at)}</td>
                          <td className="px-4 py-3">
                            <Link to={`/artists/${artist.id}`} className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline">
                              View shop <ExternalLink className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ── Reviews ── */}
          {tab === "reviews" && (
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {reviews.length === 0 ? (
                <p className="text-center text-gray-400 py-16 text-sm">No reviews yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {["Reviewer", "Item", "Rating", "Comment", "Date", ""].map((h) => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {reviews.map((review) => (
                      <tr key={review.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 font-medium text-gray-800">{review.reviewer_name || "Anonymous"}</td>
                        <td className="px-4 py-3 text-gray-600">
                          <Link to={`/product/${review.item_id}`} className="hover:text-[#4A90A4] hover:underline">
                            {review.item_title || "—"}
                          </Link>
                        </td>
                        <td className="px-4 py-3"><span className="font-semibold text-yellow-500">{review.rating}★</span></td>
                        <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
                          {review.comment || <span className="text-gray-300 italic">No comment</span>}
                        </td>
                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{fmtDate(review.created_at)}</td>
                        <td className="px-4 py-3">
                          <Button variant="ghost" size="sm" onClick={() => deleteReview(review.id)}
                            className="h-7 w-7 p-0 text-gray-300 hover:text-red-500 hover:bg-red-50">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ── Feature Requests ── */}
          {tab === "feature-requests" && (
            <div className="space-y-3">
              {featureRequests.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-100 p-16 text-center text-gray-400 text-sm">No feature requests yet.</div>
              ) : (
                featureRequests.map((fr) => (
                  <div key={fr.id} className="bg-white rounded-xl border border-gray-100 p-5 flex items-start gap-4">
                    <div className="flex flex-col items-center gap-1 min-w-[52px] bg-[#EEF5F8] rounded-lg px-3 py-2">
                      <ThumbsUp className="h-4 w-4 text-[#4A90A4]" />
                      <span className="text-lg font-bold text-[#4A90A4] leading-none">{fr.vote_count}</span>
                      <span className="text-[10px] text-gray-400">votes</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-gray-800">{fr.title}</p>
                        <span className="text-xs text-gray-400 whitespace-nowrap flex-shrink-0">{fmtDate(fr.created_at)}</span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{fr.content}</p>
                      <p className="text-xs text-gray-400 mt-2">by {fr.author_name || "Anonymous"}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ── Bug Reports ── */}
          {tab === "bug-reports" && (
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {feedbacks.length === 0 ? (
                <p className="text-center text-gray-400 py-16 text-sm">No bug reports yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {["Submitter", "Title", "Description", "Status", "Date", ""].map((h) => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {feedbacks.map((fb) => (
                      <tr key={fb.id} className="hover:bg-gray-50 transition-colors align-top">
                        <td className="px-4 py-3 font-medium text-gray-800 whitespace-nowrap">{fb.submitter_name || "—"}</td>
                        <td className="px-4 py-3 text-gray-800 max-w-[180px]"><span className="line-clamp-2">{fb.title}</span></td>
                        <td className="px-4 py-3 text-gray-500 max-w-xs"><span className="line-clamp-2">{fb.description}</span></td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${FEEDBACK_BADGE[fb.status] || FEEDBACK_BADGE.open}`}>
                            {fb.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{fmtDate(fb.created_at)}</td>
                        <td className="px-4 py-3">
                          <div className="relative inline-block">
                            <select
                              value={fb.status}
                              onChange={(e) => updateFeedbackStatus(fb.id, e.target.value)}
                              className="text-xs border border-gray-200 rounded-md px-2 py-1 pr-6 bg-white text-gray-600 appearance-none cursor-pointer hover:border-[#4A90A4] transition-colors"
                            >
                              {["open", "in_review", "resolved"].map((s) => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <ChevronDown className="h-3 w-3 text-gray-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ── Returns ── */}
          {tab === "returns" && (
            <div className="space-y-4">
              {/* Summary strip */}
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: "Total Returns",   value: returns.length,                                       color: "text-gray-800" },
                  { label: "Disputed",        value: returns.filter((r) => r.dispute_flagged).length,      color: "text-red-600" },
                  { label: "Carrier Claims",  value: returns.filter((r) => r.carrier_claim_needed).length, color: "text-amber-600" },
                ].map(({ label, value, color }) => (
                  <div key={label} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
                    <p className="text-xs text-gray-400 mb-1">{label}</p>
                    <p className={`text-2xl font-bold ${color}`}>{value}</p>
                  </div>
                ))}
              </div>

              {returns.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-100 py-16 text-center text-gray-400 text-sm">
                  No returns yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {returns.map((r) => (
                    <div key={r.id} className={`bg-white rounded-xl border overflow-hidden ${r.dispute_flagged ? "border-red-200" : r.carrier_claim_needed ? "border-amber-200" : "border-gray-100"}`}>
                      <div className="px-5 py-4 flex items-start gap-4">
                        {/* Status + flags */}
                        <div className="flex flex-col gap-1.5 min-w-[120px]">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE[r.status] ?? STATUS_BADGE.pending}`}>
                            {r.status.replace(/_/g, " ")}
                          </span>
                          {r.dispute_flagged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                              <AlertCircle className="h-3 w-3" /> Disputed
                            </span>
                          )}
                          {r.carrier_claim_needed && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertCircle className="h-3 w-3" /> Carrier claim
                            </span>
                          )}
                          {r.is_full_refund && (
                            <span className="text-xs text-emerald-600 font-medium">Full refund</span>
                          )}
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-4 mb-1">
                            <p className="text-sm font-medium text-gray-800">{r.customer_name || "Unknown customer"}</p>
                            <span className="text-xs text-gray-400 whitespace-nowrap">{fmtDate(r.created_at)}</span>
                          </div>
                          <p className="text-sm text-gray-600 mb-1">{r.reason}</p>
                          <div className="flex gap-4 text-xs text-gray-500">
                            <span>Label: {fmt(r.label_cost_cents)}</span>
                            <span>Refund: {r.refund_amount_cents !== null ? fmt(r.refund_amount_cents) : "—"}</span>
                          </div>
                          {r.artist_condition && (
                            <p className="text-xs text-gray-400 mt-1">
                              Artist report: <span className="text-gray-600">{r.artist_condition.replace(/_/g, " ")}</span>
                            </p>
                          )}
                        </div>

                        {/* Photos */}
                        <div className="flex gap-2 flex-shrink-0">
                          {r.customer_photo_url && (
                            <a href={r.customer_photo_url} target="_blank" rel="noopener noreferrer">
                              <img src={r.customer_photo_url} alt="Customer photo" className="w-14 h-14 rounded-lg object-cover border border-gray-200 hover:opacity-80 transition-opacity" />
                            </a>
                          )}
                          {r.artist_condition_photo_url && (
                            <a href={r.artist_condition_photo_url} target="_blank" rel="noopener noreferrer">
                              <img src={r.artist_condition_photo_url} alt="Artist photo" className="w-14 h-14 rounded-lg object-cover border border-gray-200 hover:opacity-80 transition-opacity" />
                            </a>
                          )}
                        </div>

                        {/* Order link */}
                        <div className="flex-shrink-0 self-center">
                          <button
                            onClick={() => { setTab("orders"); setOrderFilter("return_requested"); }}
                            className="text-xs text-[#4A90A4] hover:underline"
                          >
                            View order →
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>
      <Footer />
    </>
  );
};

export default AdminDashboard;
