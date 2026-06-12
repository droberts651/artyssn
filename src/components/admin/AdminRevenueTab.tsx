import { Stats, Order, fmt } from "@/hooks/useAdminData";

type Props = {
  stats: Stats;
  orders: Order[];
  monthlyRevenue: [string, number][];
};

const AdminRevenueTab = ({ stats, orders, monthlyRevenue }: Props) => (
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
          <p className="text-xs text-gray-400 mt-1">{note}</p>
        </div>
      ))}
    </div>

    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100">
        <p className="text-sm font-semibold text-gray-700">Monthly Breakdown</p>
      </div>
      {monthlyRevenue.length === 0 ? (
        <p className="text-center text-gray-400 py-16 text-sm">No revenue data yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {["Month", "Orders", "Gross", "Artyssn Fee", "Artist Payout"].map((h) => (
                <th key={h} className="text-left px-5 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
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
              return (
                <tr key={month} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 font-medium text-gray-800">{month}</td>
                  <td className="px-5 py-3 text-gray-600">{monthOrders.length}</td>
                  <td className="px-5 py-3 font-semibold text-gray-800">{fmt(total)}</td>
                  <td className="px-5 py-3 text-gray-600">{fmt(Math.round(total * 0.15))}</td>
                  <td className="px-5 py-3 text-gray-600">{fmt(Math.round(total * 0.85))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  </div>
);

export default AdminRevenueTab;
