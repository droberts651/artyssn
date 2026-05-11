import { useState, useEffect } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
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
} from "lucide-react";

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  item_price: number;
  item_title: string | null;
  item_image_url: string | null;
  items: {
    title: string;
    image_url: string;
  } | null;
};

type Order = {
  id: string;
  status: string;
  total_amount: number;
  shipping_address: any;
  tracking_number: string | null;
  shipped_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  order_items: OrderItem[];
};

const STATUS_CONFIG: Record<string, {
  label: string;
  icon: any;
  badge: string;
}> = {
  pending:   { label: "Pending",   icon: Clock,        badge: "bg-amber-50 text-amber-700 border-amber-200" },
  shipped:   { label: "Shipped",   icon: Truck,        badge: "bg-blue-50 text-blue-700 border-blue-200" },
  completed: { label: "Completed", icon: CheckCircle,  badge: "bg-green-50 text-green-700 border-green-200" },
  cancelled: { label: "Cancelled", icon: AlertCircle,  badge: "bg-red-50 text-red-700 border-red-200" },
};

const formatAddress = (address: any): string => {
  if (!address) return "No address provided";
  try {
    const a = typeof address === "string" ? JSON.parse(address) : address;
    return [a.name, a.address, `${a.city}, ${a.state} ${a.zipCode}`]
      .filter(Boolean)
      .join(" · ");
  } catch {
    return "Address unavailable";
  }
};

const formatDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const formatCents = (cents: number) =>
  `$${(cents / 100).toFixed(2)}`;

const ArtistOrders = () => {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [shippingOrderId, setShippingOrderId] = useState<string | null>(null);
  const [shippingStep, setShippingStep] = useState<"parcel" | "rates" | "label">("parcel");
  const [parcel, setParcel] = useState({ weight: "", length: "", width: "", height: "" });
  const [rates, setRates] = useState<any[]>([]);
  const [selectedRateId, setSelectedRateId] = useState("");
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [labelResult, setLabelResult] = useState<{ label_url: string; tracking_number: string } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const fetchOrders = async () => {
    if (!user) return;
    setIsLoading(true);

    try {
      // Get all order_items for this artist
      const { data: orderItems, error: itemsError } = await supabase
        .from("order_items")
        .select(`
          id,
          order_id,
          product_id,
          quantity,
          item_price,
          item_title,
          item_image_url,
          items:product_id (
            title,
            image_url
          )
        `)
        .eq("artist_id", user.id);

      if (itemsError) throw itemsError;
      if (!orderItems || orderItems.length === 0) {
        setOrders([]);
        setIsLoading(false);
        return;
      }

      // Get unique order IDs
      const orderIds = [...new Set(orderItems.map((i: any) => i.order_id))];

      // Fetch those orders
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("*")
        .in("id", orderIds)
        .order("created_at", { ascending: false });

      if (ordersError) throw ordersError;

      // Attach relevant order items to each order
      const enriched = (ordersData || []).map((order) => ({
        ...order,
        order_items: orderItems.filter((i: any) => i.order_id === order.id),
      }));

      setOrders(enriched);
    } catch (err: any) {
      toast({
        title: "Failed to load orders",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [user]);

  const resetShipping = () => {
    setShippingOrderId(null);
    setShippingStep("parcel");
    setParcel({ weight: "", length: "", width: "", height: "" });
    setRates([]);
    setSelectedRateId("");
    setLabelResult(null);
  };

  const handleGetRates = async (orderId: string) => {
    setIsLoadingRates(true);
    try {
      const { data, error } = await supabase.functions.invoke("get-shipping-rates", {
        body: {
          order_id: orderId,
          artist_id: user!.id,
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
      toast({ title: "Failed to fetch rates", description: err.message, variant: "destructive" });
    } finally {
      setIsLoadingRates(false);
    }
  };

  const handleBuyLabel = async (orderId: string) => {
    setIsUpdating(true);
    try {
      const { data, error } = await supabase.functions.invoke("buy-shipping-label", {
        body: { rate_object_id: selectedRateId, order_id: orderId },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setLabelResult(data);
      setShippingStep("label");
      fetchOrders();
    } catch (err: any) {
      toast({ title: "Failed to purchase label", description: err.message, variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleMarkCompleted = async (orderId: string) => {
    if (!confirm("Mark this order as completed?")) return;
    setIsUpdating(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({
          status: "completed",
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (error) throw error;
      toast({ title: "Order marked as completed!" });
      fetchOrders();
    } catch (err: any) {
      toast({
        title: "Failed to update order",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const filteredOrders = orders.filter(
    (o) => statusFilter === "all" || o.status === statusFilter
  );

  const counts = {
    all: orders.length,
    pending: orders.filter((o) => o.status === "pending").length,
    shipped: orders.filter((o) => o.status === "shipped").length,
    completed: orders.filter((o) => o.status === "completed").length,
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-4xl">

          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#4A90A4]">Orders</h1>
            <p className="text-gray-500 mt-1">
              Manage and fulfill orders for your items
            </p>
          </div>

          {/* Status filter tabs */}
          <div className="flex gap-2 flex-wrap mb-6">
            {(["all", "pending", "shipped", "completed"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors capitalize ${
                  statusFilter === status
                    ? "bg-[#4A90A4] text-white hover:bg-[#62A8BC]"
                    : "bg-white text-gray-600 border hover:bg-[#EEF5F8] hover:text-[#4A90A4] hover:border-[#4A90A4]"
                }`}
              >
                {status === "all" ? "All" : STATUS_CONFIG[status]?.label}
                {counts[status] > 0 && (
                  <span className={`ml-1.5 text-xs ${
                    statusFilter === status ? "text-white/70" : "text-gray-400"
                  }`}>
                    {counts[status]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Orders list */}
          {isLoading ? (
            <div className="flex justify-center items-center py-24">
              <Loader2 size={36} className="animate-spin text-[#4A90A4]" />
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm p-12 text-center">
              <Package size={48} className="mx-auto text-gray-300 mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                {orders.length === 0 ? "No orders yet" : "No orders in this category"}
              </h3>
              <p className="text-gray-500 max-w-md mx-auto">
                {orders.length === 0
                  ? "When customers purchase your items, orders will appear here. Make sure your listings are active and visible!"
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

                // Calculate this artist's portion of the order
                const artistTotal = order.order_items.reduce(
                  (sum, item) => sum + item.item_price * item.quantity,
                  0
                );

                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-lg shadow-sm overflow-hidden"
                  >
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
                          <span className="text-sm text-gray-400 font-mono">
                            #{order.id.slice(0, 8).toUpperCase()}
                          </span>
                          <span className="text-sm text-gray-400">
                            {formatDate(order.created_at)}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 mb-4">
                          <div className="flex -space-x-2">
                            {order.order_items.slice(0, 3).map((item) => {
                              const image = item.item_image_url || item.items?.image_url;
                              return (
                                <div key={item.id} className="w-16 h-16 rounded-lg bg-gray-100 overflow-hidden border-2 border-white flex-shrink-0">
                                  {image ? (
                                    <img src={image} alt={item.item_title || "Item"} className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Package size={24} className="text-gray-300" />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-sm text-gray-500 truncate max-w-[300px]">
                            {order.order_items.map((i) => i.item_title || i.items?.title || "Item").join(", ")}
                          </p>
                        </div>

                        <p className="text-base text-gray-600 mb-2">
                          {formatAddress(order.shipping_address)}
                        </p>

                        <div className="flex items-center gap-4">
                          <p className="text-base font-medium text-gray-800">
                            {order.order_items.length} item{order.order_items.length !== 1 ? "s" : ""}
                          </p>
                          <p className="text-base font-semibold text-[#4A90A4]">
                            {formatCents(artistTotal)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                        {isExpanded ? (
                          <ChevronUp size={24} className="text-gray-400" />
                        ) : (
                          <ChevronDown size={24} className="text-gray-400" />
                        )}
                      </div>
                    </div>

                    {/* Expanded order detail */}
                    {isExpanded && (
                      <div className="px-5 pb-5 border-t border-gray-100">

                        {/* Items */}
                        <div className="mt-4 mb-5 space-y-3">
                          {order.order_items.map((item) => {
                            const title = item.item_title || item.items?.title || "Item";
                            const image = item.item_image_url || item.items?.image_url;
                            return (
                              <div key={item.id} className="flex items-center gap-3">
                                <div className="w-14 h-14 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                                  {image ? (
                                    <img
                                      src={image}
                                      alt={title}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Package size={20} className="text-gray-300" />
                                    </div>
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-800 truncate">
                                    {title}
                                  </p>
                                  <p className="text-xs text-gray-500">
                                    Qty: {item.quantity} Ã— {formatCents(item.item_price)}
                                  </p>
                                </div>
                                <p className="text-sm font-semibold text-gray-700 flex-shrink-0">
                                  {formatCents(item.item_price * item.quantity)}
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        {/* Shipping address */}
                        <div className="bg-gray-50 rounded-lg p-4 mb-5">
                          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
                            Ship to
                          </p>
                          {(() => {
                            try {
                              const a = typeof order.shipping_address === "string"
                                ? JSON.parse(order.shipping_address)
                                : order.shipping_address;
                              return (
                                <div className="text-sm text-gray-700 space-y-0.5">
                                  <p className="font-medium">{a.name}</p>
                                  <p>{a.address}</p>
                                  <p>{a.city}, {a.state} {a.zipCode}</p>
                                  {a.email && <p className="text-gray-500">{a.email}</p>}
                                </div>
                              );
                            } catch {
                              return <p className="text-sm text-gray-500">Address unavailable</p>;
                            }
                          })()}
                        </div>

                        {/* Tracking number if shipped */}
                        {order.tracking_number && (
                          <div className="flex items-center gap-2 mb-5 p-3 bg-blue-50 rounded-lg border border-blue-100">
                            <Truck size={16} className="text-blue-600 flex-shrink-0" />
                            <div>
                              <p className="text-xs font-medium text-blue-700">Tracking number</p>
                              <p className="text-sm font-mono text-blue-800">{order.tracking_number}</p>
                            </div>
                          </div>
                        )}

                        {/* Shippo shipping flow */}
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
                                    <Input value={parcel.weight} onChange={(e) => setParcel(p => ({ ...p, weight: e.target.value }))} placeholder="e.g. 12" className="mt-1" />
                                  </div>
                                  <div>
                                    <Label className="text-xs text-gray-500">Length (in)</Label>
                                    <Input value={parcel.length} onChange={(e) => setParcel(p => ({ ...p, length: e.target.value }))} placeholder="e.g. 10" className="mt-1" />
                                  </div>
                                  <div>
                                    <Label className="text-xs text-gray-500">Width (in)</Label>
                                    <Input value={parcel.width} onChange={(e) => setParcel(p => ({ ...p, width: e.target.value }))} placeholder="e.g. 8" className="mt-1" />
                                  </div>
                                  <div>
                                    <Label className="text-xs text-gray-500">Height (in)</Label>
                                    <Input value={parcel.height} onChange={(e) => setParcel(p => ({ ...p, height: e.target.value }))} placeholder="e.g. 4" className="mt-1" />
                                  </div>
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
                                      key={rate.object_id}
                                      onClick={() => setSelectedRateId(rate.object_id)}
                                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                                        selectedRateId === rate.object_id
                                          ? "border-[#4A90A4] bg-[#EEF5F8]"
                                          : "border-gray-200 hover:border-gray-300 bg-white"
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
                                    className="flex-1 bg-[#4A90A4] hover:bg-[#62A8BC]"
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

                        {/* Action buttons */}
                        <div className="flex gap-2 flex-wrap">
                          {order.status === "pending" && (
                            <Button
                              className="bg-[#4A90A4] hover:bg-[#62A8BC]"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShippingOrderId(order.id);
                                setShippingStep("parcel");
                              }}
                            >
                              <Truck size={14} className="mr-2" />
                              Ship This Order
                            </Button>
                          )}
                          {order.status === "shipped" && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-green-300 text-green-700 hover:bg-green-50"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMarkCompleted(order.id);
                              }}
                              disabled={isUpdating}
                            >
                              <CheckCircle size={14} className="mr-2" />
                              Mark as Completed
                            </Button>
                          )}
                          {order.status === "completed" && (
                            <div className="flex items-center gap-2 text-green-600">
                              <CheckCircle size={16} />
                              <span className="text-sm font-medium">
                                Completed {order.shipped_at ? `· Shipped ${formatDate(order.shipped_at)}` : ""}
                              </span>
                            </div>
                          )}
                        </div>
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
