import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, ArrowUp, ArrowDown, ChevronsUpDown, AlertTriangle, X, Ban, Coffee, Percent, EyeOff, Eye, UserX, UserCheck, Trash2, History, ChevronDown, ChevronRight, Plus, ShieldOff } from "lucide-react";
import { formatDate, formatRelativeTime } from "@/lib/dateUtils";
import { Artist, ArtistSortField, PerformanceFlag, RevenueFilter, fmt } from "@/hooks/useAdminData";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { CURRENT_TERMS_VERSION } from "@/lib/termsVersion";
import AdminMfaResetDialog from "@/components/admin/AdminMfaResetDialog";

type Props = {
  artists: Artist[];
  sortedArtists: Artist[];
  artistSort: { field: ArtistSortField; dir: "asc" | "desc" };
  onToggleSort: (field: ArtistSortField) => void;
  revenueFilter: RevenueFilter;
  setRevenueFilter: (f: RevenueFilter) => void;
  onResolveFlag: (flagId: string, status: "reviewed" | "dismissed", notes?: string) => Promise<void>;
  onRefresh: () => void;
};

const FLAG_LABELS: Record<PerformanceFlag["flag_type"], string> = {
  low_rating:        "Low Rating",
  slow_response:     "Slow Response Time",
  high_dispute_rate: "High Dispute Rate",
};

function FlagCell({ flags, onResolve }: {
  flags: PerformanceFlag[];
  onResolve: (flagId: string, status: "reviewed" | "dismissed", notes?: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [resolving, setResolving] = useState<string | null>(null);

  if (flags.length === 0) return <span className="text-gray-500">—</span>;

  const handleResolve = async (flagId: string, status: "reviewed" | "dismissed") => {
    setResolving(flagId);
    await onResolve(flagId, status, notes.trim() || undefined);
    setNotes("");
    setResolving(null);
    if (flags.length <= 1) setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium hover:bg-amber-100 transition-colors"
      >
        <AlertTriangle className="h-3 w-3" />
        {flags.length} flag{flags.length > 1 ? "s" : ""}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-50 w-72 bg-white rounded-xl border border-gray-200 shadow-lg p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Open Flags</span>
            <button type="button" onClick={() => setOpen(false)} className="text-gray-500 hover:text-gray-700">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {flags.map((flag) => (
            <div key={flag.id} className="rounded-lg bg-amber-50 border border-amber-100 p-2.5 space-y-2">
              <div>
                <p className="text-xs font-semibold text-amber-800">{FLAG_LABELS[flag.flag_type]}</p>
                <p className="text-xs text-amber-600 mt-0.5">
                  Value: <strong>{flag.metric_value}</strong> · Threshold: {flag.threshold_value}
                </p>
                <p className="text-xs text-gray-600">Flagged {formatDate(flag.created_at)}</p>
              </div>
              <Textarea
                placeholder="Optional admin note…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs h-14 resize-none"
              />
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 h-7 text-xs border-green-200 text-green-700 hover:bg-green-50"
                  disabled={resolving === flag.id}
                  onClick={() => handleResolve(flag.id, "reviewed")}
                >
                  {resolving === flag.id ? "Saving…" : "Mark Reviewed"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 h-7 text-xs border-gray-200 text-gray-500 hover:bg-gray-50"
                  disabled={resolving === flag.id}
                  onClick={() => handleResolve(flag.id, "dismissed")}
                >
                  {resolving === flag.id ? "Saving…" : "Dismiss"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const SORT_COLS: { label: string; field: ArtistSortField | null }[] = [
  { label: "Artist",    field: "name" },
  { label: "Store",     field: null },
  { label: "Listings",  field: "listings" },
  { label: "Revenue",   field: "revenue" },
  { label: "Fee Rate",  field: null },
  { label: "Rating",    field: "rating" },
  { label: "Flags",     field: "flagged" },
  { label: "Last Sale", field: "lastSale" },
  { label: "Last Active", field: "lastLogin" },
  { label: "Joined",    field: "joined" },
  { label: "",          field: null },
];

type FeeEdit = {
  artistId: string;
  customFeePercent: string;   // string for form input, convert to number on save
  customFeeExpiresAt: string; // date string
};

const isRateActive = (percent: number | null, expiresAt: string | null): boolean => {
  if (percent == null) return false;
  if (!expiresAt) return true;
  return new Date(expiresAt) > new Date();
};

// Two expiration values are "the same" if they resolve to the same instant —
// both null, or both parse to the same timestamp. Comparing this way (rather
// than raw string equality) means it's not fooled by two equivalent ISO
// representations of the same moment.
const isSameExpiration = (a: string | null, b: string | null): boolean => {
  if (a === b) return true; // covers both null
  if (a == null || b == null) return false;
  return new Date(a).getTime() === new Date(b).getTime();
};

// Pulled out of handleSaveFee so the reminder-column reset can be unit
// tested without rendering the component. Resets all three
// fee_reminder_*_sent_at columns to NULL only when custom_fee_expires_at is
// actually changing (including newly set, cleared, or re-used after having
// been cleared) — a percent-only edit against an unchanged deadline must
// leave already-sent reminders alone, or an artist who already got their
// 7-day warning would get a duplicate one for a date that never moved.
export const buildFeeUpdatePayload = (
  percent: number,
  customFeeExpiresAt: string,
  previousExpiresAt: string | null,
) => {
  const newExpiresAt = customFeeExpiresAt ? new Date(customFeeExpiresAt).toISOString() : null;
  const expirationChanged = !isSameExpiration(newExpiresAt, previousExpiresAt);

  return {
    custom_fee_percent: percent,
    custom_fee_expires_at: newExpiresAt,
    ...(expirationChanged
      ? {
          fee_reminder_7day_sent_at: null,
          fee_reminder_2day_sent_at: null,
          fee_reminder_expired_sent_at: null,
        }
      : {}),
  };
};

type ActionEdit = {
  artistId: string;
  mode: "suspend" | "deactivate";
  reason: string;
};

type DeletionLogEntry = {
  id: string;
  action: "soft_delete" | "reactivate" | "hard_delete" | "suspend" | "unsuspend";
  reason: string | null;
  created_at: string;
  target_user_name: string | null;
  target_user_email: string | null;
  admin: { full_name: string | null } | null;
  account_deletion_notes: { id: string; note: string; created_at: string; admin: { full_name: string | null } | null }[];
};

const ACTION_LABELS: Record<DeletionLogEntry["action"], { label: string; cls: string }> = {
  soft_delete: { label: "Deactivated",       cls: "bg-red-50 text-red-700 border-red-200" },
  reactivate:  { label: "Reactivated",       cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  hard_delete: { label: "Permanently deleted", cls: "bg-gray-100 text-gray-700 border-gray-200" },
  suspend:     { label: "Shop suspended",    cls: "bg-amber-50 text-amber-700 border-amber-200" },
  unsuspend:   { label: "Shop restored",     cls: "bg-blue-50 text-blue-700 border-blue-200" },
};

function DeletionHistoryModal({
  artistId,
  artistName,
  onClose,
}: {
  artistId: string;
  artistName: string;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<DeletionLogEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [noteTexts, setNoteTexts] = useState<Record<string, string>>({});
  const [savingNote, setSavingNote] = useState<string | null>(null);

  const fetchLog = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("account_deletion_log")
      .select(`
        id, action, reason, created_at, target_user_name, target_user_email,
        admin:admin_id (full_name),
        account_deletion_notes (id, note, created_at, admin:admin_id (full_name))
      `)
      .eq("target_user_id", artistId)
      .order("created_at", { ascending: false });
    if (error) console.error("fetchLog error:", error);
    setEntries((data as unknown as DeletionLogEntry[]) ?? []);
    setLoading(false);
  };

  // Fetch on mount
  useEffect(() => { fetchLog(); }, []);

  const handleAddNote = async (logId: string) => {
    const note = noteTexts[logId]?.trim();
    if (!note) return;
    setSavingNote(logId);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("account_deletion_notes").insert({
      log_id: logId,
      admin_id: user?.id ?? null,
      note,
    });
    if (error) {
      toast({ title: "Failed to save note", variant: "destructive" });
    } else {
      setNoteTexts((prev) => ({ ...prev, [logId]: "" }));
      fetchLog();
    }
    setSavingNote(null);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4 max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="text-base font-semibold text-gray-800">Account action history</h3>
            <p className="text-xs text-gray-500 mt-0.5">{artistName}</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-3">
          {loading ? (
            <p className="text-sm text-gray-500 text-center py-6">Loading…</p>
          ) : !entries || entries.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">No actions recorded for this artist.</p>
          ) : entries.map((entry) => {
            const { label, cls } = ACTION_LABELS[entry.action];
            const isOpen = expanded[entry.id] ?? false;
            const noteCount = entry.account_deletion_notes.length;
            return (
              <div key={entry.id} className="border border-gray-100 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [entry.id]: !isOpen }))}
                  className="w-full flex items-start gap-3 p-3 hover:bg-gray-50 transition-colors text-left"
                >
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium flex-shrink-0 mt-0.5 ${cls}`}>
                    {label}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-600">
                      {new Date(entry.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      {entry.admin?.full_name && <span className="text-gray-400"> · {entry.admin.full_name}</span>}
                    </p>
                    {entry.reason && (
                      <p className="text-xs text-gray-700 mt-0.5 truncate">{entry.reason}</p>
                    )}
                    {noteCount > 0 && (
                      <p className="text-xs text-gray-400 mt-0.5">{noteCount} note{noteCount !== 1 ? "s" : ""}</p>
                    )}
                  </div>
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-gray-400 flex-shrink-0 mt-0.5" /> : <ChevronRight className="h-3.5 w-3.5 text-gray-400 flex-shrink-0 mt-0.5" />}
                </button>

                {isOpen && (
                  <div className="border-t border-gray-100 bg-gray-50 p-3 space-y-3">
                    {entry.reason && (
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Reason</p>
                        <p className="text-sm text-gray-700">{entry.reason}</p>
                      </div>
                    )}
                    {entry.target_user_email && (
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Email at time of action</p>
                        <p className="text-sm text-gray-700 font-mono">{entry.target_user_email}</p>
                      </div>
                    )}

                    {entry.account_deletion_notes.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Notes</p>
                        <div className="space-y-2">
                          {[...entry.account_deletion_notes]
                            .sort((a, b) => a.created_at.localeCompare(b.created_at))
                            .map((n) => (
                              <div key={n.id} className="bg-white rounded-lg border border-gray-100 p-2.5">
                                <p className="text-xs text-gray-500 mb-1">
                                  {n.admin?.full_name ?? "Admin"} ·{" "}
                                  {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                                </p>
                                <p className="text-sm text-gray-700 whitespace-pre-wrap">{n.note}</p>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1.5">Add note</p>
                      <Textarea
                        value={noteTexts[entry.id] ?? ""}
                        onChange={(e) => setNoteTexts((prev) => ({ ...prev, [entry.id]: e.target.value }))}
                        placeholder="Internal note for this action…"
                        className="text-xs h-16 resize-none"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-1.5 h-7 text-xs"
                        disabled={!noteTexts[entry.id]?.trim() || savingNote === entry.id}
                        onClick={() => handleAddNote(entry.id)}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        {savingNote === entry.id ? "Saving…" : "Save note"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const AdminArtistsTab = ({
  artists, sortedArtists, artistSort, onToggleSort,
  revenueFilter, setRevenueFilter, onResolveFlag, onRefresh,
}: Props) => {
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [feeEdit, setFeeEdit] = useState<FeeEdit | null>(null);
  const [savingFee, setSavingFee] = useState(false);
  const [actionEdit, setActionEdit] = useState<ActionEdit | null>(null);
  const [savingAction, setSavingAction] = useState(false);
  const [purgeEdit, setPurgeEdit] = useState<{ artistId: string; confirmName: string; reason: string } | null>(null);
  const [purging, setPurging] = useState(false);
  const [historyEdit, setHistoryEdit] = useState<{ artistId: string; artistName: string } | null>(null);
  const [mfaEnrolledIds, setMfaEnrolledIds] = useState<Set<string> | null>(null);
  const [mfaResetEmail, setMfaResetEmail] = useState<string | null>(null);

  useEffect(() => {
    if (artists.length === 0) {
      setMfaEnrolledIds(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const { data, error } = await supabase.functions.invoke("admin-artists-mfa-status", {
          body: { userIds: artists.map((a) => a.id) },
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        if (cancelled) return;
        if (error || data?.error) throw error || new Error(data.error);
        setMfaEnrolledIds(new Set(data.enrolledIds as string[]));
      } catch (err) {
        console.error("Failed to load MFA status for artists:", err);
        if (!cancelled) setMfaEnrolledIds(new Set());
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artists.map((a) => a.id).join(",")]);

  const handleSaveFee = async (edit: FeeEdit) => {
    const percent = parseInt(edit.customFeePercent, 10);
    if (isNaN(percent) || percent < 0 || percent > 50) {
      toast({ title: "Invalid rate", description: "Rate must be between 0 and 50%.", variant: "destructive" });
      return;
    }
    setSavingFee(true);
    try {
      const previousExpiresAt = artists.find((a) => a.id === edit.artistId)?.customFeeExpiresAt ?? null;
      const { data, error } = await supabase
        .from("artist_accounts")
        .update(buildFeeUpdatePayload(percent, edit.customFeeExpiresAt, previousExpiresAt))
        .eq("user_id", edit.artistId)
        .select("user_id");
      if (error) throw error;
      // update() reports no error when zero rows match — check the returned
      // rows too, or a missing artist_accounts row looks like a success.
      if (!data || data.length === 0) throw new Error("This artist's account record could not be found.");
      toast({ title: "Custom rate saved" });
      setFeeEdit(null);
      onRefresh();
    } catch (err) {
      toast({ title: "Failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setSavingFee(false);
    }
  };

  const handleClearFee = async (artistId: string) => {
    if (!confirm("Remove custom rate? This artist will revert to the standard 15% immediately.")) return;
    const { data, error } = await supabase
      .from("artist_accounts")
      .update({ custom_fee_percent: null, custom_fee_expires_at: null })
      .eq("user_id", artistId)
      .select("user_id");
    if (error || !data || data.length === 0) {
      toast({
        title: "Failed",
        description: error ? getErrorMessage(error) : "This artist's account record could not be found.",
        variant: "destructive",
      });
    } else {
      toast({ title: "Custom rate removed — standard 15% now applies" });
      onRefresh();
    }
  };

  const handleConfirmAction = async () => {
    if (!actionEdit || !actionEdit.reason.trim()) {
      toast({ title: "Reason required", description: "Please explain why, for the audit record.", variant: "destructive" });
      return;
    }
    setSavingAction(true);
    try {
      if (actionEdit.mode === "suspend") {
        const { data: { user } } = await supabase.auth.getUser();
        const { data: updatedRows, error } = await supabase
          .from("artist_accounts")
          .update({
            admin_suspended: true,
            is_shop_published: false,
            admin_suspended_reason: actionEdit.reason.trim(),
            admin_suspended_at: new Date().toISOString(),
            admin_suspended_by: user?.id ?? null,
          })
          .eq("user_id", actionEdit.artistId)
          .select("user_id");
        if (error) throw error;
        // update() reports no error when zero rows match — check the returned
        // rows too, or a missing artist_accounts row looks like a success.
        if (!updatedRows || updatedRows.length === 0) throw new Error("This artist's account record could not be found.");

        const targetArtist = artists.find(a => a.id === actionEdit.artistId);
        await supabase.from("account_deletion_log").insert({
          action: "suspend",
          target_user_id: actionEdit.artistId,
          admin_id: user?.id ?? null,
          reason: actionEdit.reason.trim(),
          target_user_name: targetArtist?.full_name ?? null,
          target_user_email: null,
        });

        toast({ title: "Shop suspended", description: "Hidden from browse, search, and the artist directory." });
      } else {
        const { data: { session } } = await supabase.auth.getSession();
        const { data, error } = await supabase.functions.invoke("admin-deactivate-artist", {
          body: { artistId: actionEdit.artistId, action: "deactivate", reason: actionEdit.reason.trim() },
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        toast({ title: "Artist deactivated", description: data?.logWarning ?? "Listings hidden and login disabled." });
      }
      setActionEdit(null);
      onRefresh();
    } catch (err) {
      toast({ title: "Failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setSavingAction(false);
    }
  };

  const handleRestoreShop = async (artistId: string, name: string | null) => {
    if (!confirm(`Restore shop visibility for ${name || "this artist"}? They'll be able to publish again.`)) return;
    const { data: { user } } = await supabase.auth.getUser();
    const { data: updatedRows, error } = await supabase
      .from("artist_accounts")
      .update({ admin_suspended: false, admin_suspended_reason: null, admin_suspended_at: null, admin_suspended_by: null })
      .eq("user_id", artistId)
      .select("user_id");
    if (error || !updatedRows || updatedRows.length === 0) {
      toast({
        title: "Failed",
        description: error ? getErrorMessage(error) : "This artist's account record could not be found.",
        variant: "destructive",
      });
    } else {
      await supabase.from("account_deletion_log").insert({
        action: "unsuspend",
        target_user_id: artistId,
        admin_id: user?.id ?? null,
        reason: null,
        target_user_name: name,
        target_user_email: null,
      });
      toast({ title: "Suspension lifted", description: "The artist can publish their shop again." });
      onRefresh();
    }
  };

  const handleReactivate = async (artistId: string, name: string | null) => {
    if (!confirm(`Reactivate ${name || "this artist"}? Their login will be restored, but their shop and listings stay hidden until republished.`)) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("admin-deactivate-artist", {
        body: { artistId, action: "reactivate" },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: "Artist reactivated", description: data?.logWarning });
      onRefresh();
    } catch (err) {
      toast({ title: "Failed", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  const handlePurge = async (edit: { artistId: string; confirmName: string; reason: string }) => {
    setPurging(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("admin-purge-artist", {
        body: { artistId: edit.artistId, confirmName: edit.confirmName, reason: edit.reason.trim() || null },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.storageCleanupWarning) {
        toast({ title: "Artist deleted, but storage cleanup had errors", description: data.storageCleanupWarning, variant: "destructive" });
      } else {
        toast({ title: "Artist permanently deleted", description: "Their listings, orders, account, and uploaded files are gone." });
      }
      setPurgeEdit(null);
      onRefresh();
    } catch (err) {
      toast({ title: "Failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setPurging(false);
    }
  };

  const handleToggleHeroOptOut = async (artistId: string, optOut: boolean) => {
    const { data, error } = await supabase
      .from("artist_accounts")
      .update({ hero_opt_out: optOut })
      .eq("user_id", artistId)
      .select("user_id");
    if (error || !data || data.length === 0) {
      toast({
        title: "Failed",
        description: error ? getErrorMessage(error) : "This artist's account record could not be found.",
        variant: "destructive",
      });
    } else {
      toast({ title: optOut ? "Hero opt-out set" : "Hero opt-out removed" });
      onRefresh();
    }
  };

  const handleUnbanForum = async (artistId: string, name: string | null) => {
    if (!confirm(`Restore forum access for ${name || "this artist"}?`)) return;
    // Admin-only RPC, not a direct update — authenticated no longer has UPDATE
    // on the forum_ban* columns for anyone but their own row (which admins
    // banning someone else's row obviously isn't).
    const { error } = await supabase.rpc("admin_set_forum_ban", {
      target_user_id: artistId,
      banned: false,
      // Postgres accepts NULL for this `text` param (only read when
      // banned=true) even though the generated Args type doesn't reflect it.
      reason: null as unknown as string,
    });
    if (error) {
      toast({ title: "Failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      toast({ title: `Forum access restored for ${name || "artist"}` });
      onRefresh();
    }
  };

  const displayedArtists = flaggedOnly
    ? sortedArtists.filter((a) => a.flags.length > 0)
    : sortedArtists;

  const flaggedCount = artists.filter((a) => a.flags.length > 0).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <p className="text-sm text-gray-500">{artists.length} artist{artists.length !== 1 ? "s" : ""}</p>
          {flaggedCount > 0 && (
            <button
              type="button"
              onClick={() => setFlaggedOnly((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                flaggedOnly
                  ? "bg-amber-500 text-white border-amber-500"
                  : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
              }`}
            >
              <AlertTriangle className="h-3 w-3" />
              {flaggedCount} flagged
            </button>
          )}
        </div>
        <div className="flex gap-1 bg-white rounded-lg p-1 border border-gray-100">
          {(["weekly", "monthly", "ytd", "allTime"] as RevenueFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => setRevenueFilter(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                revenueFilter === f ? "bg-[#4A90A4] text-white" : "text-gray-500 hover:text-gray-800"
              }`}
            >
              {f === "weekly" ? "7 Days" : f === "monthly" ? "30 Days" : f === "ytd" ? "Year to Date" : "All Time"}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        {artists.length === 0 ? (
          <p className="text-center text-gray-600 py-16 text-sm">No artists yet.</p>
        ) : displayedArtists.length === 0 ? (
          <p className="text-center text-gray-600 py-16 text-sm">No flagged artists.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {SORT_COLS.map(({ label, field }) => (
                  <th
                    key={label || "actions"}
                    onClick={field ? () => onToggleSort(field) : undefined}
                    className={`text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider ${field ? "cursor-pointer hover:text-gray-800 select-none" : ""}`}
                  >
                    {field ? (
                      <span className="inline-flex items-center gap-1">
                        {label}
                        {artistSort.field === field
                          ? artistSort.dir === "asc"
                            ? <ArrowUp className="h-3 w-3 text-[#4A90A4]" />
                            : <ArrowDown className="h-3 w-3 text-[#4A90A4]" />
                          : <ChevronsUpDown className="h-3 w-3 text-gray-300" />
                        }
                      </span>
                    ) : label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {displayedArtists.map((artist) => (
                <tr key={artist.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-800">
                    {artist.full_name || "—"}
                    {(artist.termsVersion ?? 0) < CURRENT_TERMS_VERSION ? (
                      <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-50 text-amber-600">
                        Terms v{artist.termsVersion ?? "none"} — blocked until updated
                      </span>
                    ) : (
                      <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600">
                        Terms v{artist.termsVersion}
                      </span>
                    )}
                    {artist.accountDeactivatedAt && (
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 text-xs bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                          <UserX size={10} /> Deactivated
                          <span className="text-red-400 ml-0.5">
                            · {formatDate(artist.accountDeactivatedAt)}
                          </span>
                        </span>
                        {artist.adminSuspendedReason && (
                          <p className="text-xs text-gray-400 pl-1 mt-0.5">
                            <span className="text-gray-300">Reason:</span> {artist.adminSuspendedReason}
                          </p>
                        )}
                      </div>
                    )}
                    {artist.adminSuspended && !artist.accountDeactivatedAt && (
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 text-xs bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                          <EyeOff size={10} /> Shop suspended
                        </span>
                        {artist.adminSuspendedReason && (
                          <p className="text-xs text-gray-400 pl-1 mt-0.5">
                            <span className="text-gray-300">Reason:</span> {artist.adminSuspendedReason}
                          </p>
                        )}
                      </div>
                    )}
                    {artist.forumBanned && (
                      <div className="mt-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                            <Ban size={10} /> Forum banned
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUnbanForum(artist.id, artist.full_name)}
                            className="text-xs text-[#4A90A4] hover:underline"
                          >
                            Restore access
                          </button>
                        </div>
                        {artist.forumBanReason && (
                          <p className="text-xs text-gray-400 pl-1">
                            <span className="text-gray-300">Note:</span> {artist.forumBanReason}
                          </p>
                        )}
                      </div>
                    )}
                    {artist.onBreak && (
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                          <Coffee size={10} /> On break
                          {artist.breakReturnsAt && (
                            <span className="text-amber-500 ml-0.5">
                              · returns {new Date(artist.breakReturnsAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                    {artist.heroOptOut ? (
                      <div className="flex items-center gap-2 mt-1">
                        <span className="inline-flex items-center gap-1 text-xs bg-gray-50 text-gray-500 border border-gray-200 px-2 py-0.5 rounded-full">
                          <EyeOff size={10} /> Hero opt-out
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleHeroOptOut(artist.id, false)}
                          className="text-xs text-[#4A90A4] hover:underline"
                        >
                          Remove opt-out
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleHeroOptOut(artist.id, true)}
                        className="text-xs text-gray-300 hover:text-gray-500 mt-1 block transition-colors"
                      >
                        Set hero opt-out
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {artist.store_name ? (
                      <Link to={`/artists/${artist.id}/shop`} className="text-[#4A90A4] hover:underline">
                        {artist.store_name}
                      </Link>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{artist.item_count}</td>
                  <td className="px-4 py-3">
                    <span className={`font-semibold ${artist.revenue[revenueFilter] > 0 ? "text-emerald-600" : "text-gray-500"}`}>
                      {fmt(artist.revenue[revenueFilter])}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {isRateActive(artist.customFeePercent, artist.customFeeExpiresAt) ? (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                            <Percent size={10} /> {artist.customFeePercent}%
                            {artist.customFeeExpiresAt && (
                              <span className="text-emerald-500 ml-0.5">
                                · until {new Date(artist.customFeeExpiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFeeEdit({
                              artistId: artist.id,
                              customFeePercent: String(artist.customFeePercent),
                              customFeeExpiresAt: artist.customFeeExpiresAt
                                ? new Date(artist.customFeeExpiresAt).toISOString().slice(0, 10)
                                : "",
                            })}
                            className="text-xs text-gray-400 hover:text-gray-600"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleClearFee(artist.id)}
                            className="text-xs text-gray-400 hover:text-red-500"
                          >
                            Clear
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-xs text-gray-400 whitespace-nowrap">Standard (15%)</span>
                          <button
                            type="button"
                            onClick={() => setFeeEdit({ artistId: artist.id, customFeePercent: "10", customFeeExpiresAt: "" })}
                            className="text-xs text-[#4A90A4] hover:underline"
                          >
                            Set custom
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {artist.rating !== null
                      ? <span className="font-medium">{artist.rating.toFixed(1)} <span className="text-yellow-500">★</span></span>
                      : <span className="text-gray-500">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <FlagCell flags={artist.flags} onResolve={onResolveFlag} />
                  </td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                    {artist.lastSaleAt ? formatDate(artist.lastSaleAt) : <span className="text-gray-500">—</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                    {artist.lastLoginAt ? formatRelativeTime(artist.lastLoginAt) : <span className="text-gray-500">Never</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(artist.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Link to={`/artists/${artist.id}/shop`} className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline">
                            View shop <ExternalLink className="h-3 w-3" />
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent>Preview this artist's public storefront.</TooltipContent>
                      </Tooltip>
                      {artist.accountDeactivatedAt ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => handleReactivate(artist.id, artist.full_name)}
                              className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
                            >
                              <UserCheck className="h-3 w-3" /> Reactivate
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-56">Restore login access. Does not automatically republish the shop or relist items — review and re-enable manually.</TooltipContent>
                        </Tooltip>
                      ) : (
                        <>
                          {artist.adminSuspended ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  onClick={() => handleRestoreShop(artist.id, artist.full_name)}
                                  className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
                                >
                                  <Eye className="h-3 w-3" /> Restore visibility
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>Make this shop publicly visible again.</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  onClick={() => setActionEdit({ artistId: artist.id, mode: "suspend", reason: "" })}
                                  className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-600"
                                >
                                  <EyeOff className="h-3 w-3" /> Suspend shop
                                </button>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-56">Hide this shop from public view. The artist can still log in — this only affects visibility. Reversible.</TooltipContent>
                            </Tooltip>
                          )}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => setActionEdit({ artistId: artist.id, mode: "deactivate", reason: "" })}
                                className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-red-600"
                              >
                                <UserX className="h-3 w-3" /> Deactivate
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-60">Hide the shop, remove all active listings from public view, and lock the artist out of their account. Reversible, but nothing auto-restores — listings must be manually republished after reactivating.</TooltipContent>
                          </Tooltip>
                        </>
                      )}
                      {mfaEnrolledIds?.has(artist.id) && artist.email && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => setMfaResetEmail(artist.email)}
                              className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-red-600"
                            >
                              <ShieldOff className="h-3 w-3" /> Reset 2FA
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-60">Removes this artist's two-factor authentication so they can log in with just their password. Use only after verifying their identity through another channel.</TooltipContent>
                        </Tooltip>
                      )}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => setPurgeEdit({ artistId: artist.id, confirmName: "", reason: "" })}
                            className="inline-flex items-center gap-1 text-xs text-gray-300 hover:text-red-700"
                          >
                            <Trash2 className="h-3 w-3" /> Permanently delete
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-60">Irreversibly deletes this artist and all their data. Cannot be undone. Intended for test/mock accounts only — use Deactivate for real artists.</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => setHistoryEdit({ artistId: artist.id, artistName: artist.full_name || artist.store_name || "this artist" })}
                            className="inline-flex items-center gap-1 text-xs text-gray-300 hover:text-[#4A90A4]"
                          >
                            <History className="h-3 w-3" /> View history
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-56">View the log of past account actions (suspensions, deactivations, deletions) and any admin notes on this account.</TooltipContent>
                      </Tooltip>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {feeEdit && (() => {
        const artist = artists.find(a => a.id === feeEdit.artistId);
        return (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-gray-800">Custom fee rate</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  for {artist?.store_name || artist?.full_name}
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">
                  Fee percentage
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="1"
                    value={feeEdit.customFeePercent}
                    onChange={e => setFeeEdit(prev => prev ? { ...prev, customFeePercent: e.target.value } : null)}
                    className="w-24 text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                  />
                  <span className="text-sm text-gray-500">% (standard is 15%)</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">
                  Expiry date <span className="text-gray-400">(optional — leave blank for no expiry)</span>
                </label>
                <input
                  type="date"
                  value={feeEdit.customFeeExpiresAt}
                  onChange={e => setFeeEdit(prev => prev ? { ...prev, customFeeExpiresAt: e.target.value } : null)}
                  min={new Date().toISOString().slice(0, 10)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                />
              </div>

              <div className="bg-[#EEF5F8] rounded-lg p-3">
                <p className="text-xs text-[#1A4A5C]">
                  On a $100 sale at {feeEdit.customFeePercent || 0}%: artist receives{" "}
                  <strong>${(100 - Number(feeEdit.customFeePercent || 0)).toFixed(2)}</strong>
                  {" "}and Artyssn earns{" "}
                  <strong>${Number(feeEdit.customFeePercent || 0).toFixed(2)}</strong>.
                </p>
              </div>

              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setFeeEdit(null)}
                  className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingFee || !feeEdit.customFeePercent}
                  onClick={() => handleSaveFee(feeEdit)}
                  className="text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  {savingFee ? "Saving…" : "Save rate"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {actionEdit && (() => {
        const artist = artists.find(a => a.id === actionEdit.artistId);
        const isDeactivate = actionEdit.mode === "deactivate";
        return (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-gray-800">
                  {isDeactivate ? "Deactivate artist" : "Suspend shop visibility"}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  for {artist?.store_name || artist?.full_name}
                </p>
              </div>

              <div className={`rounded-lg p-3 text-xs leading-relaxed ${isDeactivate ? "bg-red-50 border border-red-200 text-red-700" : "bg-amber-50 border border-amber-200 text-amber-700"}`}>
                {isDeactivate ? (
                  <>
                    This immediately hides the shop, marks all of their active listings as
                    removed, and locks them out of logging in. Past orders, reviews, and
                    payout records are untouched. This can be undone with "Reactivate" —
                    login is restored, but the shop and listings stay hidden until
                    manually republished.
                  </>
                ) : (
                  <>
                    This hides the shop from browse, search, and the artist directory
                    right away. The artist keeps their login but can't re-publish until
                    you restore visibility.
                  </>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Reason (required)</label>
                <textarea
                  value={actionEdit.reason}
                  onChange={e => setActionEdit(prev => prev ? { ...prev, reason: e.target.value } : null)}
                  placeholder="e.g. Repeated customer complaints about undelivered orders"
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
                  rows={3}
                  autoFocus
                />
              </div>

              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setActionEdit(null)}
                  className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingAction || !actionEdit.reason.trim()}
                  onClick={handleConfirmAction}
                  className="text-sm bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  {savingAction ? "Saving…" : isDeactivate ? "Deactivate artist" : "Suspend shop"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {historyEdit && (
        <DeletionHistoryModal
          artistId={historyEdit.artistId}
          artistName={historyEdit.artistName}
          onClose={() => setHistoryEdit(null)}
        />
      )}

      {mfaResetEmail && (
        <AdminMfaResetDialog
          email={mfaResetEmail}
          onClose={() => setMfaResetEmail(null)}
          onSuccess={() => {
            const resetArtist = artists.find((a) => a.email === mfaResetEmail);
            if (resetArtist) {
              setMfaEnrolledIds((prev) => {
                if (!prev) return prev;
                const next = new Set(prev);
                next.delete(resetArtist.id);
                return next;
              });
            }
            onRefresh();
          }}
        />
      )}

      {purgeEdit && (() => {
        const artist = artists.find(a => a.id === purgeEdit.artistId);
        const expectedName = (artist?.full_name || "").trim();
        const matches = expectedName.length > 0 && purgeEdit.confirmName.trim().toLowerCase() === expectedName.toLowerCase();
        return (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-red-700">Permanently delete artist</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {artist?.store_name || expectedName || "this artist"}
                </p>
              </div>

              <div className="rounded-lg p-3 text-xs leading-relaxed bg-red-50 border border-red-200 text-red-700">
                This cannot be undone. It permanently deletes:
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  <li>Every listing this artist has</li>
                  <li>Any order made up entirely of their items (orders that also contain another artist's items are left intact — only this artist's line items are removed from those)</li>
                  <li>Their reviews, messages, and forum activity</li>
                  <li>Their account and login, entirely</li>
                </ul>
                Use this for test/fake accounts only. For a real artist, use Deactivate instead —
                it keeps order and financial history intact.
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">
                  Reason <span className="text-gray-400">(optional — logged in audit trail)</span>
                </label>
                <textarea
                  value={purgeEdit.reason}
                  onChange={e => setPurgeEdit(prev => prev ? { ...prev, reason: e.target.value } : null)}
                  placeholder="e.g. Test account, GDPR deletion request"
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-400 placeholder:text-gray-300"
                  rows={2}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">
                  Type <strong>{expectedName || "the artist's name"}</strong> to confirm
                </label>
                <input
                  type="text"
                  value={purgeEdit.confirmName}
                  onChange={e => setPurgeEdit(prev => prev ? { ...prev, confirmName: e.target.value } : null)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-red-400"
                  autoFocus
                />
              </div>

              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setPurgeEdit(null)}
                  className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={purging || !matches}
                  onClick={() => handlePurge(purgeEdit)}
                  className="text-sm bg-red-700 hover:bg-red-800 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  {purging ? "Deleting…" : "Permanently delete"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default AdminArtistsTab;
