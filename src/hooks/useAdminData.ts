import { useState, useCallback, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { formatMonthYear } from "@/lib/dateUtils";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

export type Tab = "overview" | "revenue" | "financials" | "orders" | "listings" | "artists" | "reviews" | "feature-requests" | "bug-reports" | "returns" | "invite-codes" | "hero-images";

export type Order = {
  id: string;
  created_at: string;
  status: string;
  total_amount: number;
  user_id: string;
  tracking_number: string | null;
  customer_name: string | null;
};

export type RevenueBreakdown = { weekly: number; monthly: number; ytd: number; allTime: number };
export type RevenueFilter = "weekly" | "monthly" | "ytd" | "allTime";
export type ArtistSortField = "name" | "revenue" | "listings" | "rating" | "lastSale" | "joined" | "flagged";

export type PerformanceFlag = {
  id: string;
  flag_type: "low_rating" | "slow_response" | "high_dispute_rate";
  metric_value: number;
  threshold_value: number;
  status: "open" | "reviewed" | "dismissed";
  created_at: string;
  admin_notes: string | null;
};

export type Artist = {
  id: string;
  full_name: string | null;
  created_at: string;
  store_name: string | null;
  item_count: number;
  revenue: RevenueBreakdown;
  rating: number | null;
  lastSaleAt: string | null;
  flags: PerformanceFlag[];
};

export type Review = {
  id: string;
  created_at: string;
  rating: number;
  comment: string | null;
  reviewer_name: string | null;
  item_title: string | null;
  item_id: string;
};

export type FeedbackSubmission = {
  id: string;
  created_at: string;
  submitter_name: string | null;
  title: string;
  description: string;
  status: string;
  user_id: string | null;
};

export type Listing = {
  id: string;
  title: string;
  price: number;
  category: string | null;
  created_at: string;
  artist_id: string;
  artist_name: string | null;
  image_url: string | null;
};

export type FeatureRequest = {
  id: string;
  title: string;
  content: string;
  created_at: string;
  author_name: string | null;
  vote_count: number;
};

export type ReturnRecord = {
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
  claimed_refund_amount_cents: number | null;
  customer_name: string | null;
  stripe_refund_id: string | null;
  refunded_at: string | null;
};

export type Stats = {
  totalRevenueCents: number;
  orderCount: number;
  artistCount: number;
  listingCount: number;
  reviewCount: number;
  feedbackCount: number;
  featureRequestCount: number;
  returnCount: number;
};

export const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export type MonthlyTxRecord = {
  month: string;
  gross: number;
  platformFee: number;
  artistPayout: number;
  orderCount: number;
};

export type PayoutRecord = {
  orderId: string;
  totalAmount: number;
  platformFee: number;
  artistPayout: number;
  payoutEligibleAt: string | null;
  deliveredAt: string | null;
  updatedAt: string;
  selfAttestedAt: string | null;
  selfAttestedTracking: string | null;
};

export type OwnerEntry = {
  id: string;
  date: string;
  amountCents: number;
  description: string;
  notes: string | null;
  createdAt: string;
};

export type ExpenseEntry = {
  id: string;
  date: string;
  amountCents: number;
  category: string;
  vendor: string;
  description: string;
  notes: string | null;
  createdAt: string;
};

export type FinancialsData = {
  pendingArtistPayouts: number;
  eligibleNow: number;
  artyssnEarned: number;         // alias for artyssnEarnedGross (backward compat)
  artyssnEarnedGross: number;    // sum of platform_fee (15% of item price)
  artyssnEarnedNet: number;      // gross minus actual Stripe fees — true net margin
  stripeFeesTotal: number;
  stripeFeesUnknownCount: number;
  floatInTransit: number;
  floatOrderCount: number;
  grossRevenue: number;
  platformRevenue: number;
  artistPayoutsTotal: number;
  orderCount: number;
  monthlyBreakdown: MonthlyTxRecord[];
  recentPayouts: PayoutRecord[];
  contributions: OwnerEntry[];
  distributions: OwnerEntry[];
  expenses: ExpenseEntry[];
  capitalAccountBalance: number;
  totalExpenses: number;
  netPlatformMargin: number;
};

export const STATUS_BADGE: Record<string, string> = {
  pending:          "bg-amber-50 text-amber-700 border-amber-200",
  paid:             "bg-amber-50 text-amber-700 border-amber-200",
  processing:       "bg-amber-50 text-amber-700 border-amber-200",
  shipped:          "bg-blue-50 text-blue-700 border-blue-200",
  delivered:        "bg-emerald-50 text-emerald-700 border-emerald-200",
  completed:        "bg-green-50 text-green-700 border-green-200",
  cancelled:        "bg-red-50 text-red-700 border-red-200",
  return_requested: "bg-[#EEF5F8] text-[#1A4A5C] border-[#C2E0EA]",
  return_received:  "bg-[#D8ECF2] text-[#1A4A5C] border-[#A8D4E8]",
  label_issued:     "bg-blue-50 text-blue-700 border-blue-200",
  pending_review:   "bg-orange-50 text-orange-700 border-orange-200",
  approved:         "bg-emerald-50 text-emerald-700 border-emerald-200",
  denied:           "bg-red-50 text-red-700 border-red-200",
};

export const FEEDBACK_BADGE: Record<string, string> = {
  open:      "bg-amber-50 text-amber-700 border-amber-200",
  in_review: "bg-blue-50 text-blue-700 border-blue-200",
  resolved:  "bg-green-50 text-green-700 border-green-200",
};

export const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "completed", "cancelled", "return_requested", "return_received"];

export const useAdminData = () => {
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
  const [financialsData, setFinancialsData] = useState<FinancialsData | null>(null);
  const [financialsLoading, setFinancialsLoading] = useState(false);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [ordersRes, artistsRes, reviewsRes, itemsRes, feedbackRes, featureReqRes, orderItemsRes, returnsRes, flagsRes] = await Promise.all([
        supabase.from("orders").select("id, created_at, status, total_amount, user_id, tracking_number").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name, created_at, artist_accounts(store_name)").eq("role", "artist").order("created_at", { ascending: false }),
        supabase.from("product_reviews").select("id, created_at, rating, comment, reviewer_name, item_id, items(title)").order("created_at", { ascending: false }),
        supabase.from("items").select("id, title, price, category, created_at, image_url, artist_id").eq("status", "active").order("created_at", { ascending: false }),
        supabase.from("feedback_submissions").select("id, created_at, submitter_name, title, description, status, user_id").order("created_at", { ascending: false }),
        supabase.from("forum_posts").select("id, title, content, created_at, author_id, author:profiles(full_name)").eq("is_feature_request", true).order("created_at", { ascending: false }),
        supabase.from("order_items").select("item_price, quantity, items(artist_id), orders(created_at, status)"),
        supabase.from("return_requests").select("id, order_id, created_at, reason, status, is_full_refund, carrier_claim_needed, dispute_flagged, customer_photo_url, artist_condition, artist_condition_photo_url, label_cost_cents, refund_amount_cents, claimed_refund_amount_cents, stripe_refund_id, refunded_at, user_id").order("created_at", { ascending: false }),
        supabase.from("artist_performance_flags").select("id, artist_id, flag_type, metric_value, threshold_value, status, created_at, admin_notes").eq("status", "open").order("created_at", { ascending: false }),
      ]);

      const rawOrders = (ordersRes.data || []) as Omit<Order, "customer_name">[];
      const uniqueUserIds = [...new Set(rawOrders.map((o) => o.user_id))];
      const profilesData = uniqueUserIds.length > 0
        ? (await supabase.from("profiles").select("id, full_name").in("id", uniqueUserIds)).data || []
        : [];
      const profileMap = new Map(profilesData.map((p: { id: string; full_name: string | null }) => [p.id, p.full_name]));
      const enrichedOrders: Order[] = rawOrders.map((o) => ({ ...o, customer_name: profileMap.get(o.user_id) ?? null }));

      const countMap: Record<string, number> = {};
      for (const item of (itemsRes.data || []) as { artist_id: string }[]) {
        countMap[item.artist_id] = (countMap[item.artist_id] || 0) + 1;
      }

      const now = new Date();
      const weekAgo  = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      const yearStart = new Date(now.getFullYear(), 0, 1);
      const revenueMap: Record<string, RevenueBreakdown> = {};
      const lastSaleMap: Record<string, string> = {};

      for (const oi of (orderItemsRes.data || []) as {
        item_price: number; quantity: number;
        items: { artist_id: string }[] | null;
        orders: { created_at: string; status: string }[] | null;
      }[]) {
        const item0 = oi.items?.[0];
        const order0 = oi.orders?.[0];
        if (!item0?.artist_id || !order0 || order0.status === "cancelled") continue;
        const aid = item0.artist_id;
        const d = new Date(order0.created_at);
        const amt = oi.item_price * oi.quantity;
        if (!revenueMap[aid]) revenueMap[aid] = { weekly: 0, monthly: 0, ytd: 0, allTime: 0 };
        revenueMap[aid].allTime += amt;
        if (d >= yearStart) revenueMap[aid].ytd     += amt;
        if (d >= monthAgo)  revenueMap[aid].monthly += amt;
        if (d >= weekAgo)   revenueMap[aid].weekly  += amt;
        if (!lastSaleMap[aid] || order0.created_at > lastSaleMap[aid]) lastSaleMap[aid] = order0.created_at;
      }

      const itemArtistMap = new Map<string, string>(
        (itemsRes.data || []).map((item: { id: string; artist_id: string }) => [item.id, item.artist_id])
      );
      const ratingAccum: Record<string, { sum: number; count: number }> = {};
      for (const review of (reviewsRes.data || []) as { item_id: string; rating: number }[]) {
        const aid = itemArtistMap.get(review.item_id);
        if (!aid) continue;
        if (!ratingAccum[aid]) ratingAccum[aid] = { sum: 0, count: 0 };
        ratingAccum[aid].sum += review.rating;
        ratingAccum[aid].count += 1;
      }

      const flagsByArtist: Record<string, PerformanceFlag[]> = {};
      for (const flag of (flagsRes.data || []) as unknown as (PerformanceFlag & { artist_id: string })[]) {
        const aid = (flag as unknown as { artist_id: string }).artist_id;
        if (!flagsByArtist[aid]) flagsByArtist[aid] = [];
        flagsByArtist[aid].push(flag as unknown as PerformanceFlag);
      }

      const enrichedArtists: Artist[] = ((artistsRes.data || []) as {
        id: string; full_name: string | null; created_at: string;
        artist_accounts: { store_name: string | null }[] | null;
      }[]).map((a) => ({
        id: a.id, full_name: a.full_name, created_at: a.created_at,
        store_name: a.artist_accounts?.[0]?.store_name ?? null,
        item_count: countMap[a.id] || 0,
        revenue: revenueMap[a.id] ?? { weekly: 0, monthly: 0, ytd: 0, allTime: 0 },
        rating: ratingAccum[a.id] ? ratingAccum[a.id].sum / ratingAccum[a.id].count : null,
        lastSaleAt: lastSaleMap[a.id] ?? null,
        flags: flagsByArtist[a.id] ?? [],
      }));

      const enrichedReviews: Review[] = ((reviewsRes.data || []) as {
        id: string; created_at: string; rating: number; comment: string | null;
        reviewer_name: string | null; item_id: string; items: { title: string }[] | null;
      }[]).map((r) => ({
        id: r.id, created_at: r.created_at, rating: r.rating, comment: r.comment,
        reviewer_name: r.reviewer_name, item_id: r.item_id, item_title: r.items?.[0]?.title ?? null,
      }));

      const artistNameMap = new Map(enrichedArtists.map((a) => [a.id, a.full_name]));
      const enrichedListings: Listing[] = ((itemsRes.data || []) as {
        id: string; title: string; price: number; category: string | null;
        created_at: string; image_url: string | null; artist_id: string;
      }[]).map((item) => ({ ...item, artist_name: artistNameMap.get(item.artist_id) ?? null }));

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
        orderCount: enrichedOrders.length, artistCount: enrichedArtists.length,
        listingCount: enrichedListings.length, reviewCount: enrichedReviews.length,
        feedbackCount: enrichedFeedbacks.length, featureRequestCount: enrichedFeatureReqs.length,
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
      toast({ title: "Failed to load dashboard", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const fetchFinancials = useCallback(async () => {
    setFinancialsLoading(true);
    try {
      // Fetch transactions; try with stripe_fee_cents first (available once migration is applied),
      // fall back to without so the tab doesn't break during the migration window.
      const TX_SELECT_FULL = `artist_payout, platform_fee, amount_total, stripe_fee_cents, created_at, orders ( id, status, payout_status, payout_eligible_at, total_amount, delivered_at, updated_at, self_attested_at, self_attested_tracking )`;
      const TX_SELECT_FALLBACK = `artist_payout, platform_fee, amount_total, created_at, orders ( id, status, payout_status, payout_eligible_at, total_amount, delivered_at, updated_at, self_attested_at, self_attested_tracking )`;
      let txAttempt = await supabase.from("transactions").select(TX_SELECT_FULL);
      if (txAttempt.error?.message?.includes("stripe_fee_cents")) {
        txAttempt = await supabase.from("transactions").select(TX_SELECT_FALLBACK);
      }

      const [floatRes, contribRes, distribRes, expensesRes] = await Promise.all([
        supabase.from("orders")
          .select("id, total_amount, status, payout_status")
          .in("status", ["pending", "paid", "processing"])
          .eq("payout_status", "holding"),
        supabase.from("owner_contributions").select("*").order("date", { ascending: false }),
        supabase.from("owner_distributions").select("*").order("date", { ascending: false }),
        supabase.from("platform_expenses").select("*").order("date", { ascending: false }),
      ]);
      const txRes = txAttempt;

      if (txRes.error) throw txRes.error;
      if (floatRes.error) throw floatRes.error;

      const now = new Date();
      const ACTIVE = new Set(["paid", "processing", "shipped", "delivered", "completed"]);

      let pendingArtistPayouts = 0;
      let eligibleNow = 0;
      let artyssnEarnedGross = 0;
      let artyssnEarnedNet = 0;
      let stripeFeesTotal = 0;
      let stripeFeesUnknownCount = 0;
      let grossRevenue = 0;
      let platformRevenue = 0;
      let artistPayoutsTotal = 0;
      let orderCount = 0;
      const monthlyMap: Record<string, { gross: number; platformFee: number; artistPayout: number; orderCount: number }> = {};
      const recentPayouts: PayoutRecord[] = [];

      for (const tx of (txRes.data || []) as unknown as {
        artist_payout: number; platform_fee: number; amount_total: number; stripe_fee_cents: number | null; created_at: string;
        orders: { id: string; status: string; payout_status: string; payout_eligible_at: string | null;
                  total_amount: number; delivered_at: string | null; updated_at: string;
                  self_attested_at: string | null; self_attested_tracking: string | null } | null;
      }[]) {
        const order = tx.orders;
        if (!order) continue;

        const eligible = order.payout_eligible_at ? new Date(order.payout_eligible_at) : null;

        if (order.payout_status === "holding" && ACTIVE.has(order.status))
          pendingArtistPayouts += tx.artist_payout || 0;
        if (order.payout_status === "holding" && eligible && eligible <= now)
          eligibleNow += tx.artist_payout || 0;
        if (order.status !== "cancelled" && order.status !== "pending") {
          const fee = tx.platform_fee || 0;
          artyssnEarnedGross += fee;
          if (tx.stripe_fee_cents != null) {
            stripeFeesTotal += tx.stripe_fee_cents;
            artyssnEarnedNet += fee - tx.stripe_fee_cents;
          } else {
            stripeFeesUnknownCount++;
            artyssnEarnedNet += fee; // fall back to gross when fee not yet captured
          }
        }
        if (order.status !== "cancelled") {
          grossRevenue    += tx.amount_total  || 0;
          platformRevenue += tx.platform_fee  || 0;
          artistPayoutsTotal += tx.artist_payout || 0;
          orderCount++;
          const key = formatMonthYear(tx.created_at);
          if (!monthlyMap[key]) monthlyMap[key] = { gross: 0, platformFee: 0, artistPayout: 0, orderCount: 0 };
          monthlyMap[key].gross        += tx.amount_total  || 0;
          monthlyMap[key].platformFee  += tx.platform_fee  || 0;
          monthlyMap[key].artistPayout += tx.artist_payout || 0;
          monthlyMap[key].orderCount++;
        }
        if (order.payout_status === "paid") {
          recentPayouts.push({
            orderId: order.id,
            totalAmount: order.total_amount,
            platformFee: tx.platform_fee,
            artistPayout: tx.artist_payout,
            payoutEligibleAt: order.payout_eligible_at,
            deliveredAt: order.delivered_at,
            updatedAt: order.updated_at,
            selfAttestedAt: order.self_attested_at,
            selfAttestedTracking: order.self_attested_tracking,
          });
        }
      }

      recentPayouts.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      const monthlyBreakdown: MonthlyTxRecord[] = Object.entries(monthlyMap)
        .sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime())
        .map(([month, d]) => ({ month, ...d }));

      const rawContribs = (contribRes.data || []) as { id: string; date: string; amount_cents: number; description: string; notes: string | null; created_at: string }[];
      const rawDistribs = (distribRes.data || []) as { id: string; date: string; amount_cents: number; description: string; notes: string | null; created_at: string }[];
      const rawExpenses = (expensesRes.data || []) as { id: string; date: string; amount_cents: number; category: string; vendor: string; description: string; notes: string | null; created_at: string }[];

      const totalContributions = rawContribs.reduce((s, r) => s + r.amount_cents, 0);
      const totalDistributions = rawDistribs.reduce((s, r) => s + r.amount_cents, 0);
      const totalExpenses      = rawExpenses.reduce((s, r) => s + r.amount_cents, 0);

      const floatOrders = floatRes.data || [];
      setFinancialsData({
        pendingArtistPayouts,
        eligibleNow,
        artyssnEarned: artyssnEarnedGross,
        artyssnEarnedGross,
        artyssnEarnedNet,
        stripeFeesTotal,
        stripeFeesUnknownCount,
        floatInTransit: floatOrders.reduce((s, o) => s + (o.total_amount || 0), 0),
        floatOrderCount: floatOrders.length,
        grossRevenue,
        platformRevenue,
        artistPayoutsTotal,
        orderCount,
        monthlyBreakdown,
        recentPayouts: recentPayouts.slice(0, 50),
        contributions: rawContribs.map((r) => ({ id: r.id, date: r.date, amountCents: r.amount_cents, description: r.description, notes: r.notes, createdAt: r.created_at })),
        distributions: rawDistribs.map((r) => ({ id: r.id, date: r.date, amountCents: r.amount_cents, description: r.description, notes: r.notes, createdAt: r.created_at })),
        expenses: rawExpenses.map((r) => ({ id: r.id, date: r.date, amountCents: r.amount_cents, category: r.category, vendor: r.vendor, description: r.description, notes: r.notes, createdAt: r.created_at })),
        capitalAccountBalance: totalContributions - totalDistributions,
        totalExpenses,
        netPlatformMargin: artyssnEarnedNet - totalExpenses,
      });
    } catch (err) {
      toast({ title: "Failed to load financials", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setFinancialsLoading(false);
    }
  }, []);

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

  const approveDamageClaim = async (returnId: string, claimedAmountCents: number) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("process-refund", {
        body: { returnId, refundAmountCents: claimedAmountCents },
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (error || data?.error) {
        throw new Error(data?.error || error?.message || "Refund failed");
      }

      setReturns((prev) => prev.map((r) =>
        r.id === returnId
          ? { ...r, status: "refunded", refund_amount_cents: claimedAmountCents, stripe_refund_id: data.refundId ?? null, refunded_at: new Date().toISOString() }
          : r
      ));
      toast({ title: "Refund processed", description: `$${(claimedAmountCents / 100).toFixed(2)} refunded to customer` });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not process the Stripe refund. Check the order and try again.";
      toast({ title: "Refund failed", description: message, variant: "destructive" });
    }
  };

  const denyDamageClaim = async (returnId: string) => {
    const { error } = await supabase
      .from("return_requests")
      .update({ status: "denied" })
      .eq("id", returnId);
    if (error) {
      toast({ title: "Failed to deny claim", variant: "destructive" });
    } else {
      setReturns((prev) => prev.map((r) =>
        r.id === returnId ? { ...r, status: "denied" } : r
      ));
      toast({ title: "Damage claim denied" });
    }
  };

  const resolveFlag = async (flagId: string, status: "reviewed" | "dismissed", notes?: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("artist_performance_flags")
      .update({
        status,
        reviewed_at: new Date().toISOString(),
        reviewed_by: user?.id ?? null,
        admin_notes: notes ?? null,
      })
      .eq("id", flagId);
    if (error) {
      toast({ title: "Failed to resolve flag", description: error.message, variant: "destructive" });
    } else {
      setArtists((prev) =>
        prev.map((a) => ({
          ...a,
          flags: a.flags.filter((f) => f.id !== flagId),
        }))
      );
      toast({ title: status === "reviewed" ? "Flag marked as reviewed" : "Flag dismissed" });
    }
  };

  const toggleArtistSort = (field: ArtistSortField) => {
    setArtistSort((prev) =>
      prev.field === field ? { field, dir: prev.dir === "asc" ? "desc" : "asc" } : { field, dir: "desc" }
    );
  };

  const filteredOrders = orderFilter === "all" ? orders : orders.filter((o) => o.status === orderFilter);

  const sortedArtists = [...artists].sort((a, b) => {
    const { field, dir } = artistSort;
    let cmp = 0;
    if (field === "name")     cmp = (a.full_name || "").localeCompare(b.full_name || "");
    if (field === "revenue")  cmp = a.revenue[revenueFilter] - b.revenue[revenueFilter];
    if (field === "listings") cmp = a.item_count - b.item_count;
    if (field === "rating")   cmp = (a.rating ?? -1) - (b.rating ?? -1);
    if (field === "lastSale") cmp = (a.lastSaleAt ?? "").localeCompare(b.lastSaleAt ?? "");
    if (field === "joined")   cmp = a.created_at.localeCompare(b.created_at);
    if (field === "flagged")  cmp = a.flags.length - b.flags.length;
    return dir === "asc" ? cmp : -cmp;
  });

  const monthlyRevenue = Object.entries(
    orders
      .filter((o) => o.status !== "cancelled")
      .reduce((acc: Record<string, number>, o) => {
        const key = formatMonthYear(o.created_at);
        acc[key] = (acc[key] || 0) + o.total_amount;
        return acc;
      }, {})
  ).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());

  return {
    isLoading, stats, orders, artists, reviews, feedbacks, listings, featureRequests, returns,
    filteredOrders, sortedArtists, monthlyRevenue,
    orderFilter, setOrderFilter,
    revenueFilter, setRevenueFilter,
    artistSort, toggleArtistSort,
    updatingOrderId,
    updateOrderStatus, updateFeedbackStatus, deleteReview, approveDamageClaim, denyDamageClaim, fetchAll, resolveFlag,
    financialsData, financialsLoading, fetchFinancials,
  };
};
