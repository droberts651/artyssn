import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { Listing } from "@/hooks/useAdminData";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Props = { listings: Listing[] };

type DateFilter = "all" | "7d" | "30d" | "90d";

const DATE_FILTERS: { label: string; value: DateFilter }[] = [
  { label: "All time", value: "all" },
  { label: "Last 7 days", value: "7d" },
  { label: "Last 30 days", value: "30d" },
  { label: "Last 90 days", value: "90d" },
];

const DATE_FILTER_DAYS: Record<DateFilter, number | null> = {
  all: null, "7d": 7, "30d": 30, "90d": 90,
};

const AdminListingsTab = ({ listings }: Props) => {
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [artistFilter, setArtistFilter] = useState("all");

  const categories = useMemo(
    () => [...new Set(listings.map((l) => l.category).filter((c): c is string => !!c))].sort(),
    [listings],
  );

  const artists = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of listings) {
      if (!map.has(l.artist_id)) map.set(l.artist_id, l.artist_name || "Unknown artist");
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [listings]);

  const filteredListings = useMemo(() => {
    const days = DATE_FILTER_DAYS[dateFilter];
    const cutoff = days !== null ? Date.now() - days * 24 * 60 * 60 * 1000 : null;
    return listings.filter((l) => {
      if (cutoff !== null && new Date(l.created_at).getTime() < cutoff) return false;
      if (categoryFilter !== "all" && l.category !== categoryFilter) return false;
      if (artistFilter !== "all" && l.artist_id !== artistFilter) return false;
      return true;
    });
  }, [listings, dateFilter, categoryFilter, artistFilter]);

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <p className="text-sm text-gray-500">
          {filteredListings.length} of {listings.length} listing{listings.length !== 1 ? "s" : ""}
        </p>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex gap-1 bg-white rounded-lg p-1 border border-gray-100">
            {DATE_FILTERS.map(({ label, value }) => (
              <button
                key={value}
                onClick={() => setDateFilter(value)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  dateFilter === value ? "bg-[#4A90A4] text-white" : "text-gray-500 hover:text-gray-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-40 h-9 text-xs bg-white">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>{cat}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={artistFilter} onValueChange={setArtistFilter}>
            <SelectTrigger className="w-40 h-9 text-xs bg-white">
              <SelectValue placeholder="Artist" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All artists</SelectItem>
              {artists.map(([id, name]) => (
                <SelectItem key={id} value={id}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        {listings.length === 0 ? (
          <p className="text-center text-gray-600 py-16 text-sm">No active listings.</p>
        ) : filteredListings.length === 0 ? (
          <p className="text-center text-gray-600 py-16 text-sm">No listings match these filters.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Item", "Artist", "Category", "Price", "Listed", ""].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredListings.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {item.image_url && (
                        <img src={item.image_url} alt={item.title} loading="lazy" className="w-9 h-9 rounded object-cover flex-shrink-0" />
                      )}
                      <span className="font-medium text-gray-800 line-clamp-1">{item.title}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{item.artist_name || "—"}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{item.category || "—"}</td>
                  <td className="px-4 py-3 font-semibold text-gray-800">${item.price.toFixed(2)}</td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{formatDate(item.created_at)}</td>
                  <td className="px-4 py-3">
                    <Link to={`/product/${item.id}`} className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline">
                      View <ExternalLink className="h-3 w-3" />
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

export default AdminListingsTab;
