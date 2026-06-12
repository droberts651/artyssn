import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { Listing, fmt } from "@/hooks/useAdminData";

type Props = { listings: Listing[] };

const AdminListingsTab = ({ listings }: Props) => (
  <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
    {listings.length === 0 ? (
      <p className="text-center text-gray-400 py-16 text-sm">No active listings.</p>
    ) : (
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-100">
          <tr>
            {["Item", "Artist", "Category", "Price", "Listed", ""].map((h) => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {listings.map((item) => (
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
              <td className="px-4 py-3 font-semibold text-gray-800">{fmt(item.price)}</td>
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
);

export default AdminListingsTab;
