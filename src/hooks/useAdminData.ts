import { useState, useCallback, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { formatMonthYear } from "@/lib/dateUtils";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { resolveArtistFeePercent } from "@/lib/currency";

export type Tab = "overview" | "revenue" | "financials" | "orders" | "listings" | "artists" | "reviews" | "feature-requests" | "bug-reports" | "returns" | "applications" | "invite-codes" | "hero-images" | "messages" | "forum" | "traffic" | "security" | "inbox" | "storage";

// PostgREST embeds a to-one relationship (like forum_posts.author_id -> profiles.id)
// as a plain object, not a single-item array — despite other to-many-shaped embeds
// elsewhere in this file coming back as arrays. Normalizes either shape so `?.[0]`
// mistakes (which silently resolve to undefined on a plain object) can't happen again.
const firstOrSelf = <T,>(value: T[] | T | null | undefined): T | null => {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
};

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
export type ArtistSortField = "name" | "revenue" | "listings" | "rating" | "lastSale" | "joined" | "flagged" | "lastLogin";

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
  email: string | null;
  created_at: string;
  store_name: string | null;
  item_count: number;
  revenue: RevenueBreakdown;
  rating: number | null;
  lastSaleAt: string | null;
  flags: PerformanceFlag[];
  forumBanned: boolean;
  forumBanReason: string | null;
  onBreak: boolean;
  breakReturnsAt: string | null;
  customFeePercent: number | null;
  customFeeExpiresAt: string | null;
  adminSuspended: boolean;
  adminSuspendedReason: string | null;
  adminSuspendedAt: string | null;
  accountDeactivatedAt: string | null;
  heroOptOut: boolean;
  termsVersion: number | null;
  termsReagreementNotifiedAt: string | null;
  lastLoginAt: string | null;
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

export type ConversationRecord = {
  id: string;
  artistId: string;
  artistName: string | null;
  storeName: string | null;
  createdAt: string;
  lastMessageAt: string;
  messageCount: number;
  firstResponseMinutes: number | null; // null = no artist reply yet
  hasArtistReply: boolean;
};

export type ArtistResponseSummary = {
  artistId: string;
  artistName: string | null;
  storeName: string | null;
  conversationCount: number;
  responseRate: number;         // % of their conversations with a reply
  avgResponseMinutes: number | null;
  unansweredCount: number;
};

export type MessagingStats = {
  totalConversations: number;
  totalMessages: number;
  conversationsLast30Days: number;
  avgFirstResponseMinutes: number | null;  // platform-wide average
  responseRate: number;                    // % of conversations with any artist reply
  unansweredOver24h: number;               // conversations with no artist reply > 24h old
  unansweredOver72h: number;               // conversations with no artist reply > 72h old
  byArtist: ArtistResponseSummary[];
  conversations: ConversationRecord[];
};

export type ForumPostRecord = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  authorId: string | null;
  authorName: string | null;
  isQuestion: boolean;
  replyCount: number;
  voteCount: number;
  authorBanned: boolean;
  authorBanReason: string | null;
  parentId: string | null;
  isRemoved: boolean;
  removedReason: string | null;
};

export type FlagRecord = {
  id: string;
  postId: string;
  reason: string;
  reporterName: string | null;
  createdAt: string;
  status: string;
};

export type ModerationLogEntry = {
  id: string;
  action: string;
  targetUserId: string | null;
  targetUserName: string | null;
  targetPostPreview: string | null;
  note: string | null;
  createdAt: string;
  adminId: string | null;
};

export type ArtistApplication = {
  id: string;
  fullName: string;
  email: string;
  location: string | null;
  craftType: string;
  craftSummary: string;
  processDescription: string;
  websiteUrl: string | null;
  instagramUrl: string | null;
  otherUrl: string | null;
  photoUrls: string[];
  status: "pending" | "info_requested" | "approved" | "declined";
  adminNotes: string | null;
  createdAt: string;
  infoRequestQuestion: string | null;
  infoRequestedAt: string | null;
  applicantReply: string | null;
  applicantRepliedAt: string | null;
  infoRequestHistory: InfoRequestRound[];
};

export type InfoRequestRound = {
  question: string;
  askedAt: string | null;
  reply: string | null;
  repliedAt: string | null;
};

export type Stats = {
  totalRevenueCents: number;
  platformRevenueCents: number;
  orderCount: number;
  artistCount: number;
  listingCount: number;
  reviewCount: number;
  feedbackCount: number;
  featureRequestCount: number;
  returnCount: number;
  pendingApplicationCount: number;
  pendingOrderCount: number;
  pendingReturnCount: number;
  unansweredMessagesOver24h: number;
  forumPostCount: number;
  forumFlagCount: number;
  unreadInboxCount: number;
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
    totalRevenueCents: 0, platformRevenueCents: 0, orderCount: 0, artistCount: 0,
    listingCount: 0, reviewCount: 0, feedbackCount: 0, featureRequestCount: 0, returnCount: 0,
    pendingApplicationCount: 0, pendingOrderCount: 0, pendingReturnCount: 0, unansweredMessagesOver24h: 0,
    forumPostCount: 0, forumFlagCount: 0, unreadInboxCount: 0,
  });
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderArtistsMap, setOrderArtistsMap] = useState<Record<string, { artistId: string; fullName: string | null; storeName: string | null }[]>>({});
  const [artists, setArtists] = useState<Artist[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackSubmission[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [featureRequests, setFeatureRequests] = useState<FeatureRequest[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [forumPosts, setForumPosts] = useState<ForumPostRecord[]>([]);
  const [forumFlags, setForumFlags] = useState<FlagRecord[]>([]);
  const [moderationLog, setModerationLog] = useState<ModerationLogEntry[]>([]);
  const [orderFilter, setOrderFilter] = useState("all");
  const [revenueFilter, setRevenueFilter] = useState<RevenueFilter>("allTime");
  const [artistSort, setArtistSort] = useState<{ field: ArtistSortField; dir: "asc" | "desc" }>({ field: "revenue", dir: "desc" });
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [financialsData, setFinancialsData] = useState<FinancialsData | null>(null);
  const [financialsLoading, setFinancialsLoading] = useState(false);
  const [messagingStats, setMessagingStats] = useState<MessagingStats | null>(null);
  const [messagingLoading, setMessagingLoading] = useState(false);
  const [applications, setApplications] = useState<ArtistApplication[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState(false);
  const [processingApplicationId, setProcessingApplicationId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [ordersRes, artistsRes, reviewsRes, itemsRes, feedbackRes, featureReqRes, orderItemsRes, returnsRes, flagsRes, pendingApplicationsRes, forumPostsRes, forumCountRes, forumFlagsRes, moderationLogRes, unansweredMessagesRes, platformFeeRes, unreadInboxRes, lastLoginsRes] = await Promise.all([
        supabase.from("orders").select("id, created_at, status, total_amount, user_id, tracking_number").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name, username, created_at, forum_banned, forum_ban_reason, terms_version, terms_reagreement_notified_at, artist_accounts(store_name, on_break, break_returns_at, custom_fee_percent, custom_fee_expires_at, admin_suspended, admin_suspended_reason, admin_suspended_at, account_deactivated_at, hero_opt_out)").eq("role", "artist").order("created_at", { ascending: false }),
        supabase.from("product_reviews").select("id, created_at, rating, comment, reviewer_name, item_id, items(title)").order("created_at", { ascending: false }),
        supabase.from("items").select("id, title, price, category, created_at, image_url, artist_id").eq("status", "active").order("created_at", { ascending: false }),
        supabase.from("feedback_submissions").select("id, created_at, submitter_name, title, description, status, user_id").order("created_at", { ascending: false }),
        supabase.from("forum_posts").select("id, title, content, created_at, author_id, author:profiles(full_name)").eq("is_feature_request", true).order("created_at", { ascending: false }),
        supabase.from("order_items").select("order_id, item_price, quantity, label_cost_cents, artist_id, items(artist_id), orders(created_at, status)"),
        supabase.from("return_requests").select("id, order_id, created_at, reason, status, is_full_refund, carrier_claim_needed, dispute_flagged, customer_photo_url, artist_condition, artist_condition_photo_url, label_cost_cents, refund_amount_cents, claimed_refund_amount_cents, stripe_refund_id, refunded_at, user_id").order("created_at", { ascending: false }),
        supabase.from("artist_performance_flags").select("id, artist_id, flag_type, metric_value, threshold_value, status, created_at, admin_notes").eq("status", "open").order("created_at", { ascending: false }),
        supabase.from("artist_applications").select("id", { count: "exact", head: true }).in("status", ["pending", "info_requested"]),
        supabase.from("forum_posts").select("id, title, content, created_at, author_id, is_question, is_removed, removed_reason, author:profiles!forum_posts_author_id_fkey(full_name, forum_banned, forum_ban_reason)").eq("is_feature_request", false).is("parent_id", null).order("created_at", { ascending: false }).limit(50),
        supabase.from("forum_posts").select("id", { count: "exact", head: true }).eq("is_feature_request", false).is("parent_id", null),
        supabase.from("forum_flags").select("id, post_id, reason, status, created_at, reporter_id").eq("status", "pending").order("created_at", { ascending: false }),
        supabase.from("forum_moderation_log").select("id, action, target_user_id, target_user_name, target_post_preview, note, created_at, admin_id").order("created_at", { ascending: false }).limit(100),
        supabase.rpc("count_unanswered_conversations", { p_cutoff: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() }),
        supabase.from("transactions").select("platform_fee, orders!inner(status)").neq("orders.status", "cancelled"),
        supabase.from("admin_inbox").select("id", { count: "exact", head: true }).eq("is_read", false),
        supabase.rpc("admin_artist_last_logins"),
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
      // Build fee + name maps from already-fetched artist profiles (custom_fee_percent
      // may be set for early adopters; name/store used to label orders by shop below —
      // order_items.artist_id has no direct FK to profiles for PostgREST to embed
      // through, since it points at auth.users, so this lookup is built by hand instead).
      const feeMap: Record<string, number> = {};
      const artistInfoMap: Record<string, { fullName: string | null; storeName: string | null }> = {};
      for (const a of (artistsRes.data || []) as { id: string; full_name: string | null; artist_accounts: { store_name: string | null; custom_fee_percent: number | null; custom_fee_expires_at: string | null }[] | null }[]) {
        const acct = Array.isArray(a.artist_accounts) ? a.artist_accounts[0] : (a.artist_accounts as { store_name: string | null; custom_fee_percent: number | null; custom_fee_expires_at: string | null } | null);
        feeMap[a.id] = resolveArtistFeePercent(acct?.custom_fee_percent, acct?.custom_fee_expires_at);
        artistInfoMap[a.id] = { fullName: a.full_name, storeName: acct?.store_name ?? null };
      }

      const revenueMap: Record<string, RevenueBreakdown> = {};
      const lastSaleMap: Record<string, string> = {};
      const orderArtistsMap: Record<string, { artistId: string; fullName: string | null; storeName: string | null }[]> = {};

      for (const oi of (orderItemsRes.data || []) as {
        order_id: string; item_price: number; quantity: number; label_cost_cents: number | null; artist_id: string | null;
        items: { artist_id: string }[] | null;
        orders: { created_at: string; status: string }[] | null;
      }[]) {
        const order0 = oi.orders?.[0];
        const aid = oi.artist_id ?? oi.items?.[0]?.artist_id;
        if (!aid || !order0 || order0.status === "cancelled") continue;
        const d = new Date(order0.created_at);
        const subtotal    = oi.item_price * oi.quantity;
        const fee         = feeMap[aid] ?? 15;
        const platformFee = Math.round(subtotal * fee / 100);
        const labelCost   = oi.label_cost_cents ?? 0;
        const amt         = (subtotal - platformFee - labelCost) / 100;
        if (!revenueMap[aid]) revenueMap[aid] = { weekly: 0, monthly: 0, ytd: 0, allTime: 0 };
        revenueMap[aid].allTime += amt;
        if (d >= yearStart) revenueMap[aid].ytd     += amt;
        if (d >= monthAgo)  revenueMap[aid].monthly += amt;
        if (d >= weekAgo)   revenueMap[aid].weekly  += amt;
        if (!lastSaleMap[aid] || order0.created_at > lastSaleMap[aid]) lastSaleMap[aid] = order0.created_at;

        if (!orderArtistsMap[oi.order_id]) orderArtistsMap[oi.order_id] = [];
        if (!orderArtistsMap[oi.order_id].some((a) => a.artistId === aid)) {
          orderArtistsMap[oi.order_id].push({
            artistId: aid,
            fullName: artistInfoMap[aid]?.fullName ?? null,
            storeName: artistInfoMap[aid]?.storeName ?? null,
          });
        }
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

      const lastLoginMap = new Map(
        ((lastLoginsRes.data || []) as { id: string; last_sign_in_at: string | null }[])
          .map((r) => [r.id, r.last_sign_in_at])
      );

      // artist_accounts.user_id has a UNIQUE constraint, so PostgREST embeds it
      // as a single object here, not an array.
      const enrichedArtists: Artist[] = ((artistsRes.data || []) as {
        id: string; full_name: string | null; username: string | null; created_at: string;
        forum_banned: boolean; forum_ban_reason: string | null;
        terms_version: number | null;
        terms_reagreement_notified_at: string | null;
        artist_accounts: {
          store_name: string | null; on_break: boolean; break_returns_at: string | null;
          custom_fee_percent: number | null; custom_fee_expires_at: string | null;
          admin_suspended: boolean; admin_suspended_reason: string | null; admin_suspended_at: string | null;
          account_deactivated_at: string | null;
          hero_opt_out: boolean | null;
        } | null;
      }[]).map((a) => ({
        // profiles.username holds the auth email (set by the original signup trigger).
        id: a.id, full_name: a.full_name, email: a.username, created_at: a.created_at,
        store_name: a.artist_accounts?.store_name ?? null,
        item_count: countMap[a.id] || 0,
        revenue: revenueMap[a.id] ?? { weekly: 0, monthly: 0, ytd: 0, allTime: 0 },
        rating: ratingAccum[a.id] ? ratingAccum[a.id].sum / ratingAccum[a.id].count : null,
        lastSaleAt: lastSaleMap[a.id] ?? null,
        flags: flagsByArtist[a.id] ?? [],
        forumBanned: a.forum_banned ?? false,
        forumBanReason: a.forum_ban_reason ?? null,
        onBreak: a.artist_accounts?.on_break ?? false,
        breakReturnsAt: a.artist_accounts?.break_returns_at ?? null,
        customFeePercent: a.artist_accounts?.custom_fee_percent ?? null,
        customFeeExpiresAt: a.artist_accounts?.custom_fee_expires_at ?? null,
        adminSuspended: a.artist_accounts?.admin_suspended ?? false,
        adminSuspendedReason: a.artist_accounts?.admin_suspended_reason ?? null,
        adminSuspendedAt: a.artist_accounts?.admin_suspended_at ?? null,
        accountDeactivatedAt: a.artist_accounts?.account_deactivated_at ?? null,
        heroOptOut: a.artist_accounts?.hero_opt_out ?? false,
        termsVersion: a.terms_version ?? null,
        termsReagreementNotifiedAt: a.terms_reagreement_notified_at ?? null,
        lastLoginAt: lastLoginMap.get(a.id) ?? null,
      }));

      const enrichedReviews: Review[] = ((reviewsRes.data || []) as {
        id: string; created_at: string; rating: number; comment: string | null;
        reviewer_name: string | null; item_id: string; items: { title: string }[] | null;
      }[]).map((r) => ({
        id: r.id, created_at: r.created_at, rating: r.rating, comment: r.comment,
        reviewer_name: r.reviewer_name, item_id: r.item_id, item_title: r.items?.[0]?.title ?? null,
      }));

      const listingArtistNameMap = new Map(enrichedArtists.map((a) => [a.id, a.full_name]));
      const enrichedListings: Listing[] = ((itemsRes.data || []) as {
        id: string; title: string; price: number; category: string | null;
        created_at: string; image_url: string | null; artist_id: string;
      }[]).map((item) => ({ ...item, artist_name: listingArtistNameMap.get(item.artist_id) ?? null }));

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
        author_name: firstOrSelf(p.author)?.full_name ?? null,
        vote_count: voteMap[p.id] || 0,
      })).sort((a, b) => b.vote_count - a.vote_count);

      const rawForumPosts = (forumPostsRes.data || []) as {
        id: string; title: string; content: string; created_at: string;
        author_id: string | null; is_question: boolean; is_removed: boolean; removed_reason: string | null;
        author: { full_name: string | null; forum_banned: boolean; forum_ban_reason: string | null }[] | null;
      }[];
      const forumPostIds = rawForumPosts.map((p) => p.id);
      const { data: forumReplies } = forumPostIds.length > 0
        ? await supabase
            .from("forum_posts")
            .select("id, title, content, created_at, author_id, is_question, is_removed, removed_reason, parent_id, author:profiles!forum_posts_author_id_fkey(full_name, forum_banned, forum_ban_reason)")
            .in("parent_id", forumPostIds)
            .order("created_at", { ascending: true })
        : { data: [] as {
            id: string; title: string; content: string; created_at: string;
            author_id: string | null; is_question: boolean; is_removed: boolean; removed_reason: string | null; parent_id: string | null;
            author: { full_name: string | null; forum_banned: boolean; forum_ban_reason: string | null }[] | null;
          }[] };
      const { data: forumVotes } = forumPostIds.length > 0
        ? await supabase.from("forum_votes").select("post_id").in("post_id", forumPostIds)
        : { data: [] as { post_id: string }[] };

      const forumReplyMap: Record<string, number> = {};
      const forumVoteMap: Record<string, number> = {};
      for (const r of forumReplies || []) {
        if (!r.parent_id) continue;
        forumReplyMap[r.parent_id] = (forumReplyMap[r.parent_id] || 0) + 1;
      }
      for (const v of forumVotes || []) {
        forumVoteMap[v.post_id] = (forumVoteMap[v.post_id] || 0) + 1;
      }

      const enrichedForumPosts: ForumPostRecord[] = rawForumPosts.map((p) => {
        const author = firstOrSelf(p.author);
        return {
          id: p.id, title: p.title, content: p.content, createdAt: p.created_at,
          authorId: p.author_id, authorName: author?.full_name ?? null,
          isQuestion: p.is_question,
          replyCount: forumReplyMap[p.id] || 0,
          voteCount: forumVoteMap[p.id] || 0,
          authorBanned: author?.forum_banned ?? false,
          authorBanReason: author?.forum_ban_reason ?? null,
          parentId: null,
          isRemoved: p.is_removed ?? false,
          removedReason: p.removed_reason ?? null,
        };
      });

      const enrichedForumReplies: ForumPostRecord[] = (forumReplies || []).map((r) => {
        const author = firstOrSelf(r.author);
        return {
          id: r.id, title: r.title, content: r.content, createdAt: r.created_at,
          authorId: r.author_id, authorName: author?.full_name ?? null,
          isQuestion: r.is_question,
          replyCount: 0,
          voteCount: 0,
          authorBanned: author?.forum_banned ?? false,
          authorBanReason: author?.forum_ban_reason ?? null,
          parentId: r.parent_id,
          isRemoved: r.is_removed ?? false,
          removedReason: r.removed_reason ?? null,
        };
      });

      const allForumPosts = [...enrichedForumPosts, ...enrichedForumReplies];

      // forum_flags.reporter_id references auth.users, not profiles directly, so it
      // can't be embedded in the select above — look reporter names up separately.
      const rawFlags = (forumFlagsRes.data || []) as {
        id: string; post_id: string; reason: string; status: string;
        created_at: string; reporter_id: string;
      }[];
      const reporterIds = [...new Set(rawFlags.map((f) => f.reporter_id))];
      const reporterProfiles = reporterIds.length > 0
        ? (await supabase.from("profiles").select("id, full_name").in("id", reporterIds)).data || []
        : [];
      const reporterNameMap = new Map(reporterProfiles.map((p: { id: string; full_name: string | null }) => [p.id, p.full_name]));

      const enrichedFlags: FlagRecord[] = rawFlags.map((f) => ({
        id: f.id, postId: f.post_id, reason: f.reason, status: f.status, createdAt: f.created_at,
        reporterName: reporterNameMap.get(f.reporter_id) ?? null,
      }));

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
      const platformRevenue = ((platformFeeRes.data || []) as { platform_fee: number }[]).reduce((s, tx) => s + (tx.platform_fee || 0), 0);
      setStats({
        totalRevenueCents: revenue,
        platformRevenueCents: platformRevenue,
        orderCount: enrichedOrders.length, artistCount: enrichedArtists.length,
        listingCount: enrichedListings.length, reviewCount: enrichedReviews.length,
        feedbackCount: enrichedFeedbacks.length, featureRequestCount: enrichedFeatureReqs.length,
        returnCount: enrichedReturns.length,
        pendingApplicationCount: pendingApplicationsRes.count || 0,
        pendingOrderCount: enrichedOrders.filter((o) => ["pending", "paid", "processing"].includes(o.status)).length,
        pendingReturnCount: enrichedReturns.filter((r) => r.status === "pending_review").length,
        unansweredMessagesOver24h: (unansweredMessagesRes.data as number | null) ?? 0,
        forumPostCount: forumCountRes.count || 0,
        forumFlagCount: enrichedFlags.length,
        unreadInboxCount: unreadInboxRes.count || 0,
      });
      setOrders(enrichedOrders);
      setOrderArtistsMap(orderArtistsMap);
      setArtists(enrichedArtists);
      setReviews(enrichedReviews);
      setFeedbacks(enrichedFeedbacks);
      setListings(enrichedListings);
      setFeatureRequests(enrichedFeatureReqs);
      setReturns(enrichedReturns);
      setForumPosts(allForumPosts);
      setForumFlags(enrichedFlags);
      setModerationLog(
        ((moderationLogRes.data || []) as {
          id: string; action: string; target_user_id: string | null; target_user_name: string | null;
          target_post_preview: string | null; note: string | null; created_at: string; admin_id: string | null;
        }[]).map((l) => ({
          id: l.id,
          action: l.action,
          targetUserId: l.target_user_id,
          targetUserName: l.target_user_name,
          targetPostPreview: l.target_post_preview,
          note: l.note,
          createdAt: l.created_at,
          adminId: l.admin_id,
        }))
      );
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
      const TX_SELECT_FULL = `artist_payout, platform_fee, amount_total, stripe_fee_cents, created_at, orders ( id, status, payout_status, payout_eligible_at, total_amount, delivered_at, updated_at )`;
      const TX_SELECT_FALLBACK = `artist_payout, platform_fee, amount_total, created_at, orders ( id, status, payout_status, payout_eligible_at, total_amount, delivered_at, updated_at )`;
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
                  total_amount: number; delivered_at: string | null; updated_at: string } | null;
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

  const fetchMessaging = useCallback(async () => {
    setMessagingLoading(true);
    try {
      const { data: convData, error: convError } = await supabase
        .from("conversations")
        .select(`
          id, created_at, last_message_at, artist_id,
          artist:profiles!conversations_artist_id_fkey (
            full_name,
            artist_accounts (store_name)
          )
        `)
        .order("created_at", { ascending: false });
      if (convError) throw convError;

      // Both embeds here are to-one relationships (conversations.artist_id -> profiles.id
      // is a forward FK; artist_accounts.user_id -> profiles.id is UNIQUE) — PostgREST
      // returns plain objects for both, not arrays.
      const rawConvs = (convData || []) as unknown as {
        id: string; created_at: string; last_message_at: string; artist_id: string;
        artist: { full_name: string | null; artist_accounts: { store_name: string | null } | null } | null;
      }[];

      const convIds = rawConvs.map((c) => c.id);
      const msgData = convIds.length > 0
        ? (await supabase
            .from("messages")
            .select("id, conversation_id, sender_id, created_at")
            .in("conversation_id", convIds)
            .order("created_at", { ascending: true })).data
        : [];

      const msgsByConv = new Map<string, { id: string; conversation_id: string; sender_id: string; created_at: string }[]>();
      for (const msg of (msgData || []) as { id: string; conversation_id: string; sender_id: string; created_at: string }[]) {
        if (!msgsByConv.has(msg.conversation_id)) msgsByConv.set(msg.conversation_id, []);
        msgsByConv.get(msg.conversation_id)!.push(msg);
      }

      const now = Date.now();
      const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

      const records: ConversationRecord[] = rawConvs.map((conv) => {
        const msgs = msgsByConv.get(conv.id) || [];
        const artistId = conv.artist_id;
        const artistRow = conv.artist;

        const firstCustomerMsg = msgs.find((m) => m.sender_id !== artistId);
        const firstArtistReply = firstCustomerMsg
          ? msgs.find((m) => m.sender_id === artistId && m.created_at > firstCustomerMsg.created_at)
          : undefined;

        const firstResponseMinutes = firstCustomerMsg && firstArtistReply
          ? Math.round(
              (new Date(firstArtistReply.created_at).getTime() -
               new Date(firstCustomerMsg.created_at).getTime()) / 60000
            )
          : null;

        return {
          id: conv.id,
          artistId,
          artistName: artistRow?.full_name ?? null,
          storeName: artistRow?.artist_accounts?.store_name ?? null,
          createdAt: conv.created_at,
          lastMessageAt: conv.last_message_at,
          messageCount: msgs.length,
          firstResponseMinutes,
          hasArtistReply: !!firstArtistReply,
        };
      });

      const last30 = records.filter((r) => r.createdAt >= thirtyDaysAgo);
      const withReply = records.filter((r) => r.hasArtistReply);
      const responseTimes = withReply.map((r) => r.firstResponseMinutes).filter((m): m is number => m !== null);
      const avgResponseMinutes = responseTimes.length
        ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
        : null;

      const unansweredOver24h = records.filter((r) =>
        !r.hasArtistReply && new Date(r.createdAt).getTime() < now - 24 * 60 * 60 * 1000
      ).length;

      const unansweredOver72h = records.filter((r) =>
        !r.hasArtistReply && new Date(r.createdAt).getTime() < now - 72 * 60 * 60 * 1000
      ).length;

      const artistMap = new Map<string, ArtistResponseSummary>();
      for (const r of records) {
        if (!artistMap.has(r.artistId)) {
          artistMap.set(r.artistId, {
            artistId: r.artistId,
            artistName: r.artistName,
            storeName: r.storeName,
            conversationCount: 0,
            responseRate: 0,
            avgResponseMinutes: null,
            unansweredCount: 0,
          });
        }
        const entry = artistMap.get(r.artistId)!;
        entry.conversationCount++;
        if (!r.hasArtistReply) entry.unansweredCount++;
      }
      for (const [artistId, entry] of artistMap) {
        const artistRecords = records.filter((r) => r.artistId === artistId);
        const replied = artistRecords.filter((r) => r.hasArtistReply);
        entry.responseRate = artistRecords.length
          ? Math.round((replied.length / artistRecords.length) * 100)
          : 0;
        const times = replied.map((r) => r.firstResponseMinutes).filter((m): m is number => m !== null);
        entry.avgResponseMinutes = times.length
          ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
          : null;
      }

      setMessagingStats({
        totalConversations: records.length,
        totalMessages: (msgData || []).length,
        conversationsLast30Days: last30.length,
        avgFirstResponseMinutes: avgResponseMinutes,
        responseRate: records.length
          ? Math.round((withReply.length / records.length) * 100)
          : 0,
        unansweredOver24h,
        unansweredOver72h,
        byArtist: [...artistMap.values()].sort((a, b) => b.unansweredCount - a.unansweredCount),
        conversations: records,
      });
    } catch (err) {
      toast({ title: "Failed to load messaging data", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setMessagingLoading(false);
    }
  }, []);

  const fetchApplications = useCallback(async () => {
    setApplicationsLoading(true);
    try {
      const { data, error } = await supabase
        .from("artist_applications")
        .select("id, full_name, email, location, craft_type, craft_summary, process_description, website_url, instagram_url, other_url, photo_urls, status, admin_notes, created_at, info_request_question, info_requested_at, applicant_reply, applicant_replied_at, info_request_history")
        .order("created_at", { ascending: false });
      if (error) throw error;

      setApplications(((data || []) as {
        id: string; full_name: string; email: string; location: string | null;
        craft_type: string; craft_summary: string; process_description: string;
        website_url: string | null; instagram_url: string | null; other_url: string | null;
        photo_urls: string[]; status: "pending" | "info_requested" | "approved" | "declined";
        admin_notes: string | null; created_at: string;
        info_request_question: string | null; info_requested_at: string | null;
        applicant_reply: string | null; applicant_replied_at: string | null;
        info_request_history: InfoRequestRound[] | null;
      }[]).map((a) => ({
        id: a.id, fullName: a.full_name, email: a.email, location: a.location,
        craftType: a.craft_type, craftSummary: a.craft_summary, processDescription: a.process_description,
        websiteUrl: a.website_url, instagramUrl: a.instagram_url, otherUrl: a.other_url,
        photoUrls: a.photo_urls || [], status: a.status, adminNotes: a.admin_notes, createdAt: a.created_at,
        infoRequestHistory: a.info_request_history || [],
        infoRequestQuestion: a.info_request_question ?? null, infoRequestedAt: a.info_requested_at ?? null,
        applicantReply: a.applicant_reply ?? null, applicantRepliedAt: a.applicant_replied_at ?? null,
      })));
    } catch (err) {
      toast({ title: "Failed to load applications", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setApplicationsLoading(false);
    }
  }, []);

  const approveApplication = async (applicationId: string, notes: string) => {
    setProcessingApplicationId(applicationId);
    try {
      const app = applications.find((a) => a.id === applicationId);
      if (!app) throw new Error("Application not found");

      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const code = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");

      const { data: invite, error: inviteError } = await supabase
        .from("invite_codes")
        .insert({
          code,
          label: `Approved: ${app.fullName}`,
          max_uses: 1,
          expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .select("id")
        .single();
      if (inviteError) throw inviteError;

      const { data: { user } } = await supabase.auth.getUser();
      const { error: appError } = await supabase
        .from("artist_applications")
        .update({
          status: "approved",
          invite_code_id: invite.id,
          admin_notes: notes || null,
          reviewed_at: new Date().toISOString(),
          reviewed_by: user?.id ?? null,
        })
        .eq("id", applicationId);
      if (appError) throw appError;

      const { data: { session } } = await supabase.auth.getSession();
      await supabase.functions.invoke("send-application-decision", {
        body: { type: "approved", applicantEmail: app.email, applicantName: app.fullName, inviteCode: code },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });

      toast({ title: `${app.fullName} approved`, description: `Invite code ${code} sent to ${app.email}` });
      setApplications((prev) => prev.map((a) => a.id === applicationId ? { ...a, status: "approved" as const } : a));
      if (app.status === "pending" || app.status === "info_requested") {
        setStats((prev) => ({ ...prev, pendingApplicationCount: Math.max(0, prev.pendingApplicationCount - 1) }));
      }
    } catch (err) {
      toast({ title: "Approval failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setProcessingApplicationId(null);
    }
  };

  const declineApplication = async (applicationId: string, notes: string) => {
    setProcessingApplicationId(applicationId);
    try {
      const app = applications.find((a) => a.id === applicationId);
      if (!app) throw new Error("Application not found");

      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("artist_applications")
        .update({
          status: "declined",
          admin_notes: notes || null,
          reviewed_at: new Date().toISOString(),
          reviewed_by: user?.id ?? null,
        })
        .eq("id", applicationId);
      if (error) throw error;

      const { data: { session } } = await supabase.auth.getSession();
      await supabase.functions.invoke("send-application-decision", {
        body: { type: "declined", applicantEmail: app.email, applicantName: app.fullName },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });

      toast({ title: `${app.fullName}'s application declined` });
      setApplications((prev) => prev.map((a) => a.id === applicationId ? { ...a, status: "declined" as const } : a));
      if (app.status === "pending" || app.status === "info_requested") {
        setStats((prev) => ({ ...prev, pendingApplicationCount: Math.max(0, prev.pendingApplicationCount - 1) }));
      }
    } catch (err) {
      toast({ title: "Decline failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setProcessingApplicationId(null);
    }
  };

  const requestApplicationInfo = async (applicationId: string, question: string, notes: string) => {
    setProcessingApplicationId(applicationId);
    try {
      const app = applications.find((a) => a.id === applicationId);
      if (!app) throw new Error("Application not found");

      // Included in the reply-link email so the applicant can answer without an
      // account — submit-application-reply checks this token before writing back.
      const replyToken = crypto.randomUUID();

      // If there's already an active question (answered or not), archive it instead
      // of overwriting it — this is what lets admin ask a follow-up after a reply
      // without losing the earlier exchange.
      const newHistory = app.infoRequestQuestion
        ? [
            ...app.infoRequestHistory,
            {
              question: app.infoRequestQuestion,
              askedAt: app.infoRequestedAt,
              reply: app.applicantReply,
              repliedAt: app.applicantRepliedAt,
            },
          ]
        : app.infoRequestHistory;

      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("artist_applications")
        .update({
          status: "info_requested",
          info_request_question: question.trim(),
          info_requested_at: new Date().toISOString(),
          info_requested_by: user?.id ?? null,
          info_reply_token: replyToken,
          applicant_reply: null,
          applicant_replied_at: null,
          info_request_history: newHistory,
          admin_notes: notes || null,
        })
        .eq("id", applicationId);
      if (error) throw error;

      const { data: { session } } = await supabase.auth.getSession();
      await supabase.functions.invoke("send-application-decision", {
        body: {
          type: "info_requested",
          applicantEmail: app.email,
          applicantName: app.fullName,
          question: question.trim(),
          applicationId,
          replyToken,
        },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });

      toast({ title: "Info request sent", description: `Email sent to ${app.email}` });
      setApplications((prev) => prev.map((a) => a.id === applicationId
        ? {
            ...a, status: "info_requested" as const, infoRequestQuestion: question.trim(),
            infoRequestedAt: new Date().toISOString(), applicantReply: null, applicantRepliedAt: null,
            infoRequestHistory: newHistory,
          }
        : a));
      // pendingApplicationCount already counts both "pending" and "info_requested" —
      // this transition doesn't leave that bucket, so no decrement here.
    } catch (err) {
      toast({ title: "Failed to send question", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setProcessingApplicationId(null);
    }
  };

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
    if (field === "lastLogin") cmp = (a.lastLoginAt ?? "").localeCompare(b.lastLoginAt ?? "");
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
    isLoading, stats, orders, artists, reviews, feedbacks, listings, featureRequests, returns, forumPosts, forumFlags, moderationLog,
    filteredOrders, sortedArtists, monthlyRevenue, orderArtistsMap,
    orderFilter, setOrderFilter,
    revenueFilter, setRevenueFilter,
    artistSort, toggleArtistSort,
    updatingOrderId,
    updateOrderStatus, updateFeedbackStatus, deleteReview, approveDamageClaim, denyDamageClaim, fetchAll, resolveFlag,
    financialsData, financialsLoading, fetchFinancials,
    messagingStats, messagingLoading, fetchMessaging,
    applications, applicationsLoading, processingApplicationId, fetchApplications, approveApplication, declineApplication, requestApplicationInfo,
  };
};
