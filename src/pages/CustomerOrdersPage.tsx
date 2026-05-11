import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { supabase } from "@/lib/supabaseClient";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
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
  ShoppingBag,
} from "lucide-react";

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  item_price: number;
  item_title: string | null;
  item_image_url: string | null;
};

type Order = {
  id: string;
  status: string;
  total_amount: number;
  shipping_address: any;
  tracking_number: string | null;
  shipped_at: string | null;
  created_at: string;
  order_items: OrderItem[];
};

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; badge: string }> = {
  pending:   { label: "Pending",   icon: Clock,       badge: "bg-amber-50 text-amber-700 border-amber-200" },
  shipped:   { label: "Shipped",   icon: Truck,       badge: "bg-blue-50 text-blue-700 border-blue-200" },
  completed: { label: "Completed", icon: CheckCircle, badge: "bg-green-50 text-green-700 border-green-200" },
  cancelled: { label: "Cancelled", icon: AlertCircle, badge: "bg-red-50 text-red-700 border-red-200" },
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
  new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const formatCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const CustomerOrdersPage = () => {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (!user) return;
    fetchOrders();
  }, [user]);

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
      const { data: itemsData, error: itemsError } = await supabase
        .from("order_items")
        .select("id, order_id, product_id, quantity, item_price, item_title, item_image_url")
        .in("order_id", orderIds);

      if (itemsError) throw itemsError;

      const enriched = ordersData.map((order) => ({
        ...order,
        order_items: (itemsData || []).filter((i) => i.order_id === order.id),
      }));

      setOrders(enriched);
    } catch (err: any) {
      toast({ title: "Failed to load orders", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const filtered = statusFilter === "all"
    ? orders
    : orders.filter((o) => o.status?.toLowerCase().trim() === statusFilter);

  if (isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-neutral-200 flex items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-[#19747E]" />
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
          <h1 className="text-3xl font-bold text-[#19747E] mb-2">My Orders</h1>
          <p className="text-gray-500 mb-8">Track your purchases and view order details</p>

          {/* Filter tabs */}
          <div className="flex gap-2 mb-6 flex-wrap">
            {["all", "pending", "shipped", "completed", "cancelled"].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                  statusFilter === s
                    ? "bg-[#19747E] text-white border-[#19747E]"
                    : "bg-white text-gray-600 border-gray-200 hover:border-[#19747E]"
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
              <p className="text-gray-400 mb-6 text-sm">
                {statusFilter === "all"
                  ? "When you place an order, it'll show up here."
                  : "Try a different filter to see other orders."}
              </p>
              {statusFilter === "all" && (
                <Link
                  to="/categories"
                  className="inline-flex items-center gap-2 bg-[#19747E] text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-[#19747E]/90 transition-colors"
                >
                  Start Shopping
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((order) => {
                const cfg = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending;
                const StatusIcon = cfg.icon;
                const isExpanded = expandedId === order.id;
                const itemCount = order.order_items.reduce((sum, i) => sum + i.quantity, 0);

                return (
                  <div key={order.id} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                    {/* Order header */}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                      className="w-full text-left px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4 flex-wrap">
                        <Package className="h-5 w-5 text-[#19747E] shrink-0" />
                        <div>
                          <p className="font-medium text-gray-800 text-sm">
                            {formatDate(order.created_at)}
                          </p>
                          <p className="text-xs text-gray-400">
                            {itemCount} {itemCount === 1 ? "item" : "items"} · {formatCents(order.total_amount)}
                          </p>
                        </div>
                        <span className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border ${cfg.badge}`}>
                          <StatusIcon className="h-3 w-3" />
                          {cfg.label}
                        </span>
                      </div>
                      {isExpanded ? <ChevronUp className="h-4 w-4 text-gray-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />}
                    </button>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="border-t border-gray-100 px-6 py-5 space-y-5">
                        {/* Items */}
                        <div className="space-y-3">
                          {order.order_items.map((item) => (
                            <div key={item.id} className="flex items-center gap-3">
                              {item.item_image_url ? (
                                <img
                                  src={item.item_image_url}
                                  alt={item.item_title ?? ""}
                                  className="w-16 h-16 rounded-lg object-cover border border-gray-100 shrink-0"
                                />
                              ) : (
                                <div className="w-16 h-16 rounded-lg bg-gray-100 shrink-0 flex items-center justify-center">
                                  <Package className="h-5 w-5 text-gray-300" />
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">
                                  {item.item_title ?? "Item"}
                                </p>
                                <p className="text-xs text-gray-500">
                                  {formatCents(item.item_price)} each · Qty: {item.quantity}
                                </p>
                              </div>
                              <p className="text-sm font-semibold text-gray-800 shrink-0">
                                {formatCents(item.item_price * item.quantity)}
                              </p>
                            </div>
                          ))}
                        </div>

                        {/* Price breakdown */}
                        {(() => {
                          const itemsSubtotal = order.order_items.reduce(
                            (sum, i) => sum + i.item_price * i.quantity, 0
                          );
                          const shipping = order.total_amount - itemsSubtotal;
                          return (
                            <div className="bg-gray-50 rounded-lg px-4 py-3 space-y-2 text-sm">
                              <div className="flex justify-between text-gray-600">
                                <span>Subtotal</span>
                                <span>{formatCents(itemsSubtotal)}</span>
                              </div>
                              <div className="flex justify-between text-gray-600">
                                <span>Shipping</span>
                                <span>{shipping > 0 ? formatCents(shipping) : "Free"}</span>
                              </div>
                              <div className="flex justify-between text-gray-600">
                                <span>Sales tax</span>
                                <span>—</span>
                              </div>
                              <div className="flex justify-between font-semibold text-gray-800 border-t border-gray-200 pt-2">
                                <span>Order Total</span>
                                <span>{formatCents(order.total_amount)}</span>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Shipping address */}
                        <div className="text-sm text-gray-600 bg-gray-50 rounded-lg px-4 py-3">
                          <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Ship to</p>
                          {formatAddress(order.shipping_address)}
                        </div>

                        {/* Tracking */}
                        {order.tracking_number && (
                          <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 rounded-lg px-4 py-3">
                            <Truck className="h-4 w-4 shrink-0" />
                            <span>Tracking: <span className="font-medium">{order.tracking_number}</span></span>
                            {order.shipped_at && (
                              <span className="text-blue-500 ml-auto text-xs">Shipped {formatDate(order.shipped_at)}</span>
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

export default CustomerOrdersPage;
