import { ChevronDown } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { Order, STATUS_BADGE, ORDER_STATUSES, fmt } from "@/hooks/useAdminData";

type Props = {
  filteredOrders: Order[];
  orderFilter: string;
  setOrderFilter: (f: string) => void;
  updatingOrderId: string | null;
  onUpdateStatus: (id: string, status: string) => void;
};

const AdminOrdersTab = ({ filteredOrders, orderFilter, setOrderFilter, updatingOrderId, onUpdateStatus }: Props) => (
  <div>
    <div className="flex gap-2 mb-5 flex-wrap">
      {["all", ...ORDER_STATUSES].map((s) => (
        <button
          key={s}
          onClick={() => setOrderFilter(s)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
            orderFilter === s
              ? "bg-[#4A90A4] text-white border-[#4A90A4]"
              : "bg-white text-gray-600 border-gray-200 hover:border-[#4A90A4]"
          }`}
        >
          {s.charAt(0).toUpperCase() + s.slice(1)}
        </button>
      ))}
    </div>

    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
      {filteredOrders.length === 0 ? (
        <p className="text-center text-gray-600 py-16 text-sm">No orders match this filter.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {["Date", "Customer", "Total", "Status", "Tracking", "Actions"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filteredOrders.map((order) => (
              <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(order.created_at)}</td>
                <td className="px-4 py-3 text-gray-800 font-medium">
                  {order.customer_name || <span className="text-gray-600 font-mono text-xs">{order.user_id.slice(0, 8)}…</span>}
                </td>
                <td className="px-4 py-3 text-gray-800 font-semibold">{fmt(order.total_amount)}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE[order.status] || STATUS_BADGE.pending}`}>
                    {order.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500 font-mono text-xs">{order.tracking_number || "—"}</td>
                <td className="px-4 py-3">
                  <div className="relative inline-block">
                    <select
                      value={order.status}
                      disabled={updatingOrderId === order.id}
                      onChange={(e) => onUpdateStatus(order.id, e.target.value)}
                      className="text-xs border border-gray-200 rounded-md px-2 py-1 pr-6 bg-white text-gray-600 appearance-none cursor-pointer hover:border-[#4A90A4] transition-colors disabled:opacity-50"
                    >
                      {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <ChevronDown className="h-3 w-3 text-gray-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </div>
);

export default AdminOrdersTab;
