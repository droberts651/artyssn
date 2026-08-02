import { Link } from "react-router-dom";
import { Package, Eye, DollarSign, ShoppingBag } from "lucide-react";
import type { Stats } from "@/pages/ArtistDashboard";

type DashboardStatsRowProps = {
  stats: Stats;
};

const DashboardStatsRow = ({ stats }: DashboardStatsRowProps) => {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      <Link to="/artist/listings" className="bg-white rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md hover:bg-[#EEF5F8] transition-all">
        <div className="w-12 h-12 bg-[#C2E0EA] rounded-full flex items-center justify-center flex-shrink-0">
          <Package size={22} className="text-[#4A90A4]" />
        </div>
        <div>
          <p className="text-2xl font-bold text-[#4A90A4]">{stats.totalListings}</p>
          <p className="text-sm text-gray-500">Listings</p>
        </div>
      </Link>

      <Link to="/artist/analytics" className="bg-white rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md hover:bg-[#EEF5F8] transition-all">
        <div className="w-12 h-12 bg-[#C2E0EA] rounded-full flex items-center justify-center flex-shrink-0">
          <Eye size={22} className="text-[#4A90A4]" />
        </div>
        <div>
          <p className="text-2xl font-bold text-[#4A90A4]">{stats.totalViews}</p>
          <p className="text-sm text-gray-500">Total Views</p>
        </div>
      </Link>

      <Link to="/artist/financials" className="bg-white rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md hover:bg-[#EEF5F8] transition-all">
        <div className="w-12 h-12 bg-[#C2E0EA] rounded-full flex items-center justify-center flex-shrink-0">
          <DollarSign size={22} className="text-[#4A90A4]" />
        </div>
        <div>
          <p className="text-2xl font-bold text-[#4A90A4]">${stats.totalRevenue.toFixed(2)}</p>
          <p className="text-sm text-gray-500">Net Earnings</p>
          <p className="text-xs text-gray-600">after fees & shipping</p>
        </div>
      </Link>

      <Link to="/artist/orders" className={`rounded-lg shadow-sm p-5 flex items-center gap-4 hover:shadow-md transition-all ${stats.pendingOrders > 0 ? "bg-[#1A4A5C] hover:bg-[#1A4A5C]/90" : "bg-white hover:bg-[#EEF5F8]"}`}>
        <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${stats.pendingOrders > 0 ? "bg-white/20" : "bg-[#C2E0EA]"}`}>
          <ShoppingBag size={22} className={stats.pendingOrders > 0 ? "text-white" : "text-[#4A90A4]"} />
        </div>
        <div>
          <p className={`text-2xl font-bold ${stats.pendingOrders > 0 ? "text-white" : "text-[#4A90A4]"}`}>{stats.pendingOrders}</p>
          <p className={`text-sm ${stats.pendingOrders > 0 ? "text-white/70" : "text-gray-500"}`}>Pending Orders</p>
        </div>
      </Link>
    </div>
  );
};

export default DashboardStatsRow;
