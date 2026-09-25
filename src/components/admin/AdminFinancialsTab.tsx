import { useEffect, useState } from "react";
import { AlertCircle, Clock, TrendingUp, ArrowRightLeft, Download, Loader2 } from "lucide-react";
import JSZip from "jszip";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { fmt, FinancialsData, OwnerEntry, ExpenseEntry } from "@/hooks/useAdminData";
import { formatLongDate } from "@/lib/dateUtils";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

// ── CSV helpers ─────────────────────────────────────────────────────────────

const fmtCsv = (cents: number) => (cents / 100).toFixed(2);

const toCsv = (rows: (string | number)[][]): string =>
  rows.map(row =>
    row.map(cell => {
      const s = String(cell);
      return s.includes(",") || s.includes('"') || s.includes("\n")
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    }).join(",")
  ).join("\n");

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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ date: "", amount: "", description: "", notes: "" });
  const [movingEntry, setMovingEntry] = useState<OwnerEntry | null>(null);
  const [moveForm, setMoveForm] = useState({ category: "hosting", vendor: "" });
  const [moving, setMoving] = useState(false);

  const startMove = (entry: OwnerEntry) => {
    setMovingEntry(entry);
    setMoveForm({ category: "hosting", vendor: "" });
    setEditingId(null);
    setAdding(false);
  };

  const handleMoveToExpense = async () => {
    if (!movingEntry || !moveForm.vendor.trim()) return;
    setMoving(true);
    try {
      // Insert the expense first, delete the contribution only after that
      // succeeds — if the delete fails, worst case it's briefly logged in
      // both places (safe, visible, fixable), not silently lost entirely.
      const { error: insertError } = await supabase.from("platform_expenses").insert({
        date: movingEntry.date,
        amount_cents: movingEntry.amountCents,
        category: moveForm.category,
        vendor: moveForm.vendor.trim(),
        description: movingEntry.description,
        notes: movingEntry.notes,
      });
      if (insertError) throw insertError;

      const { error: deleteError } = await supabase.from(table).delete().eq("id", movingEntry.id);
      if (deleteError) throw deleteError;

      toast({ title: "Moved to expenses" });
      setMovingEntry(null);
      onRefresh();
    } catch (err) {
      toast({ title: "Failed to move entry", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setMoving(false);
    }
  };

  const resetForm = () => setForm({ date: new Date().toISOString().slice(0, 10), amount: "", description: "", notes: "" });

  const startEdit = (entry: OwnerEntry) => {
    setEditingId(entry.id);
    setEditForm({
      date: entry.date,
      amount: (entry.amountCents / 100).toFixed(2),
      description: entry.description,
      notes: entry.notes ?? "",
    });
    setAdding(false);
  };

  const cancelEdit = () => setEditingId(null);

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

  const handleUpdate = async (id: string) => {
    if (!editForm.amount || !editForm.description.trim() || !editForm.date) return;
    const parsed = parseFloat(editForm.amount);
    if (isNaN(parsed) || parsed <= 0) return;
    setSaving(true);
    const { error } = await supabase.from(table).update({
      date: editForm.date,
      amount_cents: Math.round(parsed * 100),
      description: editForm.description.trim(),
      notes: editForm.notes.trim() || null,
    }).eq("id", id);
    setSaving(false);
    if (error) {
      toast({ title: "Failed to update entry", description: error.message, variant: "destructive" });
    } else {
      setEditingId(null);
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
          onClick={() => { setAdding(!adding); if (adding) resetForm(); setEditingId(null); }}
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
            <label className="text-xs text-gray-500 block mb-1">Notes <span className="text-gray-600">(optional)</span></label>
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
        <p className="text-center text-gray-600 py-8 text-sm">{emptyMessage}</p>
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
            {entries.map((entry) =>
              editingId === entry.id ? (
                <tr key={entry.id} className="bg-[#EEF5F8]">
                  <td colSpan={4} className="px-5 py-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-gray-500 block mb-1">Date</label>
                        <input
                          type="date"
                          value={editForm.date}
                          onChange={(e) => setEditForm((p) => ({ ...p, date: e.target.value }))}
                          className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-500 block mb-1">Amount ($)</label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={editForm.amount}
                          onChange={(e) => setEditForm((p) => ({ ...p, amount: e.target.value }))}
                          className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-xs text-gray-500 block mb-1">Description</label>
                        <input
                          type="text"
                          value={editForm.description}
                          onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                          className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-xs text-gray-500 block mb-1">Notes <span className="text-gray-600">(optional)</span></label>
                        <input
                          type="text"
                          placeholder="Any additional context"
                          value={editForm.notes}
                          onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))}
                          className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                        />
                      </div>
                      <div className="col-span-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="text-sm text-gray-500 hover:text-gray-700 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdate(entry.id)}
                          disabled={saving || !editForm.amount || !editForm.description.trim()}
                          className="text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-4 py-1.5 rounded-lg disabled:opacity-50 transition-colors"
                        >
                          {saving ? "Saving…" : "Save changes"}
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 text-gray-500 text-xs whitespace-nowrap">{entry.date}</td>
                  <td className="px-5 py-3 text-gray-700">
                    {entry.description}
                    {entry.notes && <span className="text-gray-600 text-xs ml-2">· {entry.notes}</span>}
                  </td>
                  <td className="px-5 py-3 font-semibold text-gray-800 whitespace-nowrap">{fmt(entry.amountCents)}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    {table === "owner_contributions" && (
                      <button
                        type="button"
                        onClick={() => startMove(entry)}
                        className="text-xs text-gray-600 hover:text-[#4A90A4] transition-colors px-1 mr-1"
                        aria-label="Move to expenses"
                        title="Move to Expenses"
                      >
                        ⇥
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEdit(entry)}
                      className="text-xs text-gray-600 hover:text-[#4A90A4] transition-colors px-1 mr-1"
                      aria-label="Edit entry"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      className="text-xs text-gray-600 hover:text-red-400 transition-colors px-1"
                      aria-label="Delete entry"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      )}

      {movingEntry && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-gray-800">Move to Expenses</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {movingEntry.description} · {fmt(movingEntry.amountCents)} · {movingEntry.date}
              </p>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              This removes the entry from Contributions and logs it as an expense with the same
              date, amount, description, and notes. Expenses need a category and vendor, which
              contributions don't track — fill those in below.
            </p>

            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">Category</label>
              <select
                value={moveForm.category}
                onChange={(e) => setMoveForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
              >
                {EXPENSE_CATEGORIES.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">Vendor</label>
              <input
                type="text"
                placeholder="e.g. Supabase, Vercel, EasyPost"
                value={moveForm.vendor}
                onChange={(e) => setMoveForm((p) => ({ ...p, vendor: e.target.value }))}
                className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                autoFocus
              />
            </div>

            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setMovingEntry(null)}
                className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
                Cancel
              </button>
              <button
                type="button"
                disabled={moving || !moveForm.vendor.trim()}
                onClick={handleMoveToExpense}
                className="text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-4 py-2 rounded-lg disabled:opacity-50"
              >
                {moving ? "Moving…" : "Move to Expenses"}
              </button>
            </div>
          </div>
        </div>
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

  const [moving, setMoving] = useState<string | null>(null);

  const handleMoveToContribution = async (exp: ExpenseEntry) => {
    if (!confirm(`Move "${exp.description}" (${fmt(exp.amountCents)}) to Contributions?`)) return;
    setMoving(exp.id);
    try {
      const catLabel = EXPENSE_CATEGORIES.find((c) => c.value === exp.category)?.label ?? exp.category;
      // Contributions have no category/vendor columns — fold that context into
      // notes rather than silently dropping it.
      const movedNote = `Originally logged as an expense — ${exp.vendor}, ${catLabel}`;
      const notes = exp.notes ? `${exp.notes} · ${movedNote}` : movedNote;

      const { error: insertError } = await supabase.from("owner_contributions").insert({
        date: exp.date,
        amount_cents: exp.amountCents,
        description: exp.description,
        notes,
      });
      if (insertError) throw insertError;

      const { error: deleteError } = await supabase.from("platform_expenses").delete().eq("id", exp.id);
      if (deleteError) throw deleteError;

      toast({ title: "Moved to contributions" });
      onRefresh();
    } catch (err) {
      toast({ title: "Failed to move entry", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setMoving(null);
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
            <label className="text-xs text-gray-500 block mb-1">Notes <span className="text-gray-600">(optional)</span></label>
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
        <p className="text-center text-gray-600 py-8 text-sm">No expenses logged yet.</p>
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
                    {exp.notes && <span className="text-gray-600 text-xs ml-2">· {exp.notes}</span>}
                  </td>
                  <td className="px-5 py-3 font-semibold text-gray-800 whitespace-nowrap">{fmt(exp.amountCents)}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleMoveToContribution(exp)}
                      disabled={moving === exp.id}
                      className="text-xs text-gray-600 hover:text-[#4A90A4] transition-colors px-1 mr-1 disabled:opacity-50"
                      aria-label="Move to contributions"
                      title="Move to Contributions"
                    >
                      ⇤
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(exp.id)}
                      className="text-xs text-gray-600 hover:text-red-400 transition-colors px-1"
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

// ── MiniBarChart ────────────────────────────────────────────────────────────

function MiniBarChart({ data, height = 40 }: { data: { date: string; count: number }[]; height?: number }) {
  const [hovered, setHovered] = useState<{ date: string; count: number; idx: number } | null>(null);
  const max      = Math.max(...data.map(d => d.count), 1);
  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <div className="relative" onMouseLeave={() => setHovered(null)}>
      {hovered && (
        <div
          className="absolute -top-5 text-[10px] bg-gray-800 text-white px-1.5 py-0.5 rounded pointer-events-none whitespace-nowrap z-10"
          style={{ left: `${((hovered.idx + 0.5) / data.length) * 100}%`, transform: "translateX(-50%)" }}
        >
          {hovered.count}
        </div>
      )}
      <div className="flex items-end gap-px" style={{ height: `${height}px` }}>
        {data.map(({ date, count }, idx) => (
          <div
            key={date}
            onMouseEnter={() => setHovered({ date, count, idx })}
            style={{ height: count === 0 ? "2px" : `${Math.max(3, (count / max) * height)}px` }}
            className={`flex-1 rounded-sm cursor-default ${
              date === todayKey ? "bg-[#1A4A5C]" : count === 0 ? "bg-gray-100" : "bg-[#4A90A4]"
            }`}
          />
        ))}
      </div>
      <div className="flex justify-between mt-1">
        <span className="text-[9px] text-gray-400">{data[0]?.date}</span>
        <span className="text-[9px] text-gray-400">Today</span>
      </div>
    </div>
  );
}

// ── AdminFinancialsTab ──────────────────────────────────────────────────────

type AiUsageStats = {
  today: number;
  week: number;
  month: number;
  allTime: number;
  co2Today: number;
  co2Week: number;
  co2Month: number;
  co2AllTime: number;
  dailyCounts: { date: string; count: number }[];
};

// Cost estimate: flat $0.006/call (midpoint of $0.003–$0.009 range).
// Actual cost varies by image count (1–5 per call); image_count is not
// stored in ai_usage, so this is inherently approximate — shown as such in UI.
const COST_PER_CALL_USD = 0.006;

const AdminFinancialsTab = ({ financialsData, financialsLoading, fetchFinancials }: Props) => {
  const currentYear = new Date().getFullYear();
  const [exportYear, setExportYear] = useState(currentYear);
  const [exporting, setExporting] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsageStats | null>(null);
  const [aiUsageLoading, setAiUsageLoading] = useState(true);
  const [easypostBalance, setEasypostBalance] = useState<string | null>(null);
  const [easypostLoading, setEasypostLoading] = useState(true);
  const [easypostError, setEasypostError] = useState<string | null>(null);
  const [easypostFetchedAt, setEasypostFetchedAt] = useState<Date | null>(null);
  const [labelStats, setLabelStats] = useState<{
    countToday: number; countWeek: number; count30d: number; countAllTime: number;
    costTodayCents: number; costWeekCents: number; cost30dCents: number; costAllTimeCents: number;
  } | null>(null);
  const [labelFilter, setLabelFilter]   = useState<"today" | "week" | "month" | "all">("month");
  const [aiFilter,    setAiFilter]      = useState<"today" | "week" | "month" | "all">("month");

  useEffect(() => {
    if (!financialsData) fetchFinancials();
  }, []);

  useEffect(() => {
    const fetchAiUsage = async () => {
      const { data, error } = await supabase
        .from("ai_usage")
        .select("used_at, estimated_grams_co2")
        .order("used_at", { ascending: false });

      if (error || !data) { setAiUsageLoading(false); return; }

      const now        = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekAgo    = new Date(now.getTime() - 7  * 86_400_000);
      const monthAgo   = new Date(now.getTime() - 30 * 86_400_000);

      let today = 0, week = 0, month = 0;
      let co2Today = 0, co2Week = 0, co2Month = 0, co2AllTime = 0;
      const dailyMap: Record<string, number> = {};

      for (const row of data) {
        if (!row.used_at) continue; // a usage row with no timestamp can't be bucketed by day/week/month
        const usedAt = new Date(row.used_at);
        const co2    = (row.estimated_grams_co2 as number) ?? 1.0;
        co2AllTime += co2;
        if (usedAt >= monthAgo) {
          month++;
          co2Month += co2;
          const key = (row.used_at as string).slice(0, 10);
          dailyMap[key] = (dailyMap[key] ?? 0) + 1;
        }
        if (usedAt >= weekAgo)    { week++;  co2Week  += co2; }
        if (usedAt >= todayStart) { today++; co2Today += co2; }
      }

      const dailyCounts = Array.from({ length: 30 }, (_, i) => {
        const d   = new Date(now.getTime() - (29 - i) * 86_400_000);
        const key = d.toISOString().slice(0, 10);
        return { date: key, count: dailyMap[key] ?? 0 };
      });

      setAiUsage({
        today, week, month, allTime: data.length,
        co2Today, co2Week, co2Month, co2AllTime,
        dailyCounts,
      });
      setAiUsageLoading(false);
    };
    fetchAiUsage();
  }, []);

  const fetchEasypostBalance = async () => {
    setEasypostLoading(true);
    setEasypostError(null);
    const { data, error } = await supabase.functions.invoke("get-easypost-balance");
    if (error || data?.error) {
      setEasypostError(data?.error ?? error?.message ?? "Failed to fetch balance");
      setEasypostBalance(null);
    } else {
      setEasypostBalance(data.balance);
      setEasypostFetchedAt(new Date());
    }
    setEasypostLoading(false);
  };

  useEffect(() => { fetchEasypostBalance(); }, []);

  useEffect(() => {
    const fetchLabelStats = async () => {
      const now        = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const weekAgo    = new Date(now.getTime() -  7 * 86_400_000).toISOString();
      const monthAgo   = new Date(now.getTime() - 30 * 86_400_000).toISOString();

      const [{ data: orders }, { data: items }] = await Promise.all([
        supabase.from("orders").select("shipped_at").not("label_url", "is", null),
        supabase.from("order_items").select("label_cost_cents, orders!inner(shipped_at)").gt("label_cost_cents", 0),
      ]);

      if (!orders || !items) return;

      const shippedAt = (i: any): string | null => {
        const o = i.orders;
        return (Array.isArray(o) ? o[0]?.shipped_at : o?.shipped_at) ?? null;
      };

      const countFor = (since: string) => orders.filter(o => o.shipped_at && o.shipped_at >= since).length;
      const costFor  = (since: string) =>
        items.filter(i => { const s = shippedAt(i); return s && s >= since; })
             .reduce((sum: number, i: any) => sum + (i.label_cost_cents ?? 0), 0);

      setLabelStats({
        countToday:      countFor(todayStart),
        countWeek:       countFor(weekAgo),
        count30d:        countFor(monthAgo),
        countAllTime:    orders.length,
        costTodayCents:  costFor(todayStart),
        costWeekCents:   costFor(weekAgo),
        cost30dCents:    costFor(monthAgo),
        costAllTimeCents: items.reduce((sum: number, i: any) => sum + (i.label_cost_cents ?? 0), 0),
      });
    };
    fetchLabelStats();
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      const yearStart = `${exportYear}-01-01`;
      const yearEnd   = `${exportYear}-12-31`;

      const [
        { data: txData },
        { data: contribData },
        { data: distData },
        { data: expenseData },
      ] = await Promise.all([
        supabase
          .from("transactions")
          .select("created_at, amount_total, platform_fee, artist_payout, stripe_fee_cents, status")
          .gte("created_at", yearStart)
          .lte("created_at", yearEnd + "T23:59:59Z")
          .neq("status", "cancelled")
          .order("created_at"),

        supabase
          .from("owner_contributions")
          .select("date, amount_cents, description, notes")
          .gte("date", yearStart)
          .lte("date", yearEnd)
          .order("date"),

        supabase
          .from("owner_distributions")
          .select("date, amount_cents, description, notes")
          .gte("date", yearStart)
          .lte("date", yearEnd)
          .order("date"),

        supabase
          .from("platform_expenses")
          .select("date, amount_cents, category, vendor, description, notes")
          .gte("date", yearStart)
          .lte("date", yearEnd)
          .order("date"),
      ]);

      const zip = new JSZip();

      // ── 1. Income ──
      type TxRow = { created_at: string; amount_total: number; platform_fee: number; artist_payout: number; stripe_fee_cents: number | null; status: string };
      const monthlyMap: Record<string, { gross: number; fee: number; payout: number; stripe: number; count: number }> = {};
      const incomeRows: (string | number)[][] = [
        ["Date", "Gross Revenue", "Platform Fee (Artyssn Income)", "Artist Payout", "Stripe Fee", "Status"],
      ];

      let estimatedFeeCount = 0;
      (txData as TxRow[] || []).forEach(t => {
        const realFee = t.stripe_fee_cents;
        const stripeFee = realFee ?? (Math.round(t.amount_total * 0.029) + 30);
        if (realFee == null) estimatedFeeCount++;
        incomeRows.push([
          t.created_at.slice(0, 10),
          fmtCsv(t.amount_total),
          fmtCsv(t.platform_fee),
          fmtCsv(t.artist_payout),
          fmtCsv(stripeFee),
          t.status,
        ]);
        const month = t.created_at.slice(0, 7);
        if (!monthlyMap[month]) monthlyMap[month] = { gross: 0, fee: 0, payout: 0, stripe: 0, count: 0 };
        monthlyMap[month].gross  += t.amount_total;
        monthlyMap[month].fee    += t.platform_fee;
        monthlyMap[month].payout += t.artist_payout;
        monthlyMap[month].stripe += stripeFee;
        monthlyMap[month].count  += 1;
      });

      incomeRows.push([], ["MONTHLY SUMMARY", "", "", "", "", ""]);
      incomeRows.push(["Month", "Orders", "Gross Revenue", "Platform Fee", "Artist Payouts", "Stripe Fees"]);
      Object.entries(monthlyMap).sort().forEach(([month, v]) => {
        incomeRows.push([month, v.count, fmtCsv(v.gross), fmtCsv(v.fee), fmtCsv(v.payout), fmtCsv(v.stripe)]);
      });

      const totals = Object.values(monthlyMap).reduce(
        (acc, v) => ({ gross: acc.gross + v.gross, fee: acc.fee + v.fee, payout: acc.payout + v.payout, stripe: acc.stripe + v.stripe, count: acc.count + v.count }),
        { gross: 0, fee: 0, payout: 0, stripe: 0, count: 0 }
      );
      incomeRows.push(["TOTAL", totals.count, fmtCsv(totals.gross), fmtCsv(totals.fee), fmtCsv(totals.payout), fmtCsv(totals.stripe)]);
      if (estimatedFeeCount > 0) {
        incomeRows.push([], [`NOTE: ${estimatedFeeCount} transaction(s) used estimated Stripe fee (2.9% + $0.30). Remaining have real fees captured from Stripe API.`]);
      } else {
        incomeRows.push([], ["NOTE: All Stripe fees are real figures captured from the Stripe API via balance_transaction."]);
      }
      zip.file(`artyssn_income_${exportYear}.csv`, toCsv(incomeRows));

      // ── 2. Expenses ──
      type ExpRow = { date: string; amount_cents: number; category: string; vendor: string; description: string; notes: string | null };
      const expenseRows: (string | number)[][] = [
        ["Date", "Category", "Vendor", "Description", "Amount", "Notes"],
        ...(expenseData as ExpRow[] || []).map(e => [e.date, e.category, e.vendor, e.description, fmtCsv(e.amount_cents), e.notes || ""]),
      ];
      const catMap: Record<string, number> = {};
      (expenseData as ExpRow[] || []).forEach(e => { catMap[e.category] = (catMap[e.category] || 0) + e.amount_cents; });
      expenseRows.push([], ["SUBTOTALS BY CATEGORY", "", "", "", "", ""]);
      Object.entries(catMap).sort().forEach(([cat, total]) => {
        expenseRows.push([cat, "", "", "", fmtCsv(total), ""]);
      });
      const totalExp = (expenseData as ExpRow[] || []).reduce((s, e) => s + e.amount_cents, 0);
      expenseRows.push(["TOTAL EXPENSES", "", "", "", fmtCsv(totalExp), ""]);
      zip.file(`artyssn_expenses_${exportYear}.csv`, toCsv(expenseRows));

      // ── 3. Capital account ──
      type EntryRow = { date: string; amount_cents: number; description: string; notes: string | null };
      const capitalRows: (string | number)[][] = [["Type", "Date", "Amount", "Description", "Notes"]];
      const allCapital = [
        ...(contribData as EntryRow[] || []).map(r => ({ type: "Contribution", ...r })),
        ...(distData as EntryRow[] || []).map(r => ({ type: "Distribution", ...r })),
      ].sort((a, b) => a.date.localeCompare(b.date));
      allCapital.forEach(r => capitalRows.push([r.type, r.date, fmtCsv(r.amount_cents), r.description, r.notes || ""]));
      const totalContrib = (contribData as EntryRow[] || []).reduce((s, r) => s + r.amount_cents, 0);
      const totalDist    = (distData as EntryRow[] || []).reduce((s, r) => s + r.amount_cents, 0);
      capitalRows.push(
        [],
        ["Total Contributions", "", fmtCsv(totalContrib), "", ""],
        ["Total Distributions", "", fmtCsv(totalDist), "", ""],
        ["Net Capital Account Movement", "", fmtCsv(totalContrib - totalDist), "", ""],
      );
      zip.file(`artyssn_capital_${exportYear}.csv`, toCsv(capitalRows));

      // ── 4. Summary ──
      const summaryRows: (string | number)[][] = [
        [`ARTYSSN LLC — TAX SUMMARY ${exportYear}`],
        [`Generated: ${new Date().toLocaleDateString()}`],
        ["Entity: Single-Member LLC (Disregarded Entity)"],
        [],
        ["INCOME"],
        ["Gross Revenue (customer payments)", fmtCsv(totals.gross)],
        ["Less: Artist Payouts (pass-through)", fmtCsv(totals.payout)],
        ["Less: Stripe Processing Fees", fmtCsv(totals.stripe)],
        ["Artyssn Platform Revenue (net)", fmtCsv(totals.fee - totals.stripe)],
        [],
        ["OPERATING EXPENSES"],
        ...Object.entries(catMap).sort().map(([cat, total]) => [
          `  ${cat.charAt(0).toUpperCase() + cat.slice(1).replace(/_/g, " ")}`, fmtCsv(total),
        ]),
        ["Total Operating Expenses", fmtCsv(totalExp)],
        [],
        ["NET PROFIT (Schedule C)", fmtCsv(totals.fee - totals.stripe - totalExp)],
        [],
        ["OWNER CAPITAL (this year)"],
        ["Contributions", fmtCsv(totalContrib)],
        ["Distributions", fmtCsv(totalDist)],
        [],
        ["NOTE: Stripe will issue a 1099-K for gross payment volume. Provide to accountant alongside this summary."],
        estimatedFeeCount > 0
          ? [`NOTE: ${estimatedFeeCount} transaction(s) used estimated Stripe fee (2.9% + $0.30); rest are real figures from Stripe API.`]
          : ["NOTE: All Stripe fees are real figures captured from the Stripe API — no estimates used."],
      ];
      zip.file(`artyssn_summary_${exportYear}.csv`, toCsv(summaryRows));

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `artyssn_tax_${exportYear}.zip`;
      a.click();
      URL.revokeObjectURL(url);

      toast({ title: "Tax export ready", description: `artyssn_tax_${exportYear}.zip downloaded` });
    } catch (err) {
      toast({ title: "Export failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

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
      value: fmt(financialsData.artyssnEarnedNet),
      subtext: `${fmt(financialsData.artyssnEarnedGross)} gross − ${fmt(financialsData.stripeFeesTotal)} Stripe processing`,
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

      {/* Tax Export Bar */}
      <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-gray-100">
        <div>
          <p className="text-sm font-semibold text-gray-800">Tax Export</p>
          <p className="text-xs text-gray-500 mt-0.5">Download all financial data as CSV files for your accountant</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={exportYear}
            onChange={(e) => setExportYear(parseInt(e.target.value))}
            className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
          >
            {[currentYear, currentYear - 1, currentYear - 2].map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <Button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
          >
            {exporting
              ? <><Loader2 size={14} className="mr-2 animate-spin" />Preparing...</>
              : <><Download size={14} className="mr-2" />Export {exportYear}</>
            }
          </Button>
        </div>
      </div>

      {/* Platform Services */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Platform Services</h2>
          <p className="text-sm text-gray-500 mt-0.5">Live account balances for external services</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          {/* EasyPost balance */}
          <div className="bg-white rounded-xl border border-gray-100 p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-sm font-medium text-gray-500">EasyPost Balance</p>
                <p className="text-xs text-gray-400 mt-0.5">Postage account — funds available to purchase labels</p>
              </div>
              <button
                type="button"
                onClick={fetchEasypostBalance}
                disabled={easypostLoading}
                className="text-xs text-[#4A90A4] hover:text-[#1A4A5C] disabled:opacity-40 transition-colors flex items-center gap-1"
              >
                <Loader2 size={11} className={easypostLoading ? "animate-spin" : "hidden"} />
                {easypostLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            {easypostLoading && !easypostBalance ? (
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <Loader2 size={14} className="animate-spin" /> Loading…
              </div>
            ) : easypostError?.includes("404") || easypostError?.includes("could not be found") ? (
              <div>
                <p className="text-2xl font-bold text-gray-300">—</p>
                <p className="text-xs text-amber-500 mt-1">Test mode — balance unavailable until EasyPost is live</p>
              </div>
            ) : easypostError ? (
              <p className="text-sm text-red-500">{easypostError}</p>
            ) : (
              <p className="text-3xl font-bold text-gray-800">
                ${parseFloat(easypostBalance ?? "0").toFixed(2)}
                <span className="text-sm font-normal text-gray-400 ml-1.5">USD</span>
              </p>
            )}
            {easypostFetchedAt && !easypostError && (
              <p className="text-xs text-gray-400 mt-3">
                Updated {easypostFetchedAt.toLocaleTimeString()}
              </p>
            )}
            {labelStats && (() => {
              const periods = [
                { key: "today", label: "Today", count: labelStats.countToday,   cents: labelStats.costTodayCents   },
                { key: "week",  label: "Week",  count: labelStats.countWeek,    cents: labelStats.costWeekCents    },
                { key: "month", label: "30d",   count: labelStats.count30d,     cents: labelStats.cost30dCents     },
                { key: "all",   label: "All",   count: labelStats.countAllTime, cents: labelStats.costAllTimeCents },
              ] as const;
              const active = periods.find(p => p.key === labelFilter)!;
              return (
                <div className="border-t border-gray-100 mt-4 pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide">Labels purchased</p>
                    <div className="flex gap-0.5">
                      {periods.map(p => (
                        <button
                          key={p.key}
                          onClick={() => setLabelFilter(p.key)}
                          className={`text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                            labelFilter === p.key
                              ? "bg-[#1A4A5C] text-white"
                              : "text-gray-400 hover:text-gray-600"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-gray-800 leading-tight">{active.count.toLocaleString()}</p>
                  <p className="text-xs text-gray-400 mt-0.5">${(active.cents / 100).toFixed(2)} spent</p>
                </div>
              );
            })()}
          </div>

          {/* AI Listing Assistant */}
          <div className="bg-white rounded-xl border border-gray-100 p-6">
            <div className="mb-4">
              <p className="text-sm font-medium text-gray-500">AI Listing Assistant</p>
              <p className="text-xs text-gray-400 mt-0.5">Platform-wide calls · est. cost</p>
            </div>
            {aiUsageLoading ? (
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <Loader2 size={14} className="animate-spin" /> Loading…
              </div>
            ) : !aiUsage ? (
              <p className="text-sm text-gray-400">No data available</p>
            ) : (() => {
              const aiPeriods = [
                { key: "today", label: "Today", value: aiUsage.today,   co2: aiUsage.co2Today,   cost: aiUsage.today   * COST_PER_CALL_USD },
                { key: "week",  label: "Week",  value: aiUsage.week,    co2: aiUsage.co2Week,    cost: aiUsage.week    * COST_PER_CALL_USD },
                { key: "month", label: "30d",   value: aiUsage.month,   co2: aiUsage.co2Month,   cost: aiUsage.month   * COST_PER_CALL_USD },
                { key: "all",   label: "All",   value: aiUsage.allTime, co2: aiUsage.co2AllTime, cost: aiUsage.allTime * COST_PER_CALL_USD },
              ] as const;
              const active = aiPeriods.find(p => p.key === aiFilter)!;
              return (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wide">Calls</p>
                      <div className="flex gap-0.5">
                        {aiPeriods.map(p => (
                          <button
                            key={p.key}
                            onClick={() => setAiFilter(p.key)}
                            className={`text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                              aiFilter === p.key
                                ? "bg-[#1A4A5C] text-white"
                                : "text-gray-400 hover:text-gray-600"
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-2xl font-bold text-gray-800 leading-tight">{active.value.toLocaleString()}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{active.co2.toFixed(1)}g CO₂ · est. ${active.cost.toFixed(2)}</p>
                  </div>
                  <div className="border-t border-gray-100 pt-3">
                    <p className="text-[10px] text-gray-400 mb-2">Daily — last 30 days</p>
                    <MiniBarChart data={aiUsage.dailyCounts} height={40} />
                  </div>
                </div>
              );
            })()}
          </div>

        </div>
      </div>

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
        {financialsData.stripeFeesUnknownCount > 0 && (
          <p className="text-xs text-amber-600 mt-2">
            {financialsData.stripeFeesUnknownCount} transaction{financialsData.stripeFeesUnknownCount === 1 ? "" : "s"} missing real Stripe fee data — shown as gross until webhook captures the fee
          </p>
        )}
      </div>

      {/* Section 2 — Accurate Historical Revenue */}
      <div>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Revenue — Actual Transaction Data</h2>
          <p className="text-sm text-gray-500 mt-0.5">From the transactions table — reflects real per-order fee splits, not an approximation</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Gross Revenue",       value: fmt(financialsData.grossRevenue),                                                  note: "total customer payments" },
            { label: "Platform Revenue",    value: fmt(financialsData.platformRevenue),                                               note: "10% fees collected from artists" },
            { label: "Artist Payouts",       value: fmt(financialsData.artistPayoutsTotal),                                          note: "paid or pending transfer" },
            { label: "Avg Order Value",     value: fmt(avgOrderValue),                                                                note: `across ${financialsData.orderCount} orders` },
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
                  {["Order", "Delivered", "Total Paid", "Artyssn Fee", "Artist Payout", "Paid Out On"].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {financialsData.recentPayouts.map((p) => (
                  <tr key={p.orderId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-xs text-gray-500">
                      {p.orderId.slice(0, 8)}…
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 text-xs">{p.deliveredAt ? formatLongDate(p.deliveredAt) : "—"}</td>
                    <td className="px-4 py-2.5 font-medium text-gray-800">{fmt(p.totalAmount)}</td>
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
              value: fmt(financialsData.artyssnEarnedNet),
              note: "net after Stripe processing fees",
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
