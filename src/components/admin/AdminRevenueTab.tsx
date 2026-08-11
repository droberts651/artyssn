import { useState, Fragment } from "react";
import { ChevronDown, ChevronRight, ArrowUp, ArrowDown, ChevronsUpDown } from "lucide-react";
import { Stats, Order, STATUS_BADGE, fmt } from "@/hooks/useAdminData";
import { formatDate } from "@/lib/dateUtils";

type Props = {
  stats: Stats;
  orders: Order[];
  monthlyRevenue: [string, number][];
  orderArtistsMap: Record<string, { artistId: string; fullName: string | null; storeName: string | null }[]>;
};

type OrderSortField = "date" | "customer" | "shop" | "artist" | "total" | "status";
const ORDER_SORT_COLS: { label: string; field: OrderSortField }[] = [
  { label: "Date",     field: "date" },
  { label: "Customer", field: "customer" },
  { label: "Shop",     field: "shop" },
  { label: "Artist",   field: "artist" },
  { label: "Total",    field: "total" },
  { label: "Status",   field: "status" },
];

const AdminRevenueTab = ({ stats, orders, monthlyRevenue, orderArtistsMap }: Props) => {
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [orderSort, setOrderSort] = useState<{ field: OrderSortField; dir: "asc" | "desc" }>({ field: "date", dir: "desc" });

  const toggleOrderSort = (field: OrderSortField) => {
    setOrderSort((prev) =>
      prev.field === field
        ? { field, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { field, dir: field === "date" || field === "total" ? "desc" : "asc" }
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {[
          { label: "Gross Revenue",        value: fmt(stats.totalRevenueCents),                        note: "non-cancelled orders" },
          { label: "Artyssn Fees (15%)",   value: fmt(Math.round(stats.totalRevenueCents * 0.15)),     note: "platform fee" },
          { label: "Artist Payouts (85%)", value: fmt(Math.round(stats.totalRevenueCents * 0.85)),     note: "paid to artists" },
        ].map(({ label, value, note }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 p-6">
            <p className="text-sm font-medium text-gray-500 mb-2">{label}</p>
            <p className="text-3xl font-bold text-gray-800">{value}</p>
            <p className="text-xs text-gray-600 mt-1">{note}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <p className="text-sm font-semibold text-gray-700">Monthly Breakdown</p>
        </div>
        {monthlyRevenue.length === 0 ? (
          <p className="text-center text-gray-600 py-16 text-sm">No revenue data yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Month", "Orders", "Gross", "Artyssn Fee", "Artist Payout"].map((h) => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {monthlyRevenue.map(([month, total]) => {
                const monthOrders = orders.filter((o) => {
                  const d = new Date(o.created_at);
                  const key = d.toLocaleString("default", { month: "long", year: "numeric" });
                  return key === month && o.status !== "cancelled";
                });
                const isOpen = expandedMonth === month;
                return (
                  <Fragment key={month}>
                    <tr
                      onClick={() => setExpandedMonth(isOpen ? null : month)}
                      className="hover:bg-gray-50 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3 font-medium text-gray-800">
                        <span className="inline-flex items-center gap-1.5">
                          {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-gray-400" /> : <ChevronRight className="h-3.5 w-3.5 text-gray-400" />}
                          {month}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-gray-600">{monthOrders.length}</td>
                      <td className="px-5 py-3 font-semibold text-gray-800">{fmt(total)}</td>
                      <td className="px-5 py-3 text-gray-600">{fmt(Math.round(total * 0.15))}</td>
                      <td className="px-5 py-3 text-gray-600">{fmt(Math.round(total * 0.85))}</td>
                    </tr>
                    {isOpen && (
                      <tr key={`${month}-detail`}>
                        <td colSpan={5} className="bg-gray-50 px-5 py-4">
                          {monthOrders.length === 0 ? (
                            <p className="text-xs text-gray-600 py-2">No orders this month.</p>
                          ) : (
                            <table className="w-full text-xs bg-white rounded-lg border border-gray-100 overflow-hidden">
                              <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                  {ORDER_SORT_COLS.map(({ label, field }) => (
                                    <th
                                      key={field}
                                      onClick={() => toggleOrderSort(field)}
                                      className="text-left px-3 py-2 font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                                    >
                                      <span className="inline-flex items-center gap-1">
                                        {label}
                                        {orderSort.field === field
                                          ? orderSort.dir === "asc"
                                            ? <ArrowUp className="h-2.5 w-2.5 text-[#4A90A4]" />
                                            : <ArrowDown className="h-2.5 w-2.5 text-[#4A90A4]" />
                                          : <ChevronsUpDown className="h-2.5 w-2.5 text-gray-300" />
                                        }
                                      </span>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-50">
                                {[...monthOrders]
                                  .sort((a, b) => {
                                    const sign = orderSort.dir === "asc" ? 1 : -1;
                                    const sellersA = orderArtistsMap[a.id] || [];
                                    const sellersB = orderArtistsMap[b.id] || [];
                                    switch (orderSort.field) {
                                      case "total":
                                        return sign * (a.total_amount - b.total_amount);
                                      case "customer":
                                        return sign * (a.customer_name || "").localeCompare(b.customer_name || "");
                                      case "shop":
                                        return sign * (sellersA.map((s) => s.storeName).filter(Boolean).join(", "))
                                          .localeCompare(sellersB.map((s) => s.storeName).filter(Boolean).join(", "));
                                      case "artist":
                                        return sign * (sellersA.map((s) => s.fullName).filter(Boolean).join(", "))
                                          .localeCompare(sellersB.map((s) => s.fullName).filter(Boolean).join(", "));
                                      case "status":
                                        return sign * a.status.localeCompare(b.status);
                                      default:
                                        return sign * (new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
                                    }
                                  })
                                  .map((order) => {
                                    const sellers = orderArtistsMap[order.id] || [];
                                    return (
                                      <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{formatDate(order.created_at)}</td>
                                        <td className="px-3 py-2 text-gray-800 font-medium">
                                          {order.customer_name || <span className="text-gray-600 font-mono">{order.user_id.slice(0, 8)}…</span>}
                                        </td>
                                        <td className="px-3 py-2 text-gray-600">
                                          {sellers.map((s) => s.storeName).filter(Boolean).join(", ") || "—"}
                                        </td>
                                        <td className="px-3 py-2 text-gray-600">
                                          {sellers.map((s) => s.fullName).filter(Boolean).join(", ") || "—"}
                                        </td>
                                        <td className="px-3 py-2 text-gray-800 font-semibold">{fmt(order.total_amount)}</td>
                                        <td className="px-3 py-2">
                                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full font-medium border ${STATUS_BADGE[order.status] || STATUS_BADGE.pending}`}>
                                            {order.status}
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default AdminRevenueTab;
