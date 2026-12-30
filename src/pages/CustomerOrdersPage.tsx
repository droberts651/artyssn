import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { supabase } from "@/lib/supabaseClient";
import { formatDate } from "@/lib/dateUtils";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import FeedbackForm from "@/components/FeedbackForm";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { compressImage } from "@/lib/imageUtils";
import {
  Package,
  Loader2,
  ChevronDown,
  ChevronUp,
  Truck,
  CheckCircle,
  Clock,
  AlertCircle,
  ShoppingBag,
  RotateCcw,
  Download,
  X,
  ImagePlus,
  Star,
} from "lucide-react";

type ReturnRequest = {
  status: string;
  return_label_url: string | null;
  return_tracking_number: string | null;
  label_cost_cents: number;
  refund_amount_cents: number | null;
  is_full_refund: boolean;
  carrier_claim_needed: boolean;
};

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  item_price: number;
  item_title: string | null;
  item_image_url: string | null;
  artist_id: string | null;
  cancelled_at: string | null;
  deal_group: string | null;
  deal_standalone_cents: number | null;
};

type Order = {
  id: string;
  status: string;
  total_amount: number;
  shipping_address: Record<string, unknown>;
  tracking_number: string | null;
  carrier: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  order_items: OrderItem[];
  return_request: ReturnRequest | null;
  artist_id: string | null;
  artist_name: string | null;
  store_name: string | null;
  store_names: string[];
  // artist_id → store/artist name (for shipment card labels)
  fulfillment_names: Record<string, string | null>;
  // artist_id → per-artist fulfillment data
  fulfillments: Record<string, { status: string; tracking_number: string | null; carrier: string | null; shipped_at: string | null; delivered_at: string | null }>;
};

type ReviewOrder = {
  artistId: string;
  artistName: string;
  storeName: string | null;
  itemName: string;
  orderId: string;
};

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; badge: string }> = {
  pending:          { label: "Pending",          icon: Clock,        badge: "bg-amber-50 text-amber-700 border-amber-200" },
  paid:             { label: "Preparing",        icon: Package,      badge: "bg-green-50 text-green-700 border-green-200" },
  processing:       { label: "Preparing",        icon: Package,      badge: "bg-green-50 text-green-700 border-green-200" },
  shipped:          { label: "Shipped",          icon: Truck,        badge: "bg-blue-50 text-blue-700 border-blue-200" },
  completed:        { label: "Completed",        icon: CheckCircle,  badge: "bg-green-50 text-green-700 border-green-200" },
  delivered:        { label: "Delivered",        icon: CheckCircle,  badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  cancelled:        { label: "Cancelled",        icon: AlertCircle,  badge: "bg-red-50 text-red-700 border-red-200" },
  return_requested: { label: "Return Requested", icon: RotateCcw,    badge: "bg-[#EEF5F8] text-[#1A4A5C] border-[#C2E0EA]" },
};

const PENDING_STATUSES = ["pending", "paid", "processing"];
const RETURN_WINDOW_DAYS = 14;

function trackingUrl(carrier: string, trackingNumber: string): string {
  const c = carrier.toLowerCase();
  if (c.includes("usps"))  return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${trackingNumber}`;
  if (c.includes("ups"))   return `https://www.ups.com/track?tracknum=${trackingNumber}`;
  if (c.includes("fedex")) return `https://www.fedex.com/fedextrack/?trknbr=${trackingNumber}`;
  if (c.includes("dhl"))   return `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${trackingNumber}`;
  return `https://www.17track.net/en/track#nums=${trackingNumber}`;
}

const formatAddress = (address: unknown): string => {
  if (!address) return "No address provided";
  try {
    const a = typeof address === "string" ? JSON.parse(address) : address;
    return [a.name, a.address, `${a.city}, ${a.state} ${a.zipCode}`].filter(Boolean).join(" · ");
  } catch {
    return "Address unavailable";
  }
};

const formatCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const RETURN_REASONS: { label: string; isDamage: boolean; isTransit: boolean }[] = [
  { label: "Changed my mind",           isDamage: false, isTransit: false },
  { label: "Not as described",          isDamage: false, isTransit: false },
  { label: "Wrong item received",       isDamage: false, isTransit: false },
  { label: "Item damaged or defective", isDamage: true,  isTransit: false },
  { label: "Damaged in transit",        isDamage: true,  isTransit: true  },
  { label: "Other",                     isDamage: false, isTransit: false },
];

// Returns the "lowest" active fulfillment status so a multi-artist order that
// is partially shipped still reads as "Preparing" rather than "Shipped".
const STATUS_PRIORITY = ["pending", "paid", "processing", "shipped", "delivered", "completed", "cancelled"];

function computeDisplayStatus(order: Order): string {
  const active = Object.values(order.fulfillments)
    .map((f) => f.status)
    .filter((s) => s !== "cancelled");
  if (active.length === 0) return order.status;
  return active.reduce((min, s) => {
    const minIdx = STATUS_PRIORITY.indexOf(min);
    const sIdx = STATUS_PRIORITY.indexOf(s);
    return sIdx !== -1 && (minIdx === -1 || sIdx < minIdx) ? s : min;
  });
}

const CustomerOrdersPage = () => {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [returningOrderId, setReturningOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0].label);
  const [returnPhotoFile, setReturnPhotoFile] = useState<File | null>(null);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [reviewOrder, setReviewOrder] = useState<ReviewOrder | null>(null);
  const [reviewedArtistIds, setReviewedArtistIds] = useState<Set<string>>(new Set());
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [confirmCancelItemId, setConfirmCancelItemId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetchOrders();
  }, [user?.id]);

  const fetchOrders = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (ordersError) throw ordersError;
      if (!ordersData || ordersData.length === 0) {
        setOrders([]);
        return;
      }

      const orderIds = ordersData.map((o) => o.id);

      const [itemsResult, returnsResult, reviewsResult, fulfillmentsResult] = await Promise.all([
        supabase
          .from("order_items")
          .select("id, order_id, product_id, quantity, item_price, item_title, item_image_url, artist_id, cancelled_at, deal_group, deal_standalone_cents")
          .in("order_id", orderIds),
        supabase
          .from("return_requests")
          .select("order_id, status, return_label_url, return_tracking_number, label_cost_cents, refund_amount_cents")
          .in("order_id", orderIds),
        supabase
          .from("product_reviews")
          .select("artist_id")
          .eq("user_id", user.id),
        supabase
          .from("order_fulfillments")
          .select("order_id, artist_id, status, tracking_number, carrier, shipped_at, delivered_at")
          .in("order_id", orderIds),
      ]);

      // Build a nested map: order_id → artist_id → fulfillment data
      const fulfillmentMap = new Map<string, Record<string, { status: string; tracking_number: string | null; carrier: string | null; shipped_at: string | null; delivered_at: string | null }>>();
      for (const f of (fulfillmentsResult.data || []) as { order_id: string; artist_id: string; status: string; tracking_number: string | null; carrier: string | null; shipped_at: string | null; delivered_at: string | null }[]) {
        if (!fulfillmentMap.has(f.order_id)) fulfillmentMap.set(f.order_id, {});
        fulfillmentMap.get(f.order_id)![f.artist_id] = { status: f.status, tracking_number: f.tracking_number, carrier: f.carrier, shipped_at: f.shipped_at, delivered_at: f.delivered_at };
      }

      setReviewedArtistIds(
        new Set(
          (reviewsResult.data || [])
            .map((r) => r.artist_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      if (itemsResult.error) throw itemsResult.error;

      const returnsMap = new Map<string, ReturnRequest>(
        (returnsResult.data || []).map((r) => [r.order_id, r as unknown as ReturnRequest])
      );

      // Collect unique artist IDs to batch-fetch profile and store info
      const artistIds = [
        ...new Set(
          (itemsResult.data || [])
            .map((i) => i.artist_id)
            .filter((id): id is string => Boolean(id))
        ),
      ];

      let profileMap = new Map<string, string | null>();
      let accountMap = new Map<string, string | null>();

      if (artistIds.length > 0) {
        const [profilesRes, accountsRes] = await Promise.all([
          supabase.from("profiles").select("id, full_name").in("id", artistIds),
          supabase.from("artist_accounts").select("user_id, store_name").in("user_id", artistIds),
        ]);
        profileMap = new Map((profilesRes.data || []).map((p) => [p.id, p.full_name as string | null]));
        accountMap = new Map(
          (accountsRes.data || [])
            .filter((a): a is typeof a & { user_id: string } => Boolean(a.user_id))
            .map((a) => [a.user_id, a.store_name as string | null])
        );
      }

      const enriched: Order[] = ordersData.map((order) => {
        const items = (itemsResult.data || []).filter((i) => i.order_id === order.id);
        const artistId = items[0]?.artist_id || null;
        const uniqueArtistIds = [...new Set(items.map((i) => i.artist_id).filter((id): id is string => Boolean(id)))];
        const storeNames = uniqueArtistIds
          .map((id) => accountMap.get(id) || profileMap.get(id))
          .filter((n): n is string => Boolean(n));
        const fulfillmentNames: Record<string, string | null> = {};
        for (const id of uniqueArtistIds) {
          fulfillmentNames[id] = accountMap.get(id) || profileMap.get(id) || null;
        }
        return {
          ...order,
          // Always a real object at insert time (process-payment always
          // supplies one) — jsonb/Json in the generated type just doesn't
          // know that.
          shipping_address: order.shipping_address as Record<string, unknown>,
          order_items: items,
          return_request: returnsMap.get(order.id) ?? null,
          artist_id: artistId,
          artist_name: artistId ? (profileMap.get(artistId) ?? null) : null,
          store_name: artistId ? (accountMap.get(artistId) ?? null) : null,
          store_names: storeNames,
          fulfillment_names: fulfillmentNames,
          fulfillments: fulfillmentMap.get(order.id) ?? {},
        };
      });

      setOrders(enriched);
    } catch (err) {
      toast({ title: "Failed to load orders", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestReturn = async (order: Order) => {
    setIsSubmittingReturn(true);
    try {
      const reasonMeta = RETURN_REASONS.find((r) => r.label === returnReason) ?? RETURN_REASONS[0];

      // return-photos is a private bucket — store the object path, not a
      // public URL (which wouldn't resolve). Whoever needs to view it
      // (customer, the order's artist, admins) signs it on demand at render
      // time; see ReturnPhotoImage.tsx and can_access_return_photo() in
      // 20260904000001_lock_down_storage_buckets.sql.
      let customerPhotoPath: string | null = null;
      if (returnPhotoFile && reasonMeta.isDamage) {
        const compressedPhoto = await compressImage(returnPhotoFile);
        const ext = compressedPhoto.name.split(".").pop() ?? "jpg";
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("return-photos")
          .upload(`customer/${order.id}.${ext}`, compressedPhoto, { upsert: true });
        if (!uploadError) {
          customerPhotoPath = uploadData.path;
        }
      }

      const { data, error } = await supabase.functions.invoke("create-return-label", {
        body: {
          order_id: order.id,
          reason: returnReason,
          is_damaged_in_transit: reasonMeta.isTransit,
          customer_photo_path: customerPhotoPath,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const returnReq: ReturnRequest = {
        status: "label_issued",
        return_label_url: data.label_url,
        return_tracking_number: data.tracking_number,
        label_cost_cents: data.label_cost_cents,
        refund_amount_cents: data.refund_amount_cents,
        is_full_refund: data.is_full_refund ?? false,
        carrier_claim_needed: data.carrier_claim_needed ?? false,
      };
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, status: "return_requested", return_request: returnReq }
            : o
        )
      );
      setReturningOrderId(null);
      toast({ title: "Return label created", description: "Your prepaid return label is ready to download." });
    } catch (err) {
      toast({ title: "Could not create return label", description: getErrorMessage(err, "Please try again or contact support."), variant: "destructive" });
    } finally {
      setIsSubmittingReturn(false);
    }
  };

  const handleCancelOrder = async (orderId: string, itemId?: string) => {
    setIsCancelling(true);
    try {
      const { data, error } = await supabase.functions.invoke("cancel-order", {
        body: { order_id: orderId, ...(itemId ? { item_id: itemId } : {}) },
      });
      if (error) {
        const body = await (error as any).context?.json?.().catch(() => null);
        throw new Error(body?.error || error.message);
      }
      if (data?.error) throw new Error(data.error);

      if (data?.order_cancelled) {
        setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status: "cancelled" } : o));
        toast({ title: itemId ? "Item cancelled — order complete" : "Order cancelled", description: "Your refund will be returned to your original payment method." });
      } else {
        // Partial cancellation — mark just the item. Cancelling half of a
        // deal also reprices both lines on the server, so reload those.
        const cancelled = orders.find((o) => o.id === orderId)?.order_items.find((i) => i.id === itemId);
        if (cancelled?.deal_group) {
          await fetchOrders();
        } else {
          setOrders((prev) => prev.map((o) =>
            o.id === orderId
              ? { ...o, order_items: o.order_items.map((i) => i.id === itemId ? { ...i, cancelled_at: new Date().toISOString() } : i) }
              : o
          ));
        }
        toast({ title: "Item cancelled", description: "Your refund for this item will be returned to your original payment method." });
      }
      setConfirmCancelId(null);
      setConfirmCancelItemId(null);
    } catch (err) {
      toast({ title: "Could not cancel", description: getErrorMessage(err, "Please contact support."), variant: "destructive" });
    } finally {
      setIsCancelling(false);
    }
  };

  const isReturnEligible = (order: Order) => {
    if (!["delivered", "completed"].includes(order.status)) return false;
    if (order.return_request) return false;
    const referenceDate = order.delivered_at ?? order.shipped_at ?? order.created_at;
    const daysSince = (Date.now() - new Date(referenceDate).getTime()) / (1000 * 60 * 60 * 24);
    return daysSince <= RETURN_WINDOW_DAYS;
  };

  const filtered = orders.filter((o) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "pending") return PENDING_STATUSES.includes(o.status);
    if (statusFilter === "completed") return ["completed", "delivered"].includes(o.status);
    if (statusFilter === "returns") return o.status === "return_requested";
    return o.status === statusFilter;
  });

  if (isLoading) {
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

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-3xl">
          <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">My Orders</h1>
          <p className="text-gray-700 mb-8">Track your purchases and view order details</p>

          {/* Filter tabs */}
          <div className="flex gap-2 mb-6 flex-wrap">
            {["all", "pending", "shipped", "completed", "returns", "cancelled"].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                  statusFilter === s
                    ? "bg-[#4A90A4] text-white border-[#4A90A4]"
                    : "bg-white text-gray-600 border-gray-200 hover:border-[#4A90A4]"
                }`}
              >
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-100 py-16 text-center">
              <ShoppingBag className="mx-auto h-12 w-12 text-gray-300 mb-4" />
              <h3 className="text-lg font-semibold text-gray-700 mb-2">
                {statusFilter === "all" ? "No orders yet" : `No ${statusFilter} orders`}
              </h3>
              <p className="text-gray-600 mb-6 text-sm">
                {statusFilter === "all"
                  ? "When you place an order, it'll show up here."
                  : "Try a different filter to see other orders."}
              </p>
              {statusFilter === "all" && (
                <Link
                  to="/categories"
                  className="inline-flex items-center gap-2 bg-[#4A90A4] text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-[#62A8BC] transition-colors"
                >
                  Start Shopping
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((order) => {
                const cfg = STATUS_CONFIG[computeDisplayStatus(order)] ?? STATUS_CONFIG.pending;
                const StatusIcon = cfg.icon;
                const isExpanded = expandedId === order.id;
                const activeItems = order.order_items.filter((i) => !i.cancelled_at);
                const cancelledItems = order.order_items.filter((i) => !!i.cancelled_at);
                const itemCount = activeItems.reduce((sum, i) => sum + i.quantity, 0);
                const cancelledAmount = cancelledItems.reduce((sum, i) => sum + i.item_price * i.quantity, 0);
                const showReturnForm = returningOrderId === order.id;
                const isDelivered = order.status === "delivered" || order.status === "completed";
                const shopName = order.store_name || order.artist_name;
                const shopLabel = order.store_names.length > 0 ? order.store_names.join(" & ") : shopName;

                return (
                  <div key={order.id} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                    {/* Order header */}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                      className="w-full text-left px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4 flex-wrap">
                        <Package className="h-5 w-5 text-[#4A90A4] shrink-0" />
                        <div>
                          <p className="font-medium text-gray-800 text-sm">{formatDate(order.created_at)}</p>
                          <p className="text-xs text-gray-600">
                            <span className="font-mono">#{order.id.slice(0, 8).toUpperCase()}</span>
                            {" · "}{itemCount} {itemCount === 1 ? "item" : "items"} · {formatCents(order.total_amount - cancelledAmount)}
                            {shopLabel && <span className="ml-1">· {shopLabel}</span>}
                          </p>
                        </div>
                        <span className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border ${cfg.badge}`}>
                          <StatusIcon className="h-3 w-3" />
                          {cfg.label}
                        </span>
                      </div>
                      {isExpanded ? <ChevronUp className="h-4 w-4 text-gray-600 shrink-0" /> : <ChevronDown className="h-4 w-4 text-gray-600 shrink-0" />}
                    </button>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="border-t border-gray-100 px-6 py-5 space-y-5">
                        {/* Items */}
                        <div className="space-y-3">
                          {order.order_items.map((item) => {
                            const isCancelled = !!item.cancelled_at;
                            const showItemConfirm = confirmCancelItemId === item.id;
                            // Use the artist's own fulfillment status + tracking number.
                            // A tracking number means a platform label was purchased —
                            // block cancellation even if the status hasn't propagated yet.
                            const fulfillment = item.artist_id ? order.fulfillments[item.artist_id] : null;
                            const artistFulfillmentStatus = fulfillment?.status ?? order.status;
                            const canCancelItem =
                              PENDING_STATUSES.includes(artistFulfillmentStatus) &&
                              !fulfillment?.tracking_number &&
                              !isCancelled &&
                              order.order_items.filter((i) => !i.cancelled_at).length > 1;
                            const dealPartner = item.deal_group
                              ? order.order_items.find((i) => i.id !== item.id && i.deal_group === item.deal_group && !i.cancelled_at)
                              : undefined;
                            const dealRepricing = dealPartner
                              ? (dealPartner.deal_standalone_cents ?? dealPartner.item_price) - dealPartner.item_price
                              : 0;
                            return (
                              <div key={item.id} className={`flex items-start gap-3 ${isCancelled ? "opacity-50" : ""}`}>
                                <Link to={`/product/${item.product_id}`} className="shrink-0">
                                  {item.item_image_url ? (
                                    <img
                                      src={item.item_image_url}
                                      alt={item.item_title ?? ""}
                                      className={`w-16 h-16 rounded-lg object-cover border border-gray-100 ${isCancelled ? "" : "hover:opacity-90 transition-opacity"}`}
                                    />
                                  ) : (
                                    <div className="w-16 h-16 rounded-lg bg-gray-100 flex items-center justify-center">
                                      <Package className="h-5 w-5 text-gray-300" />
                                    </div>
                                  )}
                                </Link>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <Link
                                        to={`/product/${item.product_id}`}
                                        className="text-sm font-medium text-gray-800 hover:text-[#4A90A4] truncate block"
                                      >
                                        {item.item_title ?? "Item"}
                                      </Link>
                                      <p className="text-xs text-gray-500">
                                        {formatCents(item.item_price)} each · Qty: {item.quantity}
                                      </p>
                                      {isCancelled && (
                                        <span className="text-xs text-red-500 font-medium">Cancelled</span>
                                      )}
                                    </div>
                                    <p className="text-sm font-semibold text-gray-800 shrink-0">
                                      {formatCents(item.item_price * item.quantity)}
                                    </p>
                                  </div>
                                  {canCancelItem && (
                                    showItemConfirm ? (
                                      <div className="mt-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 space-y-2">
                                        <p className="text-xs text-red-700">
                                          {dealPartner
                                            ? `Cancel this item? It's part of a buy one, get one deal, so "${dealPartner.item_title ?? "the other item"}" will return to ${formatCents(dealPartner.deal_standalone_cents ?? dealPartner.item_price)} and your refund will be ${formatCents(item.item_price * item.quantity - dealRepricing)}.`
                                            : "Cancel this item? A full refund will be issued for this item."}
                                        </p>
                                        <div className="flex gap-2">
                                          <button
                                            onClick={() => handleCancelOrder(order.id, item.id)}
                                            disabled={isCancelling}
                                            className="text-xs bg-red-600 hover:bg-red-700 text-white rounded px-3 py-1 font-medium disabled:opacity-50 flex items-center gap-1"
                                          >
                                            {isCancelling ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                                            Yes, cancel item
                                          </button>
                                          <button
                                            onClick={() => setConfirmCancelItemId(null)}
                                            disabled={isCancelling}
                                            className="text-xs border border-gray-200 rounded px-3 py-1 text-gray-600 hover:bg-gray-100"
                                          >
                                            Keep
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <button
                                        onClick={() => setConfirmCancelItemId(item.id)}
                                        className="mt-1 text-xs text-red-500 hover:text-red-700 transition-colors underline underline-offset-2"
                                      >
                                        Cancel item
                                      </button>
                                    )
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Per-artist shipment cards — one per artist with own status/tracking from order_fulfillments */}
                        {Object.keys(order.fulfillments).length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                              {Object.keys(order.fulfillments).length > 1 ? "Shipments" : "Shipment"}
                            </p>
                            {Object.entries(order.fulfillments).map(([artistId, f]) => {
                              const name = order.fulfillment_names[artistId];
                              const fCfg = STATUS_CONFIG[f.status] ?? STATUS_CONFIG.pending;
                              const FIcon = fCfg.icon;
                              return (
                                <div key={artistId} className="bg-gray-50 rounded-lg px-4 py-3 space-y-1.5">
                                  {name && (
                                    <p className="text-xs font-medium text-gray-700">{name}</p>
                                  )}
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${fCfg.badge}`}>
                                      <FIcon className="h-3 w-3" />
                                      {fCfg.label}
                                    </span>
                                    {f.shipped_at && (
                                      <span className="text-xs text-gray-500">Shipped {formatDate(f.shipped_at)}</span>
                                    )}
                                    {f.delivered_at && (
                                      <span className="text-xs text-gray-500">· Delivered {formatDate(f.delivered_at)}</span>
                                    )}
                                  </div>
                                  {f.tracking_number && (
                                    <div className="flex items-start gap-1.5 text-xs text-blue-700">
                                      <Truck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                      <div>
                                        {f.carrier && <span className="text-blue-500 mr-1">{f.carrier} ·</span>}
                                        <a
                                          href={trackingUrl(f.carrier || "", f.tracking_number)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="font-mono hover:underline"
                                        >
                                          {f.tracking_number}
                                        </a>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Review CTA — one per order, at the order level */}
                        {isDelivered && order.artist_id && (
                          <div className="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-3">
                            <p className="text-xs text-gray-600">
                              {order.store_name || order.artist_name
                                ? `How was your experience with ${order.store_name || order.artist_name}?`
                                : "How was your experience?"}
                            </p>
                            {reviewedArtistIds.has(order.artist_id) ? (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-600 shrink-0 ml-4">
                                <Star className="h-3 w-3 fill-emerald-500 text-emerald-500" /> Reviewed
                              </span>
                            ) : (
                              <button
                                onClick={() => setReviewOrder({
                                  artistId: order.artist_id!,
                                  artistName: order.artist_name || "the artist",
                                  storeName: order.store_name,
                                  itemName: order.order_items[0]?.item_title || "your purchase",
                                  orderId: order.id,
                                })}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A90A4] hover:text-[#62A8BC] border border-[#4A90A4] hover:border-[#62A8BC] px-3 py-1.5 rounded-lg transition-colors shrink-0 ml-4"
                              >
                                <Star className="h-3 w-3" /> Leave a Review
                              </button>
                            )}
                          </div>
                        )}

                        {/* Price breakdown */}
                        {(() => {
                          // Use all items (active + cancelled) to recover the original
                          // shipping amount: total_amount = allItemsCost + shipping.
                          const allItemsTotal = order.order_items.reduce(
                            (sum, i) => sum + i.item_price * i.quantity, 0
                          );
                          const activeSubtotal = activeItems.reduce(
                            (sum, i) => sum + i.item_price * i.quantity, 0
                          );
                          const shipping = order.total_amount - allItemsTotal;
                          const netTotal = order.total_amount - cancelledAmount;
                          return (
                            <div className="bg-gray-50 rounded-lg px-4 py-3 space-y-2 text-sm">
                              <div className="flex justify-between text-gray-600">
                                <span>Subtotal</span>
                                <span>{formatCents(activeSubtotal)}</span>
                              </div>
                              <div className="flex justify-between text-gray-600">
                                <span>Shipping</span>
                                <span>{shipping > 0 ? formatCents(shipping) : "Free"}</span>
                              </div>
                              <div className="flex justify-between text-gray-600">
                                <span>Sales tax</span>
                                <span>—</span>
                              </div>
                              {cancelledAmount > 0 && (
                                <div className="flex justify-between text-gray-500 text-xs border-t border-gray-200 pt-2">
                                  <span>Refunded (cancelled items)</span>
                                  <span>−{formatCents(cancelledAmount)}</span>
                                </div>
                              )}
                              <div className="flex justify-between font-semibold text-gray-800 border-t border-gray-200 pt-2">
                                <span>Order Total</span>
                                <span>{formatCents(netTotal)}</span>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Shipping address */}
                        <div className="text-sm text-gray-600 bg-gray-50 rounded-lg px-4 py-3">
                          <p className="text-xs text-gray-600 uppercase tracking-wider mb-1">Ship to</p>
                          {formatAddress(order.shipping_address)}
                        </div>

                        {/* Outbound tracking — shown only when per-item fulfillment data
                            isn't available (pre-fulfillments-table orders or single-artist
                            orders where the item-level tracking already shows inline). */}
                        {order.tracking_number && Object.keys(order.fulfillments).length === 0 && (
                          <div className="flex items-start gap-2 text-sm text-blue-700 bg-blue-50 rounded-lg px-4 py-3">
                            <Truck className="h-4 w-4 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              {order.carrier && (
                                <p className="text-xs text-blue-500 mb-0.5">{order.carrier}</p>
                              )}
                              <a
                                href={trackingUrl(order.carrier || "", order.tracking_number)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium font-mono hover:underline break-all"
                              >
                                {order.tracking_number}
                              </a>
                            </div>
                            {order.shipped_at && (
                              <span className="text-blue-500 text-xs shrink-0">
                                Shipped {formatDate(order.shipped_at)}
                              </span>
                            )}
                          </div>
                        )}

                        {/* ── Cancel section ── */}
                        {(() => {
                          const fulfillmentStatuses = Object.values(order.fulfillments).map((f) => f.status);
                          const someShipped = fulfillmentStatuses.some((s) => !PENDING_STATUSES.includes(s)) ||
                            Object.values(order.fulfillments).some((f) => !!f.tracking_number);
                          const displayStatus = computeDisplayStatus(order);
                          if (!PENDING_STATUSES.includes(displayStatus)) return null;
                          return (
                          <div className="border-t border-gray-100 pt-4 space-y-2">
                            {someShipped && (
                              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                Some items in this order have already shipped and cannot be cancelled. You can cancel individual items that haven't shipped yet.
                              </p>
                            )}
                          </div>
                          );
                        })()}
                        {(() => {
                          const fulfillmentStatuses = Object.values(order.fulfillments).map((f) => f.status);
                          const hasAnyTracking = Object.values(order.fulfillments).some((f) => !!f.tracking_number);
                          const displayStatus = computeDisplayStatus(order);
                          const allCancellable = PENDING_STATUSES.includes(displayStatus) &&
                            !hasAnyTracking &&
                            (fulfillmentStatuses.length === 0 || fulfillmentStatuses.every((s) => PENDING_STATUSES.includes(s)));
                          if (!allCancellable) return null;
                          return (
                          <div className="border-t border-gray-100 pt-4">
                            {confirmCancelId === order.id ? (
                              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 space-y-3">
                                <p className="text-sm font-medium text-red-800">Cancel this order?</p>
                                <p className="text-xs text-red-700">You'll receive a full refund to your original payment method.</p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleCancelOrder(order.id)}
                                    disabled={isCancelling}
                                    className="flex-1 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg py-2 font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                  >
                                    {isCancelling ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Cancelling…</> : "Yes, cancel order"}
                                  </button>
                                  <button
                                    onClick={() => setConfirmCancelId(null)}
                                    disabled={isCancelling}
                                    className="flex-1 text-sm border border-gray-200 rounded-lg py-2 text-gray-600 hover:bg-gray-100 transition-colors"
                                  >
                                    Keep order
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between">
                                <p className="text-xs text-gray-500">Orders can only be cancelled before they ship.</p>
                                <button
                                  onClick={() => setConfirmCancelId(order.id)}
                                  className="text-xs text-red-600 hover:text-red-800 transition-colors underline underline-offset-2 shrink-0 ml-4"
                                >
                                  Cancel order
                                </button>
                              </div>
                            )}
                          </div>
                          );
                        })()}

                        {/* ── Returns section ── */}
                        {(isReturnEligible(order) || showReturnForm || order.return_request) && (
                          <div className="border-t border-gray-100 pt-4">
                            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-3">Returns</p>

                            {/* Existing return */}
                            {order.return_request && (
                              <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border bg-[#EEF5F8] text-[#1A4A5C] border-[#C2E0EA]">
                                    <RotateCcw className="h-3 w-3" />
                                    Return in progress
                                  </span>
                                </div>

                                {order.return_request.return_label_url && (
                                  <a
                                    href={order.return_request.return_label_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 bg-[#4A90A4] hover:bg-[#62A8BC] text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                                  >
                                    <Download className="h-4 w-4" />
                                    Download Return Label
                                  </a>
                                )}

                                {order.return_request.return_tracking_number && (
                                  <div className="flex items-center gap-2 text-sm text-gray-600 bg-gray-50 rounded-lg px-4 py-2">
                                    <RotateCcw className="h-3.5 w-3.5 text-gray-600 shrink-0" />
                                    <span className="text-xs text-gray-600 mr-1">Return tracking:</span>
                                    <span className="font-mono text-xs">{order.return_request.return_tracking_number}</span>
                                  </div>
                                )}

                                {order.return_request.carrier_claim_needed && (
                                  <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-700">
                                    A carrier damage claim is being filed. You'll receive a full refund once it's processed.
                                  </div>
                                )}

                                <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm space-y-1">
                                  <div className="flex justify-between text-gray-600">
                                    <span>Order total</span>
                                    <span>{formatCents(order.total_amount)}</span>
                                  </div>
                                  {order.return_request.is_full_refund ? (
                                    <div className="flex justify-between text-emerald-600 text-xs">
                                      <span>Return label cost</span>
                                      <span>covered (carrier claim)</span>
                                    </div>
                                  ) : (
                                    <div className="flex justify-between text-gray-500">
                                      <span>Return label cost</span>
                                      <span>− {formatCents(order.return_request.label_cost_cents)}</span>
                                    </div>
                                  )}
                                  <div className="flex justify-between font-semibold text-gray-800 border-t border-gray-200 pt-2">
                                    <span>Estimated refund</span>
                                    <span className="text-emerald-600">
                                      {order.return_request.refund_amount_cents !== null
                                        ? formatCents(order.return_request.refund_amount_cents)
                                        : "—"}
                                    </span>
                                  </div>
                                </div>
                                <p className="text-xs text-gray-600">
                                  Refund will be processed once the artist receives and inspects the item.
                                </p>
                              </div>
                            )}

                            {/* Return request form */}
                            {!order.return_request && showReturnForm && (() => {
                              const reasonMeta = RETURN_REASONS.find((r) => r.label === returnReason) ?? RETURN_REASONS[0];
                              return (
                                <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                                  <div className="flex items-center justify-between">
                                    <p className="text-sm font-medium text-gray-700">Request a return</p>
                                    <button onClick={() => setReturningOrderId(null)} className="text-gray-600 hover:text-gray-800">
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>

                                  <div>
                                    <label className="text-xs text-gray-500 block mb-1">Reason for return</label>
                                    <select
                                      value={returnReason}
                                      onChange={(e) => { setReturnReason(e.target.value); setReturnPhotoFile(null); }}
                                      className="w-full text-sm border border-gray-200 rounded-md px-3 py-2 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                                    >
                                      {RETURN_REASONS.map((r) => (
                                        <option key={r.label} value={r.label}>{r.label}</option>
                                      ))}
                                    </select>
                                  </div>

                                  {reasonMeta.isTransit && (
                                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-xs text-emerald-700">
                                      Carrier damage is covered — you'll receive a <strong>full refund</strong> with no label cost deducted. A carrier claim will be filed on your behalf.
                                    </div>
                                  )}

                                  {reasonMeta.isDamage && (
                                    <div>
                                      <label className="text-xs text-gray-500 block mb-1">
                                        Photo of damage <span className="text-gray-600">(optional but recommended)</span>
                                      </label>
                                      <label className="flex items-center gap-2 cursor-pointer border border-dashed border-gray-300 rounded-lg px-3 py-2 hover:border-[#4A90A4] transition-colors">
                                        <ImagePlus className="h-4 w-4 text-gray-400" />
                                        <span className="text-xs text-gray-500">
                                          {returnPhotoFile ? returnPhotoFile.name : "Click to attach a photo"}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/*,.heic,.heif"
                                          className="hidden"
                                          onChange={(e) => setReturnPhotoFile(e.target.files?.[0] ?? null)}
                                        />
                                      </label>
                                    </div>
                                  )}

                                  <p className="text-xs text-gray-600">
                                    {reasonMeta.isTransit
                                      ? "A prepaid return label will be issued. Please include any packaging showing carrier damage."
                                      : "A prepaid return label will be issued. The label cost will be deducted from your refund. Items must be unused and in original condition."}
                                  </p>

                                  <div className="flex gap-2 pt-1">
                                    <button
                                      onClick={() => setReturningOrderId(null)}
                                      className="flex-1 text-sm border border-gray-200 rounded-lg py-2 text-gray-600 hover:bg-gray-100 transition-colors"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      onClick={() => handleRequestReturn(order)}
                                      disabled={isSubmittingReturn}
                                      className="flex-1 text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white rounded-lg py-2 font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                    >
                                      {isSubmittingReturn ? (
                                        <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Getting label…</>
                                      ) : "Confirm Return"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Request return button */}
                            {!order.return_request && !showReturnForm && isReturnEligible(order) && (
                              <div className="flex items-center justify-between">
                                <p className="text-xs text-gray-600">
                                  Eligible for return — prepaid label provided, cost deducted from refund.
                                </p>
                                <button
                                  onClick={() => {
                                    setReturningOrderId(order.id);
                                    setReturnReason(RETURN_REASONS[0].label);
                                    setReturnPhotoFile(null);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A90A4] hover:text-[#62A8BC] border border-[#4A90A4] hover:border-[#62A8BC] px-3 py-1.5 rounded-lg transition-colors shrink-0 ml-4"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Request Return
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {reviewOrder && user && (
        <FeedbackForm
          artistId={reviewOrder.artistId}
          artistName={reviewOrder.artistName}
          storeName={reviewOrder.storeName}
          itemName={reviewOrder.itemName}
          orderId={reviewOrder.orderId}
          userId={user.id}
          reviewerName={user.user_metadata?.full_name || user.email || "Verified Buyer"}
          open={!!reviewOrder}
          onOpenChange={(open) => { if (!open) setReviewOrder(null); }}
          onFeedbackSubmitted={() => {
            if (reviewOrder?.artistId) {
              setReviewedArtistIds((prev) => new Set([...prev, reviewOrder.artistId]));
            }
            setReviewOrder(null);
          }}
        />
      )}
      <Footer />
    </>
  );
};

export default CustomerOrdersPage;
