import { useEffect, useState, Fragment } from "react";
import { MessagingStats, ConversationRecord } from "@/hooks/useAdminData";
import LoadingSpinner from "@/components/LoadingSpinner";
import { MessageCircle, Clock, CheckCircle, AlertTriangle, Send, ChevronDown, ChevronRight, ArrowUp, ArrowDown, ChevronsUpDown } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { formatMonthYear } from "@/lib/dateUtils";

const fmtDuration = (mins: number | null): string => {
  if (mins === null) return "—";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};

type ContactTarget = {
  artistId: string;
  name: string;
};

type Props = {
  stats: MessagingStats | null;
  loading: boolean;
  fetchMessaging: () => void;
};

// ── Artist Response Summary sort ────────────────────────────────────────────

type ArtistSortField = "artist" | "conversations" | "responseRate" | "avgResponse" | "unanswered";
const ARTIST_SORT_COLS: { label: string; field: ArtistSortField | null }[] = [
  { label: "Artist",             field: "artist" },
  { label: "Conversations",      field: "conversations" },
  { label: "Response Rate",      field: "responseRate" },
  { label: "Avg First Response", field: "avgResponse" },
  { label: "Unanswered",         field: "unanswered" },
  { label: "",                   field: null },
];

// ── Conversation detail sort ────────────────────────────────────────────────

type ConvSortField = "artist" | "started" | "messages" | "firstResponse" | "status";
const CONV_SORT_COLS: { label: string; field: ConvSortField }[] = [
  { label: "Artist",         field: "artist" },
  { label: "Started",        field: "started" },
  { label: "Messages",       field: "messages" },
  { label: "First Response", field: "firstResponse" },
  { label: "Status",         field: "status" },
];

const sortHeader = <T extends string>(
  label: string,
  field: T,
  sort: { field: T; dir: "asc" | "desc" },
  onToggle: (field: T) => void,
) => (
  <th
    onClick={() => onToggle(field)}
    className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
  >
    <span className="inline-flex items-center gap-1">
      {label}
      {sort.field === field
        ? sort.dir === "asc"
          ? <ArrowUp className="h-3 w-3 text-[#4A90A4]" />
          : <ArrowDown className="h-3 w-3 text-[#4A90A4]" />
        : <ChevronsUpDown className="h-3 w-3 text-gray-300" />
      }
    </span>
  </th>
);

const AdminMessagesTab = ({ stats, loading, fetchMessaging }: Props) => {
  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(null);
  const [contactMessage, setContactMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [artistSort, setArtistSort] = useState<{ field: ArtistSortField; dir: "asc" | "desc" }>({ field: "unanswered", dir: "desc" });
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [convSort, setConvSort] = useState<{ field: ConvSortField; dir: "asc" | "desc" }>({ field: "started", dir: "desc" });

  useEffect(() => {
    if (!stats) fetchMessaging();
  }, []);

  const toggleArtistSort = (field: ArtistSortField) => {
    setArtistSort((prev) =>
      prev.field === field
        ? { field, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { field, dir: field === "artist" ? "asc" : "desc" }
    );
  };

  const toggleConvSort = (field: ConvSortField) => {
    setConvSort((prev) =>
      prev.field === field
        ? { field, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { field, dir: field === "artist" ? "asc" : "desc" }
    );
  };

  const handleSendMessage = async () => {
    if (!contactTarget || !contactMessage.trim()) return;
    setSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase.functions.invoke("notify-admin-message", {
        body: { artistId: contactTarget.artistId, message: contactMessage.trim() },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      if (error) throw error;
      toast({ title: "Message sent", description: `Emailed ${contactTarget.name}` });
      setContactTarget(null);
      setContactMessage("");
    } catch (err) {
      toast({ title: "Failed to send", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  if (loading || !stats) {
    return (
      <div className="flex justify-center items-center py-24">
        <LoadingSpinner />
      </div>
    );
  }

  const sortedByArtist = [...stats.byArtist].sort((a, b) => {
    const sign = artistSort.dir === "asc" ? 1 : -1;
    switch (artistSort.field) {
      case "artist":
        return sign * (a.storeName || a.artistName || "").localeCompare(b.storeName || b.artistName || "");
      case "conversations":
        return sign * (a.conversationCount - b.conversationCount);
      case "responseRate":
        return sign * (a.responseRate - b.responseRate);
      case "avgResponse":
        return sign * ((a.avgResponseMinutes ?? -1) - (b.avgResponseMinutes ?? -1));
      default:
        return sign * (a.unansweredCount - b.unansweredCount);
    }
  });

  // Group all conversations by month so the list isn't one giant scroll —
  // same pattern as the Revenue tab's Monthly Breakdown.
  const monthlyGroups = new Map<string, ConversationRecord[]>();
  for (const conv of stats.conversations) {
    const key = formatMonthYear(conv.createdAt);
    if (!monthlyGroups.has(key)) monthlyGroups.set(key, []);
    monthlyGroups.get(key)!.push(conv);
  }
  const monthlyConversations = [...monthlyGroups.entries()].sort(
    (a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime()
  );

  return (
  <div className="space-y-8">

    {/* Platform overview cards */}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {[
        {
          label: "Total Conversations",
          value: stats.totalConversations.toLocaleString(),
          note: `${stats.conversationsLast30Days} in last 30 days`,
          icon: MessageCircle,
          color: "border-l-[#4A90A4]",
        },
        {
          label: "Avg First Response",
          value: fmtDuration(stats.avgFirstResponseMinutes),
          note: "from first customer message",
          icon: Clock,
          color: stats.avgFirstResponseMinutes && stats.avgFirstResponseMinutes > 1440
            ? "border-l-amber-400"
            : "border-l-emerald-400",
        },
        {
          label: "Response Rate",
          value: `${stats.responseRate}%`,
          note: "conversations with any artist reply",
          icon: CheckCircle,
          color: stats.responseRate >= 80 ? "border-l-emerald-400" : "border-l-amber-400",
        },
        {
          label: "Unanswered > 24h",
          value: stats.unansweredOver24h.toString(),
          note: `${stats.unansweredOver72h} over 72h`,
          icon: AlertTriangle,
          color: stats.unansweredOver24h > 0 ? "border-l-red-400" : "border-l-emerald-400",
        },
      ].map(({ label, value, note, icon: Icon, color }) => (
        <div key={label} className={`bg-white rounded-xl border border-gray-100 border-l-4 ${color} p-5`}>
          <div className="flex items-center gap-2 mb-2">
            <Icon size={14} className="text-gray-400" />
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
          </div>
          <p className="text-2xl font-bold text-gray-800 mb-1">{value}</p>
          <p className="text-xs text-gray-400">{note}</p>
        </div>
      ))}
    </div>

    {/* Per-artist response summary */}
    <div>
      <h3 className="text-sm font-semibold text-gray-700 mb-3">Artist Response Summary</h3>
      <p className="text-xs text-gray-400 mb-3">
        Sorted by unanswered conversations — artists at the top may need a check-in.
        No message content is shown here.
      </p>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {ARTIST_SORT_COLS.map(({ label, field }) =>
                field
                  ? <Fragment key={field}>{sortHeader(label, field, artistSort, toggleArtistSort)}</Fragment>
                  : <th key="actions" className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider" />
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {sortedByArtist.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">
                  No messaging data yet
                </td>
              </tr>
            ) : sortedByArtist.map((artist) => (
              <tr key={artist.artistId} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-medium text-gray-800">
                  {artist.storeName || artist.artistName || "Unknown Artist"}
                  {artist.storeName && artist.artistName && (
                    <span className="text-xs text-gray-400 ml-1">· {artist.artistName}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{artist.conversationCount}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full ${
                    artist.responseRate >= 80
                      ? "bg-emerald-50 text-emerald-700"
                      : artist.responseRate >= 50
                      ? "bg-amber-50 text-amber-700"
                      : "bg-red-50 text-red-700"
                  }`}>
                    {artist.responseRate}%
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600 font-mono text-xs">
                  {fmtDuration(artist.avgResponseMinutes)}
                </td>
                <td className="px-4 py-3">
                  {artist.unansweredCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-red-50 text-red-700">
                      <AlertTriangle size={10} /> {artist.unansweredCount}
                    </span>
                  ) : (
                    <span className="text-xs text-emerald-600">✓ All answered</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setContactTarget({
                        artistId: artist.artistId,
                        name: artist.storeName || artist.artistName || "this artist",
                      });
                      setContactMessage("");
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline"
                  >
                    <Send size={11} /> Message
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>

    {/* Conversations by month */}
    <div>
      <h3 className="text-sm font-semibold text-gray-700 mb-3">Conversations by Month</h3>
      <p className="text-xs text-gray-400 mb-3">
        Click a month to see individual conversations — timestamps and response status only, no content.
      </p>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        {monthlyConversations.length === 0 ? (
          <p className="text-center text-gray-400 py-12 text-sm">No conversations yet</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Month", "Conversations", "Answered", "Avg First Response"].map((h) => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {monthlyConversations.map(([month, convs]) => {
                const isOpen = expandedMonth === month;
                const answered = convs.filter((c) => c.hasArtistReply);
                const times = answered.map((c) => c.firstResponseMinutes).filter((m): m is number => m !== null);
                const avgMinutes = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;

                const sortedConvs = [...convs].sort((a, b) => {
                  const sign = convSort.dir === "asc" ? 1 : -1;
                  switch (convSort.field) {
                    case "artist":
                      return sign * (a.storeName || a.artistName || "").localeCompare(b.storeName || b.artistName || "");
                    case "messages":
                      return sign * (a.messageCount - b.messageCount);
                    case "firstResponse":
                      return sign * ((a.firstResponseMinutes ?? -1) - (b.firstResponseMinutes ?? -1));
                    case "status":
                      return sign * (Number(a.hasArtistReply) - Number(b.hasArtistReply));
                    default:
                      return sign * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
                  }
                });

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
                      <td className="px-5 py-3 text-gray-600">{convs.length}</td>
                      <td className="px-5 py-3 text-gray-600">{answered.length} / {convs.length}</td>
                      <td className="px-5 py-3 text-gray-600 font-mono text-xs">{fmtDuration(avgMinutes)}</td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={4} className="bg-gray-50 px-5 py-4">
                          <table className="w-full text-xs bg-white rounded-lg border border-gray-100 overflow-hidden">
                            <thead className="bg-gray-50 border-b border-gray-100">
                              <tr>
                                {CONV_SORT_COLS.map(({ label, field }) => (
                                  <Fragment key={field}>{sortHeader(label, field, convSort, toggleConvSort)}</Fragment>
                                ))}
                                <th className="text-left px-3 py-2 font-medium text-gray-500 uppercase tracking-wider" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                              {sortedConvs.map((conv) => {
                                const ageHours = (Date.now() - new Date(conv.createdAt).getTime()) / 3600000;
                                const isUrgent = !conv.hasArtistReply && ageHours > 24;
                                return (
                                  <tr key={conv.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-3 py-2 font-medium text-gray-800">
                                      {conv.storeName || conv.artistName || "Unknown"}
                                    </td>
                                    <td className="px-3 py-2 text-gray-500">
                                      {new Date(conv.createdAt).toLocaleDateString()}
                                    </td>
                                    <td className="px-3 py-2 text-gray-600">{conv.messageCount}</td>
                                    <td className="px-3 py-2 text-gray-600 font-mono">
                                      {fmtDuration(conv.firstResponseMinutes)}
                                    </td>
                                    <td className="px-3 py-2">
                                      {conv.hasArtistReply ? (
                                        <span className="text-emerald-600 flex items-center gap-1">
                                          <CheckCircle size={11} /> Replied
                                        </span>
                                      ) : isUrgent ? (
                                        <span className="text-red-600 flex items-center gap-1">
                                          <AlertTriangle size={11} /> No reply · {Math.round(ageHours)}h
                                        </span>
                                      ) : (
                                        <span className="text-amber-600">Awaiting reply</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2">
                                      {isUrgent && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setContactTarget({
                                              artistId: conv.artistId,
                                              name: conv.storeName || conv.artistName || "this artist",
                                            });
                                            setContactMessage("");
                                          }}
                                          className="inline-flex items-center gap-1 text-[#4A90A4] hover:underline"
                                        >
                                          <Send size={11} /> Message
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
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

    {contactTarget && (
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-gray-800">Message artist</h3>
            <p className="text-xs text-gray-500 mt-0.5">to {contactTarget.name}</p>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1.5">Your message</label>
            <textarea
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
              placeholder="e.g. Hi — just checking in, you have a few customer messages waiting for a reply..."
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
              rows={5}
              autoFocus
            />
            <p className="text-xs text-gray-400 mt-1">
              Sent by email — the artist's reply goes to support@artyssn.com.
            </p>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setContactTarget(null)}
              className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={sending || !contactMessage.trim()}
              onClick={handleSendMessage}
              className="text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-4 py-2 rounded-lg disabled:opacity-50"
            >
              {sending ? "Sending…" : "Send message"}
            </button>
          </div>
        </div>
      </div>
    )}
  </div>
  );
};

export default AdminMessagesTab;
