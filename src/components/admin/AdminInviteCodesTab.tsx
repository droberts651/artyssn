import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, Trash2, Plus, RefreshCw, Pencil, Check, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type InviteCode = {
  id: string;
  code: string;
  label: string | null;
  max_uses: number;
  use_count: number;
  expires_at: string | null;
  created_at: string;
};

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generateCode = () =>
  Array.from({ length: 8 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join("");

// Converts a stored ISO timestamp into the local "YYYY-MM-DDTHH:mm" shape a
// datetime-local input expects — using local-time getters so it round-trips
// symmetrically with how the create form's own datetime-local value gets
// sent straight through as-is.
const toDatetimeLocalValue = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const getStatus = (c: InviteCode): "Active" | "Exhausted" | "Expired" => {
  if (c.use_count >= c.max_uses) return "Exhausted";
  if (c.expires_at && new Date(c.expires_at) < new Date()) return "Expired";
  return "Active";
};

const STATUS_COLORS: Record<string, string> = {
  Active:    "bg-green-100 text-green-700",
  Exhausted: "bg-gray-100 text-gray-500",
  Expired:   "bg-red-100 text-red-600",
};

// Default for the create form — matches the 30-day window approveApplication
// gives auto-generated approval codes. Still editable/clearable per code
// (clearing it means "never expires"), this is just a sensible starting point.
const defaultExpiresAt = () =>
  toDatetimeLocalValue(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());

const AdminInviteCodesTab = () => {
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);

  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState(1);
  const [expiresAt, setExpiresAt] = useState(defaultExpiresAt);
  const [newCode, setNewCode] = useState(generateCode);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editExpiresAt, setEditExpiresAt] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchCodes = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("invite_codes")
      .select("id, code, label, max_uses, use_count, expires_at, created_at")
      .order("created_at", { ascending: false });
    if (!error && data) setCodes(data);
    setLoading(false);
  }, []);

  useEffect(() => { fetchCodes(); }, [fetchCodes]);

  const handleCreate = async () => {
    if (!newCode.trim()) return;
    setCreating(true);
    const { error } = await supabase.from("invite_codes").insert({
      code: newCode.trim().toUpperCase(),
      label: label.trim() || null,
      max_uses: maxUses,
      expires_at: expiresAt || null,
    });
    setCreating(false);

    if (error) {
      toast({ title: "Failed to create code", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Invite code created" });
    setLabel("");
    setMaxUses(1);
    setExpiresAt(defaultExpiresAt());
    setNewCode(generateCode());
    setShowForm(false);
    fetchCodes();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("invite_codes").delete().eq("id", id);
    if (error) {
      toast({ title: "Failed to delete code", variant: "destructive" });
      return;
    }
    setCodes(prev => prev.filter(c => c.id !== id));
  };

  const startEditing = (c: InviteCode) => {
    setEditingId(c.id);
    setEditExpiresAt(c.expires_at ? toDatetimeLocalValue(c.expires_at) : "");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditExpiresAt("");
  };

  const handleUpdateExpiry = async (id: string) => {
    setSavingId(id);
    const { error } = await supabase
      .from("invite_codes")
      .update({ expires_at: editExpiresAt || null })
      .eq("id", id);
    setSavingId(null);

    if (error) {
      toast({ title: "Failed to update expiration", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Expiration updated" });
    setEditingId(null);
    fetchCodes();
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({ title: "Copied to clipboard" });
  };

  const activeCount = codes.filter(c => getStatus(c) === "Active").length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Codes", value: codes.length, color: "text-gray-800" },
          { label: "Active",      value: activeCount,  color: "text-green-600" },
          { label: "Used / Expired", value: codes.length - activeCount, color: "text-gray-500" },
        ].map(({ label: l, value, color }) => (
          <div key={l} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
            <p className="text-xs text-gray-600 mb-1">{l}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-800">Invite Codes</h2>
          <Button
            size="sm"
            onClick={() => setShowForm(f => !f)}
            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white gap-1"
          >
            <Plus size={14} /> New Code
          </Button>
        </div>

        {showForm && (
          <div className="mb-6 p-4 bg-[#EEF5F8] rounded-xl border border-[#C2E0EA] space-y-4">
            <h3 className="text-sm font-medium text-[#1A4A5C]">Create invite code</h3>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">Label</Label>
                <Input
                  value={label}
                  onChange={e => setLabel(e.target.value)}
                  placeholder="e.g. Sarah K, Craft Fair May"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Max Uses</Label>
                <Input
                  type="number"
                  min={1}
                  value={maxUses}
                  onChange={e => setMaxUses(Math.max(1, parseInt(e.target.value) || 1))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">Expires At (optional)</Label>
                <Input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={e => setExpiresAt(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Code</Label>
                <div className="flex gap-2">
                  <Input
                    value={newCode}
                    onChange={e => setNewCode(e.target.value.toUpperCase())}
                    className="font-mono tracking-widest"
                    maxLength={20}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setNewCode(generateCode())}
                    title="Regenerate"
                  >
                    <RefreshCw size={14} />
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!newCode.trim() || creating}
                onClick={handleCreate}
                className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
              >
                {creating ? "Creating…" : "Create Code"}
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-gray-600 text-center py-8">Loading…</p>
        ) : codes.length === 0 ? (
          <p className="text-sm text-gray-600 text-center py-8">No invite codes yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-100">
                  <th className="text-left pb-2 font-medium">Code</th>
                  <th className="text-left pb-2 font-medium">Label</th>
                  <th className="text-center pb-2 font-medium">Uses</th>
                  <th className="text-left pb-2 font-medium">Expires</th>
                  <th className="text-center pb-2 font-medium">Status</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {codes.map(c => {
                  const status = getStatus(c);
                  return (
                    <tr key={c.id} className="hover:bg-gray-50/50">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => copyCode(c.code)}
                          className="font-mono text-sm text-[#4A90A4] hover:text-[#1A4A5C] flex items-center gap-1"
                        >
                          <Copy size={12} /> {c.code}
                        </button>
                      </td>
                      <td className="py-3 pr-4 text-gray-600">{c.label ?? <span className="text-gray-600">—</span>}</td>
                      <td className="py-3 pr-4 text-center text-gray-600">{c.use_count} / {c.max_uses}</td>
                      <td className="py-3 pr-4 text-gray-500 text-xs">
                        {editingId === c.id ? (
                          <Input
                            type="datetime-local"
                            value={editExpiresAt}
                            onChange={e => setEditExpiresAt(e.target.value)}
                            className="h-7 text-xs w-48"
                          />
                        ) : c.expires_at ? (
                          new Date(c.expires_at).toLocaleDateString()
                        ) : (
                          <span className="text-gray-600">Never</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[status]}`}>
                          {status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {editingId === c.id ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleUpdateExpiry(c.id)}
                              disabled={savingId === c.id}
                              className="text-green-600 hover:text-green-700 transition-colors disabled:opacity-50"
                              title="Save"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditing}
                              disabled={savingId === c.id}
                              className="text-gray-600 hover:text-gray-700 transition-colors disabled:opacity-50"
                              title="Cancel"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEditing(c)}
                              className="text-gray-600 hover:text-[#4A90A4] transition-colors"
                              title="Edit expiration"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              className="text-gray-600 hover:text-red-500 transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminInviteCodesTab;
