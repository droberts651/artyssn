import { Link } from "react-router-dom";
import { ExternalLink, ArrowUp, ArrowDown, ChevronsUpDown } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { Artist, ArtistSortField, RevenueFilter, fmt } from "@/hooks/useAdminData";

type Props = {
  artists: Artist[];
  sortedArtists: Artist[];
  artistSort: { field: ArtistSortField; dir: "asc" | "desc" };
  onToggleSort: (field: ArtistSortField) => void;
  revenueFilter: RevenueFilter;
  setRevenueFilter: (f: RevenueFilter) => void;
};

const SORT_COLS: { label: string; field: ArtistSortField | null }[] = [
  { label: "Artist",    field: "name" },
  { label: "Store",     field: null },
  { label: "Listings",  field: "listings" },
  { label: "Revenue",   field: "revenue" },
  { label: "Rating",    field: "rating" },
  { label: "Last Sale", field: "lastSale" },
  { label: "Joined",    field: "joined" },
  { label: "",          field: null },
];

const AdminArtistsTab = ({ artists, sortedArtists, artistSort, onToggleSort, revenueFilter, setRevenueFilter }: Props) => (
  <div>
    <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
      <p className="text-sm text-gray-500">{artists.length} artist{artists.length !== 1 ? "s" : ""}</p>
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
        <p className="text-center text-gray-400 py-16 text-sm">No artists yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {SORT_COLS.map(({ label, field }) => (
                <th
                  key={label || "actions"}
                  onClick={field ? () => onToggleSort(field) : undefined}
                  className={`text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider ${field ? "cursor-pointer hover:text-gray-700 select-none" : ""}`}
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
            {sortedArtists.map((artist) => (
              <tr key={artist.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-medium text-gray-800">{artist.full_name || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{artist.store_name || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{artist.item_count}</td>
                <td className="px-4 py-3">
                  <span className={`font-semibold ${artist.revenue[revenueFilter] > 0 ? "text-emerald-600" : "text-gray-300"}`}>
                    {fmt(artist.revenue[revenueFilter])}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {artist.rating !== null
                    ? <span className="font-medium">{artist.rating.toFixed(1)} <span className="text-yellow-500">★</span></span>
                    : <span className="text-gray-300">—</span>}
                </td>
                <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                  {artist.lastSaleAt ? formatDate(artist.lastSaleAt) : <span className="text-gray-300">—</span>}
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

export default AdminArtistsTab;
