import { useEffect } from "react";
import { MessagingStats } from "@/hooks/useAdminData";
import LoadingSpinner from "@/components/LoadingSpinner";
import { MessageCircle, Clock, CheckCircle, AlertTriangle } from "lucide-react";

const fmtDuration = (mins: number | null): string => {
  if (mins === null) return "—";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};

type Props = {
  stats: MessagingStats | null;
  loading: boolean;
  fetchMessaging: () => void;
};

const AdminMessagesTab = ({ stats, loading, fetchMessaging }: Props) => {
  useEffect(() => {
    if (!stats) fetchMessaging();
  }, []);

  if (loading || !stats) {
    return (
      <div className="flex justify-center items-center py-24">
        <LoadingSpinner />
      </div>
    );
  }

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
              {["Artist", "Conversations", "Response Rate", "Avg First Response", "Unanswered"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {stats.byArtist.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400 text-sm">
                  No messaging data yet
                </td>
              </tr>
            ) : stats.byArtist.map((artist) => (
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>

    {/* Recent conversations list — metadata only */}
    <div>
      <h3 className="text-sm font-semibold text-gray-700 mb-3">Recent Conversations</h3>
      <p className="text-xs text-gray-400 mb-3">
        Most recent 50 conversations — timestamps and response status only, no content.
      </p>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {["Artist", "Started", "Messages", "First Response", "Status"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {stats.recentConversations.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400 text-sm">
                  No conversations yet
                </td>
              </tr>
            ) : stats.recentConversations.map((conv) => {
              const ageHours = (Date.now() - new Date(conv.createdAt).getTime()) / 3600000;
              const isUrgent = !conv.hasArtistReply && ageHours > 24;
              return (
                <tr key={conv.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-800">
                    {conv.storeName || conv.artistName || "Unknown"}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {new Date(conv.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{conv.messageCount}</td>
                  <td className="px-4 py-3 text-gray-600 font-mono text-xs">
                    {fmtDuration(conv.firstResponseMinutes)}
                  </td>
                  <td className="px-4 py-3">
                    {conv.hasArtistReply ? (
                      <span className="text-xs text-emerald-600 flex items-center gap-1">
                        <CheckCircle size={11} /> Replied
                      </span>
                    ) : isUrgent ? (
                      <span className="text-xs text-red-600 flex items-center gap-1">
                        <AlertTriangle size={11} /> No reply · {Math.round(ageHours)}h
                      </span>
                    ) : (
                      <span className="text-xs text-amber-600">Awaiting reply</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  </div>
  );
};

export default AdminMessagesTab;
