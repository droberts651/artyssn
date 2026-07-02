import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, ArrowUp, ArrowDown, ChevronsUpDown, AlertTriangle, X, Ban, Coffee } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { Artist, ArtistSortField, PerformanceFlag, RevenueFilter, fmt } from "@/hooks/useAdminData";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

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
  { label: "Rating",    field: "rating" },
  { label: "Flags",     field: "flagged" },
  { label: "Last Sale", field: "lastSale" },
  { label: "Joined",    field: "joined" },
  { label: "",          field: null },
];

const AdminArtistsTab = ({
  artists, sortedArtists, artistSort, onToggleSort,
  revenueFilter, setRevenueFilter, onResolveFlag, onRefresh,
}: Props) => {
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const handleUnbanForum = async (artistId: string, name: string | null) => {
    if (!confirm(`Restore forum access for ${name || "this artist"}?`)) return;
    const { error } = await supabase
      .from("profiles")
      .update({ forum_banned: false, forum_ban_reason: null, forum_banned_by: null, forum_banned_at: null })
      .eq("id", artistId);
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
                  </td>
                  <td className="px-4 py-3 text-gray-600">{artist.store_name || "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{artist.item_count}</td>
                  <td className="px-4 py-3">
                    <span className={`font-semibold ${artist.revenue[revenueFilter] > 0 ? "text-emerald-600" : "text-gray-500"}`}>
                      {fmt(artist.revenue[revenueFilter])}
                    </span>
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
                  <td className="px-4 py-3 text-gray-500">{formatDate(artist.created_at)}</td>
                  <td className="px-4 py-3">
                    <Link to={`/artists/${artist.id}`} className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline">
                      View shop <ExternalLink className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default AdminArtistsTab;
