import { useEffect } from "react";
import { AlertCircle, AlertTriangle, DollarSign, Clock, TrendingUp, ArrowRightLeft } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { fmt, FinancialsData } from "@/hooks/useAdminData";
import { formatLongDate } from "@/lib/dateUtils";

type Props = {
  financialsData: FinancialsData | null;
  financialsLoading: boolean;
  fetchFinancials: () => void;
};

const AdminFinancialsTab = ({ financialsData, financialsLoading, fetchFinancials }: Props) => {
  useEffect(() => {
    if (!financialsData) fetchFinancials();
  }, []);

  if (financialsLoading || !financialsData) {
    return (
      <div className="flex justify-center items-center py-24">
        <LoadingSpinner />
      </div>
    );
  }

  const avgOrderValue = financialsData.orderCount > 0
    ? Math.round(financialsData.grossRevenue / financialsData.orderCount)
    : 0;

  const cashCards = [
    {
      label: "Owed to Artists",
      value: fmt(financialsData.pendingArtistPayouts),
      subtext: "In Artyssn's account, pending transfer to artists",
      icon: AlertCircle,
      color: "border-l-amber-400",
      iconBg: "bg-amber-50",
      iconColor: "text-amber-600",
      valueColor: "text-amber-700",
    },
    {
      label: "Ready to Pay Out",
      value: fmt(financialsData.eligibleNow),
      subtext: "Past 7-day window — next cron run will transfer these",
      icon: Clock,
      color: "border-l-orange-400",
      iconBg: "bg-orange-50",
      iconColor: "text-orange-600",
      valueColor: "text-orange-700",
    },
    {
      label: "Artyssn Earned",
      value: fmt(financialsData.artyssnEarned),
      subtext: "Actual platform fees across all non-cancelled orders",
      icon: TrendingUp,
      color: "border-l-[#4A90A4]",
      iconBg: "bg-[#EEF5F8]",
      iconColor: "text-[#4A90A4]",
      valueColor: "text-[#1A4A5C]",
    },
    {
      label: "Float in Transit",
      value: fmt(financialsData.floatInTransit),
      subtext: `${financialsData.floatOrderCount} order${financialsData.floatOrderCount !== 1 ? "s" : ""} paid by customers, not yet shipped`,
      icon: ArrowRightLeft,
      color: "border-l-gray-300",
      iconBg: "bg-gray-50",
      iconColor: "text-gray-500",
      valueColor: "text-gray-700",
    },
  ];

  return (
    <div className="space-y-8">

      {/* Section 1 — Cash Position */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Current Cash Position</h2>
          <p className="text-sm text-gray-500 mt-0.5">Real-time view of money in the system and what it's earmarked for</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {cashCards.map(({ label, value, subtext, icon: Icon, color, iconBg, iconColor, valueColor }) => (
            <div key={label} className={`bg-white rounded-xl border border-gray-100 border-l-4 ${color} p-5`}>
              <div className="flex items-start justify-between mb-3">
                <p className="text-sm font-medium text-gray-600">{label}</p>
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${iconBg}`}>
                  <Icon className={`h-4 w-4 ${iconColor}`} />
                </div>
              </div>
              <p className={`text-2xl font-bold mb-1.5 ${valueColor}`}>{value}</p>
              <p className="text-xs text-gray-500 leading-snug">{subtext}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2 — Accurate Historical Revenue */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Revenue — Actual Transaction Data</h2>
          <p className="text-sm text-gray-500 mt-0.5">From the transactions table — reflects real per-order fee splits, not an approximation</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Gross Revenue",     value: fmt(financialsData.grossRevenue),        note: "total customer payments" },
            { label: "Artyssn Revenue",   value: fmt(financialsData.platformRevenue),     note: "actual platform fees" },
            { label: "Artist Payouts",    value: fmt(financialsData.artistPayoutsTotal),  note: "paid or pending transfer" },
            { label: "Avg Order Value",   value: fmt(avgOrderValue),                       note: `across ${financialsData.orderCount} orders` },
          ].map(({ label, value, note }) => (
            <div key={label} className="bg-white rounded-xl border border-gray-100 p-5">
              <p className="text-sm font-medium text-gray-500 mb-2">{label}</p>
              <p className="text-2xl font-bold text-gray-800">{value}</p>
              <p className="text-xs text-gray-500 mt-1">{note}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-700">Monthly Breakdown</p>
          </div>
          {financialsData.monthlyBreakdown.length === 0 ? (
            <p className="text-center text-gray-500 py-12 text-sm">No transaction data yet.</p>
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
                {financialsData.monthlyBreakdown.map(({ month, gross, platformFee, artistPayout, orderCount: count }) => (
                  <tr key={month} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3 font-medium text-gray-800">{month}</td>
                    <td className="px-5 py-3 text-gray-600">{count}</td>
                    <td className="px-5 py-3 font-semibold text-gray-800">{fmt(gross)}</td>
                    <td className="px-5 py-3 text-gray-600">{fmt(platformFee)}</td>
                    <td className="px-5 py-3 text-gray-600">{fmt(artistPayout)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Section 3 — Payout History */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Payout History</h2>
          <p className="text-sm text-gray-500 mt-0.5">Orders where artist payout has been transferred — confirms the cron job is running and math checks out</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          {financialsData.recentPayouts.length === 0 ? (
            <p className="text-center text-gray-500 py-12 text-sm">No payouts completed yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {["Order", "Delivered", "Total Paid", "Label Cost", "Artyssn Fee", "Artist Payout", "Paid Out On"].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {financialsData.recentPayouts.map((p) => (
                  <tr key={p.orderId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-xs text-gray-500">
                      {p.orderId.slice(0, 8)}…
                      {p.selfAttestedAt && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded-full border border-amber-400 text-amber-700 ml-1">
                          <AlertTriangle size={10} />
                          Self-attested · {p.selfAttestedTracking}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 text-xs">{p.deliveredAt ? formatLongDate(p.deliveredAt) : "—"}</td>
                    <td className="px-4 py-2.5 font-medium text-gray-800">{fmt(p.totalAmount)}</td>
                    <td className="px-4 py-2.5 text-gray-600">{fmt(p.labelCostCents)}</td>
                    <td className="px-4 py-2.5 text-gray-600">{fmt(p.platformFee)}</td>
                    <td className="px-4 py-2.5 font-medium text-[#1A4A5C]">{fmt(p.artistPayout)}</td>
                    <td className="px-4 py-2.5 text-gray-600 text-xs">{formatLongDate(p.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Section 4 — Expenses (placeholder) */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Expenses</h2>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 border-dashed p-8 text-center">
          <DollarSign className="h-8 w-8 text-gray-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-gray-600 mb-1">Manual expense tracking coming soon</p>
          <p className="text-xs text-gray-400 max-w-sm mx-auto">
            Currently track hosting, Supabase, EasyPost API, and other costs externally. This section will let you log expenses against revenue to see true platform margin.
          </p>
        </div>
      </div>

    </div>
  );
};

export default AdminFinancialsTab;
