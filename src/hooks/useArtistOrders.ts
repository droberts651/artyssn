import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { payoutEligibleAt } from "@/lib/currency";

export type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  item_price: number;
  item_title: string | null;
  item_image_url: string | null;
  items: { title: string; image_url: string } | null;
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
  label_cost_cents: number | null;
  insurance_amount_cents: number | null;
  shipped_at: string | null;
  delivered_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  payout_eligible_at: string | null;
  payout_status: string | null;
  order_items: OrderItem[];
  return_request: ReturnRequest | null;
};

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
        .select(`id, order_id, product_id, quantity, item_price, item_title, item_image_url,
          items:product_id (title, image_url)`)
        .eq("artist_id", userId);

      if (itemsError) throw itemsError;
      if (!orderItems || orderItems.length === 0) {
        setOrders([]);
        return;
      }

      const orderIds = [...new Set(orderItems.map((i) => i.order_id))];
      const [ordersResult, returnsResult] = await Promise.all([
        supabase.from("orders").select("*").in("id", orderIds).order("created_at", { ascending: false }),
        supabase.from("return_requests")
          .select("id, order_id, reason, status, customer_photo_url, is_full_refund, carrier_claim_needed, label_cost_cents, refund_amount_cents, artist_condition, artist_condition_photo_url, dispute_flagged")
          .in("order_id", orderIds),
      ]);

      if (ordersResult.error) throw ordersResult.error;

      const returnsMap = new Map<string, ReturnRequest>(
        (returnsResult.data || []).map((r) => [r.order_id, r as ReturnRequest])
      );

      const enriched: Order[] = (ordersResult.data || []).map((order) => ({
        ...order,
        order_items: orderItems.filter((i) => i.order_id === order.id),
        return_request: returnsMap.get(order.id) ?? null,
      }));

      setOrders(enriched);
    } catch (err) {
      toast({ title: "Failed to load orders", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, [userId]);

  const handleMarkCompleted = async (orderId: string) => {
    if (!confirm("Mark this order as completed?")) return;
    setIsUpdating(true);
    try {
      const eligibleAt = payoutEligibleAt().toISOString();
      const { error } = await supabase.from("orders").update({
        status: "completed",
        updated_at: new Date().toISOString(),
        payout_eligible_at: eligibleAt,
      }).eq("id", orderId);
      if (error) throw error;
      toast({ title: "Order marked as completed!" });
      fetchOrders();
    } catch (err) {
      toast({ title: "Failed to update order", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "pending") return o.status === "pending";
    if (statusFilter === "ready") return READY_STATUSES.includes(o.status);
    if (statusFilter === "completed") return ["completed", "delivered"].includes(o.status);
    if (statusFilter === "returns") return o.status === "return_requested";
    return o.status === statusFilter;
  });

  const counts = {
    all: orders.length,
    pending: orders.filter((o) => o.status === "pending").length,
    ready: orders.filter((o) => READY_STATUSES.includes(o.status)).length,
    shipped: orders.filter((o) => o.status === "shipped").length,
    completed: orders.filter((o) => ["completed", "delivered"].includes(o.status)).length,
    returns: orders.filter((o) => o.status === "return_requested").length,
  };

  return { orders, isLoading, filteredOrders, counts, statusFilter, setStatusFilter, fetchOrders, handleMarkCompleted, isUpdating };
};
