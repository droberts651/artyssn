import { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, DollarSign, Clock, TrendingUp, ArrowRightLeft } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { fmt, FinancialsData, OwnerEntry, ExpenseEntry } from "@/hooks/useAdminData";
import { formatLongDate } from "@/lib/dateUtils";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";

type Props = {
  financialsData: FinancialsData | null;
  financialsLoading: boolean;
  fetchFinancials: () => void;
};

// ── Expense category options ────────────────────────────────────────────────

const EXPENSE_CATEGORIES = [
  { value: "hosting",      label: "Hosting" },
  { value: "database",     label: "Database" },
  { value: "shipping_api", label: "Shipping API" },
  { value: "email",        label: "Email" },
  { value: "ai_tools",     label: "AI / Tools" },
  { value: "legal",        label: "Legal" },
  { value: "banking",      label: "Banking" },
  { value: "domain",       label: "Domain" },
  { value: "other",        label: "Other" },
];

// ── OwnerEntrySection ───────────────────────────────────────────────────────

type OwnerEntrySectionProps = {
  title: string;
  entries: OwnerEntry[];
  table: "owner_contributions" | "owner_distributions";
  onRefresh: () => void;
  addLabel: string;
  emptyMessage: string;
};

const OwnerEntrySection = ({ title, entries, table, onRefresh, addLabel, emptyMessage }: OwnerEntrySectionProps) => {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    description: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const resetForm = () => setForm({ date: new Date().toISOString().slice(0, 10), amount: "", description: "", notes: "" });

  const handleAdd = async () => {
    if (!form.amount || !form.description.trim() || !form.date) return;
    const parsed = parseFloat(form.amount);
    if (isNaN(parsed) || parsed <= 0) return;
    setSaving(true);
    const { error } = await supabase.from(table).insert({
      date: form.date,
      amount_cents: Math.round(parsed * 100),
      description: form.description.trim(),
      notes: form.notes.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast({ title: "Failed to save entry", description: error.message, variant: "destructive" });
    } else {
      setAdding(false);
      resetForm();
      onRefresh();
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this entry?")) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) {
      toast({ title: "Failed to delete entry", description: error.message, variant: "destructive" });
    } else {
      onRefresh();
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden mb-4">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <p className="text-sm font-semibold text-gray-700">{title}</p>
        <button
          type="button"
          onClick={() => { setAdding(!adding); if (adding) resetForm(); }}
          className="text-xs text-[#4A90A4] hover:text-[#1A4A5C] font-medium transition-colors"
        >
          {adding ? "Cancel" : `+ ${addLabel}`}
        </button>
      </div>

      {adding && (
        <div className="px-5 py-4 bg-[#EEF5F8] border-b border-[#C2E0EA] grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-gray-500 block mb-1">Date</label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Amount ($)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={form.amount}
              onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-gray-500 block mb-1">Description</label>
            <input
              type="text"
              placeholder="e.g. Initial seed capital for development costs"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-gray-500 block mb-1">Notes <span className="text-gray-400">(optional)</span></label>
            <input
              type="text"
              placeholder="Any additional context"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div className="col-span-2 flex justify-end">
            <button
              type="button"
              onClick={handleAdd}
              disabled={saving || !form.amount || !form.description.trim()}
              className="text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-4 py-1.5 rounded-lg disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="text-center text-gray-400 py-8 text-sm">{emptyMessage}</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {["Date", "Description", "Amount", ""].map((h) => (
                <th key={h} className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-5 py-3 text-gray-500 text-xs whitespace-nowrap">{entry.date}</td>
                <td className="px-5 py-3 text-gray-700">
                  {entry.description}
                  {entry.notes && <span className="text-gray-400 text-xs ml-2">· {entry.notes}</span>}
                </td>
                <td className="px-5 py-3 font-semibold text-gray-800 whitespace-nowrap">{fmt(entry.amountCents)}</td>
                <td className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    className="text-xs text-gray-300 hover:text-red-400 transition-colors px-1"
                    aria-label="Delete entry"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

// ── ExpenseSection ──────────────────────────────────────────────────────────

type ExpenseSectionProps = {
  expenses: ExpenseEntry[];
  onRefresh: () => void;
};

const ExpenseSection = ({ expenses, onRefresh }: ExpenseSectionProps) => {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    category: "hosting",
    vendor: "",
    description: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const resetForm = () => setForm({
    date: new Date().toISOString().slice(0, 10),
    amount: "", category: "hosting", vendor: "", description: "", notes: "",
  });

  const handleAdd = async () => {
    if (!form.amount || !form.vendor.trim() || !form.description.trim() || !form.date) return;
    const parsed = parseFloat(form.amount);
    if (isNaN(parsed) || parsed <= 0) return;
    setSaving(true);
    const { error } = await supabase.from("platform_expenses").insert({
      date: form.date,
      amount_cents: Math.round(parsed * 100),
      category: form.category,
      vendor: form.vendor.trim(),
      description: form.description.trim(),
      notes: form.notes.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast({ title: "Failed to save expense", description: error.message, variant: "destructive" });
    } else {
      setAdding(false);
      resetForm();
      onRefresh();
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    const { error } = await supabase.from("platform_expenses").delete().eq("id", id);
    if (error) {
      toast({ title: "Failed to delete expense", description: error.message, variant: "destructive" });
    } else {
      onRefresh();
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <p className="text-sm font-semibold text-gray-700">Expense Log</p>
        <button
          type="button"
          onClick={() => { setAdding(!adding); if (adding) resetForm(); }}
          className="text-xs text-[#4A90A4] hover:text-[#1A4A5C] font-medium transition-colors"
        >
          {adding ? "Cancel" : "+ Log Expense"}
        </button>
      </div>

      {adding && (
        <div className="px-5 py-4 bg-[#EEF5F8] border-b border-[#C2E0EA] grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-gray-500 block mb-1">Date</label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Amount ($)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={form.amount}
              onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            >
              {EXPENSE_CATEGORIES.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Vendor</label>
            <input
              type="text"
              placeholder="e.g. Supabase, Vercel, EasyPost"
              value={form.vendor}
              onChange={(e) => setForm((p) => ({ ...p, vendor: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-gray-500 block mb-1">Description</label>
            <input
              type="text"
              placeholder="e.g. Monthly Pro plan — June 2026"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-gray-500 block mb-1">Notes <span className="text-gray-400">(optional)</span></label>
            <input
              type="text"
              placeholder="Any additional context"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
            />
          </div>
          <div className="col-span-2 flex justify-end">
            <button
              type="button"
              onClick={handleAdd}
              disabled={saving || !form.amount || !form.vendor.trim() || !form.description.trim()}
              className="text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-4 py-1.5 rounded-lg disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}

      {expenses.length === 0 ? (
        <p className="text-center text-gray-400 py-8 text-sm">No expenses logged yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {["Date", "Category", "Vendor", "Description", "Amount", ""].map((h) => (
                <th key={h} className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {expenses.map((exp) => {
              const catLabel = EXPENSE_CATEGORIES.find((c) => c.value === exp.category)?.label ?? exp.category;
              return (
                <tr key={exp.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 text-gray-500 text-xs whitespace-nowrap">{exp.date}</td>
                  <td className="px-5 py-3 text-gray-500 text-xs whitespace-nowrap">{catLabel}</td>
                  <td className="px-5 py-3 text-gray-700 font-medium whitespace-nowrap">{exp.vendor}</td>
                  <td className="px-5 py-3 text-gray-700">
                    {exp.description}
                    {exp.notes && <span className="text-gray-400 text-xs ml-2">· {exp.notes}</span>}
                  </td>
                  <td className="px-5 py-3 font-semibold text-gray-800 whitespace-nowrap">{fmt(exp.amountCents)}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(exp.id)}
                      className="text-xs text-gray-300 hover:text-red-400 transition-colors px-1"
                      aria-label="Delete expense"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};

// ── AdminFinancialsTab ──────────────────────────────────────────────────────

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

  const totalContributed   = financialsData.contributions.reduce((s, r) => s + r.amountCents, 0);
  const totalDistributed   = financialsData.distributions.reduce((s, r) => s + r.amountCents, 0);
  const capitalBalance     = financialsData.capitalAccountBalance;
  const netMargin          = financialsData.netPlatformMargin;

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
            { label: "Gross Revenue",   value: fmt(financialsData.grossRevenue),       note: "total customer payments" },
            { label: "Artyssn Revenue", value: fmt(financialsData.platformRevenue),    note: "actual platform fees" },
            { label: "Artist Payouts",  value: fmt(financialsData.artistPayoutsTotal), note: "paid or pending transfer" },
            { label: "Avg Order Value", value: fmt(avgOrderValue),                      note: `across ${financialsData.orderCount} orders` },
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

      {/* Section 4 — Owner Capital Account */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Owner Capital Account</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Running balance of what you've invested vs. recovered. You're not in profit territory until this reaches zero.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {[
            {
              label: "Total Contributed",
              value: fmt(totalContributed),
              note: `${financialsData.contributions.length} contribution${financialsData.contributions.length !== 1 ? "s" : ""}`,
              color: "border-l-blue-400",
              valueColor: "text-blue-700",
            },
            {
              label: "Total Distributed",
              value: fmt(totalDistributed),
              note: `${financialsData.distributions.length} distribution${financialsData.distributions.length !== 1 ? "s" : ""}`,
              color: "border-l-emerald-400",
              valueColor: "text-emerald-700",
            },
            {
              label: "Capital Account Balance",
              value: fmt(Math.abs(capitalBalance)),
              note: capitalBalance > 0
                ? "still to recover before profit"
                : capitalBalance < 0
                ? "recovered — you're in profit territory"
                : "fully recovered",
              color: capitalBalance > 0 ? "border-l-amber-400" : "border-l-[#4A90A4]",
              valueColor: capitalBalance > 0 ? "text-amber-700" : "text-[#1A4A5C]",
            },
          ].map(({ label, value, note, color, valueColor }) => (
            <div key={label} className={`bg-white rounded-xl border border-gray-100 border-l-4 ${color} p-5`}>
              <p className="text-sm font-medium text-gray-600 mb-2">{label}</p>
              <p className={`text-2xl font-bold mb-1 ${valueColor}`}>{value}</p>
              <p className="text-xs text-gray-500">{note}</p>
            </div>
          ))}
        </div>

        <OwnerEntrySection
          title="Contributions"
          entries={financialsData.contributions}
          table="owner_contributions"
          onRefresh={fetchFinancials}
          addLabel="Log Contribution"
          emptyMessage="No contributions logged yet."
        />

        <OwnerEntrySection
          title="Distributions"
          entries={financialsData.distributions}
          table="owner_distributions"
          onRefresh={fetchFinancials}
          addLabel="Log Distribution"
          emptyMessage="No distributions taken yet."
        />
      </div>

      {/* Section 5 — Platform Expenses & Margin */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Platform Expenses & Margin</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            What it costs to run Artyssn vs. what it earns. True margin = platform fees minus operating costs.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {[
            {
              label: "Platform Revenue",
              value: fmt(financialsData.platformRevenue),
              note: "actual fees earned from orders",
              color: "border-l-[#4A90A4]",
              valueColor: "text-[#1A4A5C]",
            },
            {
              label: "Operating Expenses",
              value: fmt(financialsData.totalExpenses),
              note: `${financialsData.expenses.length} expense${financialsData.expenses.length !== 1 ? "s" : ""} logged`,
              color: "border-l-red-300",
              valueColor: "text-red-700",
            },
            {
              label: "Net Margin",
              value: fmt(Math.abs(netMargin)),
              note: netMargin >= 0
                ? "platform is covering its costs"
                : "platform costs exceed revenue so far",
              color: netMargin >= 0 ? "border-l-emerald-400" : "border-l-amber-400",
              valueColor: netMargin >= 0 ? "text-emerald-700" : "text-amber-700",
            },
          ].map(({ label, value, note, color, valueColor }) => (
            <div key={label} className={`bg-white rounded-xl border border-gray-100 border-l-4 ${color} p-5`}>
              <p className="text-sm font-medium text-gray-600 mb-2">{label}</p>
              <p className={`text-2xl font-bold mb-1 ${valueColor}`}>{value}</p>
              <p className="text-xs text-gray-500">{note}</p>
            </div>
          ))}
        </div>

        <ExpenseSection
          expenses={financialsData.expenses}
          onRefresh={fetchFinancials}
        />
      </div>

    </div>
  );
};

export default AdminFinancialsTab;
