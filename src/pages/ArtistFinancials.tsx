import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { useConnectStripe } from "@/hooks/useConnectStripe";
import {
  DollarSign, TrendingUp, ShoppingBag, Package,
  ArrowLeft, BarChart2, CheckCircle2, CreditCard, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type SaleItem = {
  order_id: string;
  product_id: string;
  item_title: string;
  item_price: number;
  quantity: number;
  order_status: string;
  order_date: string;
};

const PAID_STATUSES = ["paid", "processing", "shipped", "completed", "delivered"];

const fmtMoney = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

const monthKey = (date: string) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return new Date(Number(y), Number(m) - 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
};

const last6MonthKeys = () => {
  const keys: string[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
};

const ArtistFinancials = () => {
  const { user } = useAuthStore();
  const [isLoading, setIsLoading] = useState(true);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const { payoutEnabled, isConnectingStripe, isDisconnectingStripe, handleConnectStripe, handleDisconnectStripe } = useConnectStripe();
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);

  const onDisconnect = useCallback(async () => {
    await handleDisconnectStripe();
    setConfirmingDisconnect(false);
  }, [handleDisconnectStripe]);

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;
      setIsLoading(true);

      try {
        const { data: orderItems, error: itemsError } = await supabase
          .from("order_items")
          .select("order_id, product_id, quantity, item_price, item_title")
          .eq("artist_id", user.id);

        if (itemsError) throw itemsError;
        if (!orderItems || orderItems.length === 0) {
          setSaleItems([]);
          setIsLoading(false);
          return;
        }

        const orderIds = [...new Set(orderItems.map((i) => i.order_id))];

        const { data: orders, error: ordersError } = await supabase
          .from("orders")
          .select("id, status, created_at")
          .in("id", orderIds)
          .in("status", PAID_STATUSES);

        if (ordersError) throw ordersError;

        const orderMap = new Map(
          (orders || []).map((o) => [o.id, { status: o.status, created_at: o.created_at }])
        );

        const enriched: SaleItem[] = orderItems
          .filter((i) => orderMap.has(i.order_id))
          .map((i) => ({
            order_id: i.order_id,
            product_id: i.product_id,
            item_title: i.item_title || "Unknown item",
            item_price: Number(i.item_price),
            quantity: Number(i.quantity),
            order_status: orderMap.get(i.order_id)!.status,
            order_date: orderMap.get(i.order_id)!.created_at,
          }));

        setSaleItems(enriched);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [user?.id]);

  // Revenue per item row = item_price * quantity / 100 (item_price stored in cents)
  const revenue = (item: SaleItem) => (item.item_price * item.quantity) / 100;

  const totalRevenue = saleItems.reduce((sum, i) => sum + revenue(i), 0);

  const now = new Date();
  const thisMonthKey = monthKey(now.toISOString());
  const lastMonthKey = monthKey(
    new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString()
  );

  const thisMonthRevenue = saleItems
    .filter((i) => monthKey(i.order_date) === thisMonthKey)
    .reduce((sum, i) => sum + revenue(i), 0);

  const lastMonthRevenue = saleItems
    .filter((i) => monthKey(i.order_date) === lastMonthKey)
    .reduce((sum, i) => sum + revenue(i), 0);

  const uniqueOrders = new Set(saleItems.map((i) => i.order_id)).size;
  const avgOrderValue = uniqueOrders > 0 ? totalRevenue / uniqueOrders : 0;

  // Monthly breakdown for last 6 months
  const monthKeys = last6MonthKeys();
  const monthlyRevenue = monthKeys.map((key) => ({
    key,
    label: monthLabel(key),
    revenue: saleItems
      .filter((i) => monthKey(i.order_date) === key)
      .reduce((sum, i) => sum + revenue(i), 0),
  }));
  const maxMonthly = Math.max(...monthlyRevenue.map((m) => m.revenue), 1);

  // Top items by revenue
  const itemMap = new Map<string, { title: string; revenue: number; units: number }>();
  saleItems.forEach((i) => {
    const key = i.product_id;
    const existing = itemMap.get(key) || { title: i.item_title, revenue: 0, units: 0 };
    itemMap.set(key, {
      title: i.item_title,
      revenue: existing.revenue + revenue(i),
      units: existing.units + i.quantity,
    });
  });
  const topItems = Array.from(itemMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // Recent transactions grouped by order
  const orderRevMap = new Map<string, { date: string; revenue: number; units: number; titles: string[] }>();
  saleItems.forEach((i) => {
    const existing = orderRevMap.get(i.order_id) || { date: i.order_date, revenue: 0, units: 0, titles: [] };
    const titles = existing.titles.includes(i.item_title) ? existing.titles : [...existing.titles, i.item_title];
    orderRevMap.set(i.order_id, {
      date: i.order_date,
      revenue: existing.revenue + revenue(i),
      units: existing.units + i.quantity,
      titles,
    });
  });
  const recentOrders = Array.from(orderRevMap.entries())
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">

          {/* Header */}
          <div className="flex items-center gap-4 mb-8">
            <Button variant="ghost" size="sm" asChild className="text-gray-700 hover:text-[#1A4A5C]">
              <Link to="/artist/dashboard"><ArrowLeft size={16} className="mr-1" /> Dashboard</Link>
            </Button>
          </div>
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#1A4A5C]">Financials</h1>
            <p className="text-gray-700 mt-1">Revenue from paid and completed orders</p>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-24">
              <LoadingSpinner />
            </div>
          ) : (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <div className="bg-white rounded-lg shadow-sm p-5">
                  <div className="w-10 h-10 bg-[#C2E0EA] rounded-full flex items-center justify-center mb-3">
                    <DollarSign size={18} className="text-[#4A90A4]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1A4A5C]">{fmtMoney(totalRevenue)}</p>
                  <p className="text-sm text-gray-500 mt-0.5">Total Revenue</p>
                </div>

                <div className="bg-white rounded-lg shadow-sm p-5">
                  <div className="w-10 h-10 bg-[#C2E0EA] rounded-full flex items-center justify-center mb-3">
                    <TrendingUp size={18} className="text-[#4A90A4]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1A4A5C]">{fmtMoney(thisMonthRevenue)}</p>
                  <p className="text-sm text-gray-500 mt-0.5">This Month</p>
                  {lastMonthRevenue > 0 && (
                    <p className={`text-xs mt-1 font-medium ${thisMonthRevenue >= lastMonthRevenue ? "text-[#4A90A4]" : "text-gray-600"}`}>
                      {thisMonthRevenue >= lastMonthRevenue ? "▲" : "▼"}{" "}
                      {Math.abs(((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100).toFixed(0)}% vs last month
                    </p>
                  )}
                </div>

                <div className="bg-white rounded-lg shadow-sm p-5">
                  <div className="w-10 h-10 bg-[#C2E0EA] rounded-full flex items-center justify-center mb-3">
                    <BarChart2 size={18} className="text-[#4A90A4]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1A4A5C]">{fmtMoney(lastMonthRevenue)}</p>
                  <p className="text-sm text-gray-500 mt-0.5">Last Month</p>
                </div>

                <div className="bg-white rounded-lg shadow-sm p-5">
                  <div className="w-10 h-10 bg-[#C2E0EA] rounded-full flex items-center justify-center mb-3">
                    <ShoppingBag size={18} className="text-[#4A90A4]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1A4A5C]">{fmtMoney(avgOrderValue)}</p>
                  <p className="text-sm text-gray-500 mt-0.5">Avg Order Value</p>
                  <p className="text-xs text-gray-600 mt-0.5">{uniqueOrders} order{uniqueOrders !== 1 ? "s" : ""}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">

                  {/* Monthly Revenue Chart */}
                  <div className="bg-white rounded-lg shadow-sm p-6">
                    <h2 className="text-[1.7rem] font-semibold text-[#4A90A4] mb-6">Monthly Revenue</h2>
                    {totalRevenue === 0 ? (
                      <p className="text-gray-600 text-sm py-6 text-center">No revenue data yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {monthlyRevenue.map((m) => (
                          <div key={m.key} className="flex items-center gap-4">
                            <span className="text-sm text-gray-500 w-20 flex-shrink-0">{m.label}</span>
                            <div className="flex-1 bg-[#EEF5F8] rounded-full h-6 overflow-hidden">
                              <div
                                className="h-full bg-[#4A90A4] rounded-full transition-all duration-500"
                                style={{ width: `${(m.revenue / maxMonthly) * 100}%` }}
                              />
                            </div>
                            <span className="text-sm font-semibold text-[#1A4A5C] w-20 text-right flex-shrink-0">
                              {m.revenue > 0 ? fmtMoney(m.revenue) : "—"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Transactions */}
                  <div className="bg-white rounded-lg shadow-sm p-6">
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-[1.7rem] font-semibold text-[#4A90A4]">Recent Transactions</h2>
                      <Button variant="ghost" size="sm" asChild>
                        <Link to="/artist/orders" className="text-[#4A90A4] flex items-center gap-1 text-sm">
                          View Orders
                        </Link>
                      </Button>
                    </div>
                    {recentOrders.length === 0 ? (
                      <p className="text-gray-600 text-sm text-center py-6">No transactions yet.</p>
                    ) : (
                      <div className="divide-y divide-gray-50">
                        {recentOrders.map((order) => (
                          <div key={order.id} className="flex items-center justify-between py-3">
                            <div className="flex-1 min-w-0 mr-4">
                              <p className="text-sm font-medium text-gray-800">
                                Order #{order.id.slice(0, 8).toUpperCase()}
                              </p>
                              <p className="text-xs text-gray-500 mt-0.5 truncate">
                                {order.titles.join(", ")}
                              </p>
                              <p className="text-xs text-gray-600 mt-0.5">
                                {new Date(order.date).toLocaleDateString("en-US", {
                                  month: "short", day: "numeric", year: "numeric",
                                })} · {order.units} item{order.units !== 1 ? "s" : ""}
                              </p>
                            </div>
                            <p className="font-semibold text-[#1A4A5C] flex-shrink-0">{fmtMoney(order.revenue)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>

                {/* Right Column */}
                <div className="space-y-8">

                  {/* Top Items */}
                  <div className="bg-white rounded-lg shadow-sm p-6">
                    <h2 className="text-[1.7rem] font-semibold text-[#4A90A4] mb-6">Top Items</h2>
                    {topItems.length === 0 ? (
                      <p className="text-gray-600 text-sm text-center py-6">No sales data yet.</p>
                    ) : (
                      <div className="space-y-4">
                        {topItems.map((item, i) => (
                          <div key={i} className="flex items-start gap-3">
                            <div className="w-6 h-6 rounded-full bg-[#C2E0EA] flex items-center justify-center flex-shrink-0 mt-0.5">
                              <span className="text-xs font-bold text-[#1A4A5C]">{i + 1}</span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{item.title}</p>
                              <p className="text-xs text-gray-600 mt-0.5">{item.units} unit{item.units !== 1 ? "s" : ""} sold</p>
                            </div>
                            <p className="text-sm font-semibold text-[#1A4A5C] flex-shrink-0">{fmtMoney(item.revenue)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Payouts */}
                  <div className="bg-[#1A4A5C] rounded-lg shadow-sm p-6 text-white">
                    <h2 className="text-lg font-semibold mb-2">Payouts</h2>
                    {payoutEnabled ? (
                      <div className="mb-4">
                        <div className="flex items-center gap-2 text-sm text-white/90 mb-3">
                          <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                          Your Stripe account is connected
                        </div>
                        {confirmingDisconnect ? (
                          <div className="bg-white/10 rounded-lg p-3">
                            <p className="text-xs text-white/80 mb-2">
                              This removes the Stripe link from your account. You'll need to reconnect before receiving payouts.
                            </p>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="flex-1 bg-red-500 hover:bg-red-600 text-white text-xs"
                                onClick={onDisconnect}
                                disabled={isDisconnectingStripe}
                              >
                                {isDisconnectingStripe ? <Loader2 size={12} className="animate-spin" /> : "Yes, disconnect"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="flex-1 text-white/70 hover:text-white hover:bg-white/10 text-xs"
                                onClick={() => setConfirmingDisconnect(false)}
                                disabled={isDisconnectingStripe}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmingDisconnect(true)}
                            className="text-xs text-white/40 hover:text-white/70 transition-colors underline underline-offset-2"
                          >
                            Disconnect Stripe
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-white/70 leading-relaxed mb-4">
                          Connect a Stripe account to receive direct payouts from your sales.
                        </p>
                        <Button
                          size="sm"
                          className="bg-amber-500 hover:bg-amber-600 text-white w-full mb-4"
                          onClick={handleConnectStripe}
                          disabled={isConnectingStripe}
                        >
                          {isConnectingStripe
                            ? <><Loader2 size={14} className="animate-spin mr-1.5" /> Connecting…</>
                            : <><CreditCard size={14} className="mr-1.5" /> Connect Stripe</>}
                        </Button>
                      </>
                    )}
                    <div className="bg-white/10 rounded-lg px-4 py-3 text-center">
                      <p className="text-xs text-white/70 uppercase tracking-wider mb-1">Lifetime Earnings</p>
                      <p className="text-2xl font-bold">{fmtMoney(totalRevenue)}</p>
                    </div>
                  </div>

                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistFinancials;
