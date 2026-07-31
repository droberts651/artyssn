import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { isValidTrackingNumber } from "@/lib/trackingUtils";

export type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  item_price: number;
  item_title: string | null;
  item_image_url: string | null;
  items: {
    title: string;
    image_url: string;
    weight_oz: number | null;
    length_in: number | null;
    width_in: number | null;
    height_in: number | null;
  } | null;
  cancelled_at: string | null;
};

export type ReturnRequest = {
  id: string;
  reason: string;
  status: string;
  customer_photo_url: string | null;
  is_full_refund: boolean;
  carrier_claim_needed: boolean;
  label_cost_cents: number;
  refund_amount_cents: number | null;
  artist_condition: string | null;
  artist_condition_photo_url: string | null;
  dispute_flagged: boolean;
};

export type Order = {
  id: string;
  status: string;
  total_amount: number;
  shipping_address: Record<string, unknown>;
  tracking_number: string | null;
  carrier: string | null;
  label_url: string | null;
  label_cost_cents: number | null;
  insurance_amount_cents: number | null;
  shipped_at: string | null;
  delivered_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  payout_eligible_at: string | null;
  payout_status: string | null;
  self_attested_at: string | null;
  self_attested_tracking: string | null;
  quoted_carrier: string | null;
  quoted_service: string | null;
  quoted_cents: number | null;
  quoted_tier: string | null;
  order_items: OrderItem[];
  return_request: ReturnRequest | null;
};

// NOTE: these are checked against the *enriched* order.status used throughout
// ArtistOrders.tsx, which is order_fulfillments.status overriding orders.status
// whenever a fulfillment row exists (see the enrichment below) — true for
// essentially every order. Fulfillment status only ever moves
// pending -> shipped -> delivered/completed/cancelled; it never becomes
// "paid" or "processing" (those values only ever appear on the raw, un-overlaid
// orders.status column, set by the Stripe webhook). So in practice "pending"
// here means "not yet shipped" for a real paid order just as often as it means
// "never actually paid" — these two lists do NOT distinguish those cases, and
// swapping display-layer checks from PENDING_STATUSES to READY_STATUSES would
// hide real, paid, actionable orders rather than just unpaid ones. Genuinely
// unpaid orders are kept out of `orders` entirely by the fetch-level filter
// below instead.
export const PENDING_STATUSES = ["pending", "paid", "processing"];
export const READY_STATUSES = ["paid", "processing"];

export const useArtistOrders = (userId: string | undefined) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [isUpdating, setIsUpdating] = useState(false);

  const fetchOrders = async () => {
    if (!userId) return;
    setIsLoading(true);
    try {
      const { data: orderItems, error: itemsError } = await supabase
        .from("order_items")
        .select(`id, order_id, product_id, quantity, item_price, item_title, item_image_url, cancelled_at,
          items:product_id (title, image_url, weight_oz, length_in, width_in, height_in)`)
        .eq("artist_id", userId);

      if (itemsError) throw itemsError;
      if (!orderItems || orderItems.length === 0) {
        setOrders([]);
        return;
      }

      const orderIds = [...new Set(orderItems.map((i) => i.order_id))];
      const [ordersResult, returnsResult, fulfillmentsResult] = await Promise.all([
        // Exclude orders that were never actually paid for (orders.status still
        // "pending") — an artist has no legitimate reason to see item/address
        // details, let alone an actionable "Ship" button, for a sale that never
        // happened (declined card, abandoned checkout). This checks the raw
        // orders.status column, before any order_fulfillments overlay.
        supabase.from("orders").select("*").in("id", orderIds).neq("status", "pending").order("created_at", { ascending: false }),
        supabase.from("return_requests")
          .select("id, order_id, reason, status, customer_photo_url, is_full_refund, carrier_claim_needed, label_cost_cents, refund_amount_cents, artist_condition, artist_condition_photo_url, dispute_flagged")
          .in("order_id", orderIds),
        supabase.from("order_fulfillments")
          .select("order_id, status, tracking_number, carrier, label_url, label_cost_cents, insurance_amount_cents, shipped_at, delivered_at, self_attested_at, self_attested_tracking, payout_status, payout_eligible_at, notes, quoted_carrier, quoted_service, quoted_cents, quoted_tier")
          .eq("artist_id", userId)
          .in("order_id", orderIds),
      ]);

      if (ordersResult.error) throw ordersResult.error;

      const returnsMap = new Map<string, ReturnRequest>(
        (returnsResult.data || []).map((r) => [r.order_id, r as ReturnRequest])
      );

      // Per-artist fulfillment data keyed by order_id — overrides the shared
      // orders row so each artist sees only their own status and tracking.
      const fulfillmentsMap = new Map(
        (fulfillmentsResult.data || []).map((f) => [f.order_id, f])
      );

      const enriched: Order[] = (ordersResult.data || []).map((order) => {
        const f = fulfillmentsMap.get(order.id);
        return {
          ...order,
          // Overlay per-artist fulfillment fields when available
          status:                f?.status                ?? order.status,
          tracking_number:       f?.tracking_number       ?? order.tracking_number,
          carrier:               f?.carrier               ?? order.carrier,
          label_url:             f?.label_url             ?? order.label_url,
          label_cost_cents:      f?.label_cost_cents      ?? order.label_cost_cents,
          insurance_amount_cents: f?.insurance_amount_cents ?? order.insurance_amount_cents,
          shipped_at:            f?.shipped_at            ?? order.shipped_at,
          delivered_at:          f?.delivered_at          ?? order.delivered_at,
          self_attested_at:      f?.self_attested_at      ?? order.self_attested_at,
          self_attested_tracking: f?.self_attested_tracking ?? order.self_attested_tracking,
          payout_status:         f?.payout_status         ?? order.payout_status,
          payout_eligible_at:    f?.payout_eligible_at    ?? order.payout_eligible_at,
          notes:                 f?.notes                 ?? order.notes,
          quoted_carrier:        f?.quoted_carrier        ?? null,
          quoted_service:        f?.quoted_service        ?? null,
          quoted_cents:          f?.quoted_cents          ?? null,
          quoted_tier:           f?.quoted_tier           ?? null,
          order_items: orderItems.filter((i) => i.order_id === order.id),
          return_request: returnsMap.get(order.id) ?? null,
        };
      });

      setOrders(enriched);
    } catch (err) {
      toast({ title: "Failed to load orders", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, [userId]);

  const handleSelfAttest = async (orderId: string, trackingNumber: string) => {
    if (!isValidTrackingNumber(trackingNumber)) {
      toast({
        title: "Invalid tracking number",
        description: "Enter a valid USPS, UPS, or FedEx tracking number.",
        variant: "destructive",
      });
      return;
    }

    const order = orders.find((o) => o.id === orderId);
    if (!order?.shipped_at) {
      toast({ title: "Cannot confirm — no ship date recorded", variant: "destructive" });
      return;
    }

    const hoursSinceShipped = (Date.now() - new Date(order.shipped_at).getTime()) / (1000 * 60 * 60);
    if (hoursSinceShipped < 24) {
      toast({
        title: "Too soon to confirm delivery",
        description: "Manual delivery confirmation is available 24 hours after the order was marked shipped.",
        variant: "destructive",
      });
      return;
    }

    setIsUpdating(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("self-attest-delivery", {
        body: { order_id: orderId, tracking_number: trackingNumber },
      });

      if (fnError) throw fnError;
      if (data?.error) throw new Error(data.error);

      toast({ title: "Delivery confirmed — payout window started" });
      fetchOrders();
    } catch (err) {
      toast({ title: "Failed to confirm delivery", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  // An order is "effectively cancelled" for this artist if the whole order is
  // cancelled, OR if every one of the artist's own items has been individually
  // cancelled (partial cancel in a multi-artist order leaves order.status pending).
  const isEffectivelyCancelled = (o: Order) =>
    o.status === "cancelled" || o.order_items.every((i) => !!i.cancelled_at);

  const filteredOrders = orders.filter((o) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "cancelled") return isEffectivelyCancelled(o);
    if (statusFilter === "pending") return o.status === "pending" && !isEffectivelyCancelled(o);
    if (statusFilter === "ready") return READY_STATUSES.includes(o.status) && !isEffectivelyCancelled(o);
    if (statusFilter === "completed") return ["completed", "delivered"].includes(o.status);
    if (statusFilter === "returns") return o.status === "return_requested";
    return o.status === statusFilter;
  });

  const counts = {
    all: orders.length,
    pending: orders.filter((o) => o.status === "pending" && !isEffectivelyCancelled(o)).length,
    ready: orders.filter((o) => READY_STATUSES.includes(o.status) && !isEffectivelyCancelled(o)).length,
    shipped: orders.filter((o) => o.status === "shipped").length,
    completed: orders.filter((o) => ["completed", "delivered"].includes(o.status)).length,
    returns: orders.filter((o) => o.status === "return_requested").length,
    cancelled: orders.filter(isEffectivelyCancelled).length,
  };

  return { orders, isLoading, filteredOrders, counts, statusFilter, setStatusFilter, fetchOrders, handleSelfAttest, isUpdating };
};
