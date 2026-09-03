import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Package, Plus, ArrowRight, Eye } from "lucide-react";
import type { RecentListing } from "@/pages/ArtistDashboard";

type RecentListingsProps = {
  recentListings: RecentListing[];
};

const RecentListings = ({ recentListings }: RecentListingsProps) => {
  return (
    <div className="bg-white rounded-lg shadow-sm p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-[1.7rem] font-semibold text-[#4A90A4]">
          Recent Listings
        </h2>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/artist/listings" className="flex items-center gap-1 text-[#4A90A4]">
            View All <ArrowRight size={14} />
          </Link>
        </Button>
      </div>

      {recentListings.length === 0 ? (
        <div className="text-center py-8 text-gray-600">
          <Package size={40} className="mx-auto mb-3 opacity-40" />
          <p className="mb-4">No listings yet</p>
          <Button className="bg-[#4A90A4] hover:bg-[#62A8BC]" asChild>
            <Link to="/artist/listings">
              <Plus size={16} className="mr-2" /> Add Your First Item
            </Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {recentListings.map((item) => (
            <Link
              key={item.id}
              to={`/product/${item.id}`}
              className="flex items-center gap-4 p-3 rounded-lg hover:bg-[#EEF5F8] transition-colors group"
            >
              <div className="w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                    <Package size={20} />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-800 truncate group-hover:text-[#4A90A4] transition-colors">{item.title}</p>
                <p className="text-sm text-gray-500">{item.category}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-semibold text-[#4A90A4]">${item.price.toFixed(2)}</p>
                <div className="flex items-center gap-1 text-xs text-gray-600 justify-end">
                  <Eye size={11} /> {item.view_count || 0}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default RecentListings;
