import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { formatDate } from "@/lib/dateUtils";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import {
  Package,
  Loader2,
  ChevronDown,
  ChevronUp,
  Truck,
  CheckCircle,
  Clock,
  AlertCircle,
  X,
  Download,
  RotateCcw,
  ImagePlus,
  ShieldCheck,
} from "lucide-react";

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  item_price: number;
  item_title: string | null;
  item_image_url: string | null;
  items: { title: string; image_url: string } | null;
};

type ReturnRequest = {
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

type Order = {
  id: string;
  status: string;
  total_amount: number;
  shipping_address: any;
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

const STATUS_CONFIG: Record<string, { label: string; icon: any; badge: string }> = {
  pending:          { label: "Pending",          icon: Clock,        badge: "bg-amber-50 text-amber-700 border-amber-200" },
  paid:             { label: "Pending",          icon: Clock,        badge: "bg-amber-50 text-amber-700 border-amber-200" },
  processing:       { label: "Pending",          icon: Clock,        badge: "bg-amber-50 text-amber-700 border-amber-200" },
  shipped:          { label: "Shipped",          icon: Truck,        badge: "bg-blue-50 text-blue-700 border-blue-200" },
  completed:        { label: "Completed",        icon: CheckCircle,  badge: "bg-green-50 text-green-700 border-green-200" },
  delivered:        { label: "Delivered",        icon: CheckCircle,  badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  cancelled:        { label: "Cancelled",        icon: AlertCircle,  badge: "bg-red-50 text-red-700 border-red-200" },
  return_requested: { label: "Return Requested", icon: RotateCcw,    badge: "bg-purple-50 text-purple-700 border-purple-200" },
};

const CONDITION_OPTIONS = [
  { value: "good",             label: "Good — item returned as expected" },
  { value: "returned_damaged", label: "Item returned damaged (different from customer's claim)" },
  { value: "not_as_described", label: "Wrong item / not what I shipped" },
];

const PENDING_STATUSES = ["pending", "paid", "processing"];

const formatAddress = (address: any): string => {
  if (!address) return "No address provided";
  try {
    const a = typeof address === "string" ? JSON.parse(address) : address;
    return [a.name, a.address, `${a.city}, ${a.state} ${a.zipCode}`].filter(Boolean).join(" · ");
  } catch {
    return "Address unavailable";
  }
};


const formatCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const ArtistOrders = () => {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [shippingOrderId, setShippingOrderId] = useState<string | null>(null);
  const [shippingStep, setShippingStep] = useState<"parcel" | "rates" | "label">("parcel");
  const [parcel, setParcel] = useState({ weight: "", length: "", width: "", height: "", declaredValue: "" });
  const [rates, setRates] = useState<any[]>([]);
  const [selectedRateId, setSelectedRateId] = useState("");
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [labelResult, setLabelResult] = useState<{ label_url: string; tracking_number: string; label_cost_cents: number; insurance_amount_cents?: number } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  // Condition report state
  const [conditionReportOrderId, setConditionReportOrderId] = useState<string | null>(null);
  const [conditionChoice, setConditionChoice] = useState("good");
  const [conditionPhotoFile, setConditionPhotoFile] = useState<File | null>(null);
  const [isSubmittingConditionReport, setIsSubmittingConditionReport] = useState(false);

  const fetchOrders = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const { data: orderItems, error: itemsError } = await supabase
        .from("order_items")
        .select(`id, order_id, product_id, quantity, item_price, item_title, item_image_url,
          items:product_id (title, image_url)`)
        .eq("artist_id", user.id);

      if (itemsError) throw itemsError;
      if (!orderItems || orderItems.length === 0) {
        setOrders([]);
        return;
      }

      const orderIds = [...new Set(orderItems.map((i: any) => i.order_id))];

      const [ordersResult, returnsResult] = await Promise.all([
        supabase.from("orders").select("*").in("id", orderIds).order("created_at", { ascending: false }),
        supabase.from("return_requests")
          .select("id, order_id, reason, status, customer_photo_url, is_full_refund, carrier_claim_needed, label_cost_cents, refund_amount_cents, artist_condition, artist_condition_photo_url, dispute_flagged")
          .in("order_id", orderIds),
      ]);

      if (ordersResult.error) throw ordersResult.error;

      const returnsMap = new Map<string, ReturnRequest>(
        (returnsResult.data || []).map((r: any) => [r.order_id, r as ReturnRequest])
      );

      const enriched: Order[] = (ordersResult.data || []).map((order) => ({
        ...order,
        order_items: orderItems.filter((i: any) => i.order_id === order.id),
        return_request: returnsMap.get(order.id) ?? null,
      }));

      setOrders(enriched);
    } catch (err: any) {
      toast({ title: "Failed to load orders", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, [user]);

  const resetShipping = () => {
    setShippingOrderId(null);
    setShippingStep("parcel");
    setParcel({ weight: "", length: "", width: "", height: "", declaredValue: "" });
    setRates([]);
    setSelectedRateId("");
    setLabelResult(null);
  };

  const handleGetRates = async (orderId: string) => {
    if (!user) return;
    setIsLoadingRates(true);
    try {
      const { data, error } = await supabase.functions.invoke("get-shipping-rates", {
        body: {
          order_id: orderId,
          artist_id: user.id,
          weight: parseFloat(parcel.weight),
          length: parseFloat(parcel.length),
          width: parseFloat(parcel.width),
          height: parseFloat(parcel.height),
        },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setRates(data.rates);
      setShippingStep("rates");
    } catch (err: any) {
      toast({ title: "Failed to fetch rates", description: getErrorMessage(err, "Could not retrieve shipping rates. Please try again."), variant: "destructive" });
    } finally {
      setIsLoadingRates(false);
    }
  };

  const handleBuyLabel = async (orderId: string) => {
    setIsUpdating(true);
    try {
      const selectedRate = rates.find((r) => r.rate_id === selectedRateId);
      const carrier = selectedRate ? `${selectedRate.provider} ${selectedRate.servicelevel_name}` : null;
      const { data, error } = await supabase.functions.invoke("buy-shipping-label", {
        body: { rate_id: selectedRateId, shipment_id: selectedRate?.shipment_id, order_id: orderId, carrier, declared_value: parseFloat(parcel.declaredValue) || 0 },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setLabelResult(data);
      setShippingStep("label");
      fetchOrders();
    } catch (err: any) {
      toast({ title: "Failed to purchase label", description: getErrorMessage(err, "Could not purchase the shipping label. Please try again."), variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleMarkCompleted = async (orderId: string) => {
    if (!confirm("Mark this order as completed?")) return;
    setIsUpdating(true);
    try {
      const payoutEligibleAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from("orders").update({
        status: "completed",
        updated_at: new Date().toISOString(),
        payout_eligible_at: payoutEligibleAt,
      }).eq("id", orderId);
      if (error) throw error;
      toast({ title: "Order marked as completed!" });
      fetchOrders();
    } catch (err: any) {
      toast({ title: "Failed to update order", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSubmitConditionReport = async (order: Order) => {
    const rr = order.return_request;
    if (!rr) return;
    setIsSubmittingConditionReport(true);
    try {
      let photoUrl: string | null = null;
      if (conditionPhotoFile) {
        const ext = conditionPhotoFile.name.split(".").pop() ?? "jpg";
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("return-photos")
          .upload(`artist/${rr.id}.${ext}`, conditionPhotoFile, { upsert: true });
        if (uploadError) {
          console.warn("Photo upload failed:", uploadError.message);
        } else {
          const { data: { publicUrl } } = supabase.storage.from("return-photos").getPublicUrl(uploadData.path);
          photoUrl = publicUrl;
        }
      }

      const isDisputed = conditionChoice !== "good";
      const { error } = await supabase
        .from("return_requests")
        .update({
          artist_condition: conditionChoice,
          artist_condition_photo_url: photoUrl,
          artist_reported_at: new Date().toISOString(),
          dispute_flagged: isDisputed,
          status: isDisputed ? "disputed" : "received",
        })
        .eq("id", rr.id);

      if (error) throw error;

      toast({
        title: isDisputed ? "Dispute filed" : "Condition report saved",
        description: isDisputed
          ? "Our team has been notified and will review this return."
          : "Thank you for confirming receipt.",
      });

      setConditionReportOrderId(null);
      setConditionPhotoFile(null);
      fetchOrders();
    } catch (err: any) {
      toast({ title: "Failed to submit report", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmittingConditionReport(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "pending") return PENDING_STATUSES.includes(o.status);
    if (statusFilter === "completed") return ["completed", "delivered"].includes(o.status);
    if (statusFilter === "returns") return o.status === "return_requested";
    return o.status === statusFilter;
  });

  const counts = {
    all: orders.length,
    pending: orders.filter((o) => PENDING_STATUSES.includes(o.status)).length,
    shipped: orders.filter((o) => o.status === "shipped").length,
    completed: orders.filter((o) => ["completed", "delivered"].includes(o.status)).length,
    returns: orders.filter((o) => o.status === "return_requested").length,
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-4xl">

          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#4A90A4]">Orders</h1>
            <p className="text-gray-500 mt-1">Manage and fulfill orders for your items</p>
          </div>

          {/* Status filter tabs */}
          <div className="flex gap-2 flex-wrap mb-6">
            {(["all", "pending", "shipped", "completed", "returns"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors capitalize ${
                  statusFilter === status
                    ? "bg-[#4A90A4] text-white hover:bg-[#62A8BC]"
                    : "bg-white text-gray-600 border hover:bg-[#EEF5F8] hover:text-[#4A90A4] hover:border-[#4A90A4]"
                }`}
              >
                {status === "returns" ? "Returns" : status === "all" ? "All" : STATUS_CONFIG[status]?.label}
                {counts[status] > 0 && (
                  <span className={`ml-1.5 text-xs ${statusFilter === status ? "text-white/70" : "text-gray-400"}`}>
                    {counts[status]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="flex justify-center items-center py-24">
              <LoadingSpinner />
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm p-12 text-center">
              <Package size={48} className="mx-auto text-gray-300 mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                {orders.length === 0 ? "No orders yet" : "No orders in this category"}
              </h3>
              <p className="text-gray-500 max-w-md mx-auto">
                {orders.length === 0
                  ? "When customers purchase your items, orders will appear here."
                  : "Try selecting a different status filter above."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const statusConfig = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                const StatusIcon = statusConfig.icon;
                const isExpanded = expandedId === order.id;
                const isShipping = shippingOrderId === order.id;
                const artistTotal = order.order_items.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
                const showConditionForm = conditionReportOrderId === order.id;

                return (
                  <div key={order.id} className="bg-white rounded-lg shadow-sm overflow-hidden">
                    {/* Order header */}
                    <div
                      className="p-5 flex items-start justify-between cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap mb-4">
                          <span className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-full border ${statusConfig.badge}`}>
                            <StatusIcon size={16} />
                            {statusConfig.label}
                          </span>
                          {order.return_request?.dispute_flagged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
                              <AlertCircle size={11} /> Disputed
                            </span>
                          )}
                          {order.return_request?.carrier_claim_needed && !order.return_request.dispute_flagged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertCircle size={11} /> Carrier claim
                            </span>
                          )}
                          {order.payout_eligible_at && order.status !== "cancelled" && (() => {
                            if (order.payout_status === "paid") {
                              return (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                                  <CheckCircle size={11} /> Paid out
                                </span>
                              );
                            }
                            const isReady = new Date(order.payout_eligible_at) <= new Date();
                            if (isReady) {
                              return (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-green-50 text-green-700 border border-green-200">
                                  <CheckCircle size={11} /> Payout ready
                                </span>
                              );
                            }
                            return (
                              <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock size={11} /> Payout eligible {formatDate(order.payout_eligible_at)} — held for buyer protection
                              </span>
                            );
                          })()}
                          <span className="text-sm text-gray-400 font-mono">#{order.id.slice(0, 8).toUpperCase()}</span>
                          <span className="text-sm text-gray-400">{formatDate(order.created_at)}</span>
                        </div>

                        <div className="mb-4 space-y-2">
                          {order.order_items.map((item) => {
                            const title = item.item_title || item.items?.title || "Item";
                            const image = item.item_image_url || item.items?.image_url;
                            return (
                              <div key={item.id} className="flex items-center gap-3">
                                <div className="w-16 h-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                                  {image ? (
                                    <img src={image} alt={title} loading="lazy" className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Package size={24} className="text-gray-300" />
                                    </div>
                                  )}
                                </div>
                                <p className="text-sm text-gray-600 flex-1 truncate">{title}</p>
                                <Link
                                  to={`/product/${item.product_id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-xs text-[#4A90A4] hover:underline flex-shrink-0"
                                >
                                  View listing →
                                </Link>
                              </div>
                            );
                          })}
                        </div>

                        <p className="text-base text-gray-600 mb-2">{formatAddress(order.shipping_address)}</p>
                        <div className="flex items-center gap-4">
                          <p className="text-base font-medium text-gray-800">
                            {order.order_items.length} item{order.order_items.length !== 1 ? "s" : ""}
                          </p>
                          <p className="text-base font-semibold text-[#4A90A4]">{formatCents(artistTotal)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                        {isExpanded ? <ChevronUp size={24} className="text-gray-400" /> : <ChevronDown size={24} className="text-gray-400" />}
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="px-5 pb-5 border-t border-gray-100">

                        {/* Ship to address */}
                        <div className="bg-gray-50 rounded-lg p-4 mb-5 mt-4">
                          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">Ship to</p>
                          {(() => {
                            try {
                              const a = typeof order.shipping_address === "string" ? JSON.parse(order.shipping_address) : order.shipping_address;
                              return (
                                <div className="text-sm text-gray-700 space-y-0.5">
                                  <p className="font-medium">{a.name}</p>
                                  <p>{a.address}</p>
                                  <p>{a.city}, {a.state} {a.zipCode}</p>
                                  {a.email && <p className="text-gray-500">{a.email}</p>}
                                </div>
                              );
                            } catch { return <p className="text-sm text-gray-500">Address unavailable</p>; }
                          })()}
                        </div>

                        {/* Buyer note */}
                        {order.notes && (
                          <div className="bg-amber-50 rounded-lg p-4 mb-5 border border-amber-100">
                            <p className="text-xs font-medium text-amber-600 uppercase tracking-wider mb-1">Note from buyer</p>
                            <p className="text-sm text-gray-700">{order.notes}</p>
                          </div>
                        )}

                        {/* Tracking */}
                        {order.tracking_number && (
                          <div className="flex items-start gap-2 mb-5 p-3 bg-blue-50 rounded-lg border border-blue-100">
                            <Truck size={16} className="text-blue-600 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                              <p className="text-xs font-medium text-blue-700">{order.carrier || "Tracking number"}</p>
                              <p className="text-sm font-mono text-blue-800">{order.tracking_number}</p>
                            </div>
                            {order.insurance_amount_cents ? (
                              <div className="flex items-center gap-1 text-xs text-emerald-700 font-medium bg-emerald-50 border border-emerald-200 rounded px-2 py-1 shrink-0">
                                <ShieldCheck size={11} /> Insured {formatCents(order.insurance_amount_cents)}
                              </div>
                            ) : null}
                          </div>
                        )}

                        {/* Shipping flow */}
                        {isShipping && (
                          <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
                            <div className="flex items-center justify-between mb-4">
                              <p className="text-sm font-semibold text-gray-700">
                                {shippingStep === "parcel" && "Package Details"}
                                {shippingStep === "rates" && "Select a Rate"}
                                {shippingStep === "label" && "Label Ready"}
                              </p>
                              <button onClick={resetShipping} className="text-gray-400 hover:text-gray-600">
                                <X size={16} />
                              </button>
                            </div>

                            {shippingStep === "parcel" && (
                              <>
                                <div className="grid grid-cols-2 gap-3 mb-4">
                                  <div>
                                    <Label className="text-xs text-gray-500">Weight (oz)</Label>
                                    <Input value={parcel.weight} onChange={(e) => setParcel(p => ({ ...p, weight: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 12" className="mt-1" />
                                  </div>
                                  <div>
                                    <Label className="text-xs text-gray-500">Length (in)</Label>
                                    <Input value={parcel.length} onChange={(e) => setParcel(p => ({ ...p, length: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 10" className="mt-1" />
                                  </div>
                                  <div>
                                    <Label className="text-xs text-gray-500">Width (in)</Label>
                                    <Input value={parcel.width} onChange={(e) => setParcel(p => ({ ...p, width: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 8" className="mt-1" />
                                  </div>
                                  <div>
                                    <Label className="text-xs text-gray-500">Height (in)</Label>
                                    <Input value={parcel.height} onChange={(e) => setParcel(p => ({ ...p, height: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 4" className="mt-1" />
                                  </div>
                                </div>
                                <div className="mb-4">
                                  <Label className="text-xs text-gray-500">Declared value ($) <span className="text-gray-400 font-normal">(optional)</span></Label>
                                  <Input value={parcel.declaredValue} onChange={(e) => setParcel(p => ({ ...p, declaredValue: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 45.00" className="mt-1" />
                                  <p className="text-xs text-gray-400 mt-1">EasyPost insures the shipment for this amount (~1% premium). Recommended for fragile or high-value items.</p>
                                </div>
                                <Button
                                  onClick={() => handleGetRates(order.id)}
                                  disabled={isLoadingRates || !parcel.weight || !parcel.length || !parcel.width || !parcel.height}
                                  className="w-full bg-[#4A90A4] hover:bg-[#62A8BC]"
                                >
                                  {isLoadingRates && <Loader2 size={16} className="animate-spin mr-2" />}
                                  {isLoadingRates ? "Fetching Rates..." : "Get Shipping Rates"}
                                </Button>
                              </>
                            )}

                            {shippingStep === "rates" && (
                              <>
                                <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
                                  {rates.map((rate) => (
                                    <button
                                      key={rate.rate_id}
                                      onClick={() => setSelectedRateId(rate.rate_id)}
                                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                                        selectedRateId === rate.rate_id ? "border-[#4A90A4] bg-[#EEF5F8]" : "border-gray-200 hover:border-gray-300 bg-white"
                                      }`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <div>
                                          <p className="text-sm font-medium text-gray-800">{rate.provider} — {rate.servicelevel_name}</p>
                                          {rate.estimated_days != null && (
                                            <p className="text-xs text-gray-500">{rate.estimated_days} business day{rate.estimated_days !== 1 ? "s" : ""}</p>
                                          )}
                                        </div>
                                        <p className="text-sm font-semibold text-[#1A4A5C]">${parseFloat(rate.amount).toFixed(2)}</p>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                                <div className="flex gap-2">
                                  <Button variant="outline" size="sm" onClick={() => setShippingStep("parcel")}>Back</Button>
                                  <Button
                                    className="flex-1 bg-[#4A90A4] hover:bg-[#62A8BC] font-semibold"
                                    style={{ color: '#1A4A5C' }}
                                    disabled={!selectedRateId || isUpdating}
                                    onClick={() => handleBuyLabel(order.id)}
                                  >
                                    {isUpdating && <Loader2 size={16} className="animate-spin mr-2" />}
                                    {isUpdating ? "Purchasing..." : "Buy Label & Ship"}
                                  </Button>
                                </div>
                              </>
                            )}

                            {shippingStep === "label" && labelResult && (
                              <div className="text-center py-2 space-y-3">
                                <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                                  <CheckCircle size={20} className="text-green-600" />
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-gray-800">Label purchased!</p>
                                  <p className="text-xs text-gray-400 font-mono mt-0.5">{labelResult.tracking_number}</p>
                                  {labelResult.insurance_amount_cents ? (
                                    <p className="text-xs text-emerald-700 font-medium mt-1.5 flex items-center gap-1">
                                      <ShieldCheck size={12} /> Insured for {formatCents(labelResult.insurance_amount_cents)}
                                    </p>
                                  ) : null}
                                </div>
                                <a
                                  href={labelResult.label_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 bg-[#4A90A4] hover:bg-[#62A8BC] text-white text-sm font-medium px-4 py-2 rounded-md transition-colors"
                                >
                                  <Download size={14} /> Download Label
                                </a>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Earnings */}
                        {(() => {
                          const itemsTotal = order.order_items.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
                          const platformFee = Math.round((itemsTotal * 15) / 100);
                          const labelCost = order.label_cost_cents || 0;
                          const netEarnings = itemsTotal - platformFee - labelCost;
                          return (
                            <div className="bg-gray-50 rounded-lg p-4 mb-5 text-sm space-y-1.5">
                              <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">Your Earnings</p>
                              <div className="flex justify-between text-gray-600">
                                <span>Items total</span><span>{formatCents(itemsTotal)}</span>
                              </div>
                              <div className="flex justify-between text-gray-500">
                                <span>Platform fee (15%)</span><span>−{formatCents(platformFee)}</span>
                              </div>
                              {labelCost > 0 && (
                                <div className="flex justify-between text-gray-500">
                                  <span>Shipping label</span><span>−{formatCents(labelCost)}</span>
                                </div>
                              )}
                              {labelCost === 0 && !PENDING_STATUSES.includes(order.status) && (
                                <div className="flex justify-between text-gray-400 italic">
                                  <span>Shipping label</span><span>deducted when purchased</span>
                                </div>
                              )}
                              <div className="flex justify-between font-semibold text-gray-800 border-t border-gray-200 pt-2 mt-1">
                                <span>Net payout</span>
                                <span className="text-[#4A90A4]">{formatCents(netEarnings)}</span>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Action buttons */}
                        <div className="flex gap-2 flex-wrap">
                          {PENDING_STATUSES.includes(order.status) && (
                            <Button
                              className="bg-[#4A90A4] hover:bg-[#62A8BC]"
                              size="sm"
                              onClick={(e) => { e.stopPropagation(); setShippingOrderId(order.id); setShippingStep("parcel"); }}
                            >
                              <Truck size={14} className="mr-2" /> Ship This Order
                            </Button>
                          )}
                          {order.status === "shipped" && (
                            <div className="flex flex-col gap-1">
                              <Button
                                variant="outline" size="sm"
                                className="border-green-300 text-green-700 hover:bg-green-50 self-start"
                                onClick={(e) => { e.stopPropagation(); handleMarkCompleted(order.id); }}
                                disabled={isUpdating}
                              >
                                <CheckCircle size={14} className="mr-2" /> Mark as Completed
                              </Button>
                              <p className="text-xs text-gray-400">
                                Updates automatically when the carrier confirms delivery.
                              </p>
                            </div>
                          )}
                          {order.status === "completed" && (
                            <div className="flex items-center gap-2 text-green-600">
                              <CheckCircle size={16} />
                              <span className="text-sm font-medium">
                                Completed {order.shipped_at ? `· Shipped ${formatDate(order.shipped_at)}` : ""}
                              </span>
                            </div>
                          )}
                          {order.status === "delivered" && (
                            <div className="flex items-center gap-2 text-emerald-600">
                              <CheckCircle size={16} />
                              <span className="text-sm font-medium">
                                Delivered {order.delivered_at ? `· ${formatDate(order.delivered_at)}` : ""}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* ── Return section ── */}
                        {order.status === "return_requested" && order.return_request && (
                          <div className="mt-5 border-t border-gray-100 pt-5 space-y-4">
                            <div className="flex items-center gap-2">
                              <RotateCcw size={14} className="text-purple-600" />
                              <p className="text-xs font-semibold text-purple-700 uppercase tracking-wider">Return Requested</p>
                            </div>

                            {/* Return info */}
                            <div className="bg-purple-50 border border-purple-100 rounded-lg p-3 text-sm space-y-2">
                              <p className="text-gray-700">
                                <span className="font-medium">Reason: </span>{order.return_request.reason}
                              </p>
                              {order.return_request.is_full_refund && (
                                <p className="text-xs text-emerald-700 font-medium">Full refund — no deduction from your payout</p>
                              )}
                              {order.return_request.carrier_claim_needed && (
                                <div className="flex items-start gap-1.5 bg-amber-50 border border-amber-200 rounded px-2.5 py-2 text-xs text-amber-800">
                                  <AlertCircle size={12} className="mt-0.5 shrink-0" />
                                  <span>Carrier damage claim flagged. Email <a href="mailto:support@artyssn.com" className="underline">support@artyssn.com</a> with this order ID — we'll file the claim with EasyPost using the original shipment record. Pre-ship photos of the item and packaging help significantly.</span>
                                </div>
                              )}
                            </div>

                            {/* Customer's damage photo */}
                            {order.return_request.customer_photo_url && (
                              <div>
                                <p className="text-xs text-gray-400 mb-1.5">Customer's photo</p>
                                <img
                                  src={order.return_request.customer_photo_url}
                                  alt="Customer damage photo"
                                  className="w-36 h-36 object-cover rounded-lg border border-gray-200"
                                />
                              </div>
                            )}

                            {/* Condition report — if already submitted */}
                            {order.return_request.artist_condition ? (
                              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                                <div className="flex items-center gap-1.5">
                                  <ShieldCheck size={14} className="text-gray-500" />
                                  <p className="text-xs font-medium text-gray-600">Your condition report</p>
                                </div>
                                <p className="text-sm text-gray-700">
                                  {CONDITION_OPTIONS.find((c) => c.value === order.return_request!.artist_condition)?.label ?? order.return_request.artist_condition}
                                </p>
                                {order.return_request.dispute_flagged && (
                                  <p className="text-xs text-red-600 font-medium">Dispute filed — under admin review</p>
                                )}
                                {order.return_request.artist_condition_photo_url && (
                                  <img
                                    src={order.return_request.artist_condition_photo_url}
                                    alt="Your condition photo"
                                    className="w-28 h-28 object-cover rounded-lg border border-gray-200 mt-1"
                                  />
                                )}
                              </div>

                            ) : showConditionForm ? (
                              /* Condition report form */
                              <div className="bg-gray-50 rounded-lg p-4 space-y-3 border border-gray-200">
                                <div className="flex items-center justify-between">
                                  <p className="text-sm font-medium text-gray-700">Record return condition</p>
                                  <button onClick={() => setConditionReportOrderId(null)}>
                                    <X size={14} className="text-gray-400 hover:text-gray-600" />
                                  </button>
                                </div>

                                <div>
                                  <label className="text-xs text-gray-500 block mb-1">How did the item arrive?</label>
                                  <select
                                    value={conditionChoice}
                                    onChange={(e) => setConditionChoice(e.target.value)}
                                    className="w-full text-sm border border-gray-200 rounded-md px-3 py-2 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                                  >
                                    {CONDITION_OPTIONS.map((c) => (
                                      <option key={c.value} value={c.value}>{c.label}</option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="text-xs text-gray-500 block mb-1">
                                    Photo of returned item <span className="text-gray-400">(optional)</span>
                                  </label>
                                  <label className="flex items-center gap-2 cursor-pointer border border-dashed border-gray-300 rounded-lg px-3 py-2 hover:border-[#4A90A4] transition-colors">
                                    <ImagePlus size={14} className="text-gray-400" />
                                    <span className="text-xs text-gray-500">
                                      {conditionPhotoFile ? conditionPhotoFile.name : "Click to attach a photo"}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => setConditionPhotoFile(e.target.files?.[0] ?? null)}
                                    />
                                  </label>
                                </div>

                                {conditionChoice !== "good" && (
                                  <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">
                                    Flagging a dispute will pause the customer's refund and notify our admin team for review. Only do this if the return is genuinely not as claimed.
                                  </div>
                                )}

                                <div className="flex gap-2 pt-1">
                                  <button
                                    onClick={() => { setConditionReportOrderId(null); setConditionPhotoFile(null); }}
                                    className="flex-1 text-sm border border-gray-200 rounded-lg py-2 text-gray-600 hover:bg-gray-100 transition-colors"
                                  >
                                    Skip for now
                                  </button>
                                  <button
                                    onClick={() => handleSubmitConditionReport(order)}
                                    disabled={isSubmittingConditionReport}
                                    className="flex-1 text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white rounded-lg py-2 font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                  >
                                    {isSubmittingConditionReport ? (
                                      <><Loader2 size={13} className="animate-spin" /> Submitting…</>
                                    ) : "Submit Report"}
                                  </button>
                                </div>
                              </div>

                            ) : (
                              /* Prompt to record */
                              <div className="flex items-center justify-between bg-[#EEF5F8] border border-[#C8DFE8] rounded-lg px-4 py-3">
                                <div>
                                  <p className="text-sm font-medium text-[#1A4A5C]">Item returned — record its condition</p>
                                  <p className="text-xs text-[#4A90A4] mt-0.5">Recommended to protect yourself if a dispute arises</p>
                                </div>
                                <button
                                  onClick={() => { setConditionReportOrderId(order.id); setConditionChoice("good"); setConditionPhotoFile(null); }}
                                  className="text-xs bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-3 py-1.5 rounded-lg transition-colors ml-4 shrink-0"
                                >
                                  Record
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
      <Footer />
    </>
  );
};

export default ArtistOrders;
