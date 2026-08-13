import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";
import {
  LayoutDashboard, ShoppingBag, Users, Star,
  TrendingUp, Package, Flag, Lightbulb, RotateCcw, DollarSign, KeyRound, Image, MessageCircle, ClipboardList, MessageSquare, Activity, ShieldCheck, Inbox, HardDrive,
} from "lucide-react";
import { useAdminData, Tab, Stats, fmt } from "@/hooks/useAdminData";
import AdminOverviewTab from "@/components/admin/AdminOverviewTab";
import AdminRevenueTab from "@/components/admin/AdminRevenueTab";
import AdminFinancialsTab from "@/components/admin/AdminFinancialsTab";
import AdminOrdersTab from "@/components/admin/AdminOrdersTab";
import AdminListingsTab from "@/components/admin/AdminListingsTab";
import AdminArtistsTab from "@/components/admin/AdminArtistsTab";
import AdminReviewsTab from "@/components/admin/AdminReviewsTab";
import AdminFeatureRequestsTab from "@/components/admin/AdminFeatureRequestsTab";
import AdminBugReportsTab from "@/components/admin/AdminBugReportsTab";
import AdminReturnsTab from "@/components/admin/AdminReturnsTab";
import AdminInviteCodesTab from "@/components/admin/AdminInviteCodesTab";
import AdminHeroImagesTab from "@/components/admin/AdminHeroImagesTab";
import AdminMessagesTab from "@/components/admin/AdminMessagesTab";
import AdminApplicationsTab from "@/components/admin/AdminApplicationsTab";
import AdminForumTab from "@/components/admin/AdminForumTab";
import AdminTrafficTab from "@/components/admin/AdminTrafficTab";
import AdminSecurityTab from "@/components/admin/AdminSecurityTab";
import AdminInboxTab from "@/components/admin/AdminInboxTab";
import AdminStorageTab from "@/components/admin/AdminStorageTab";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "overview",         label: "Overview",         icon: LayoutDashboard },
  { id: "inbox",            label: "Inbox",            icon: Inbox },
  { id: "revenue",          label: "Revenue",          icon: TrendingUp },
  { id: "financials",       label: "Financials",       icon: DollarSign },
  { id: "orders",           label: "Orders",           icon: ShoppingBag },
  { id: "listings",         label: "Listings",         icon: Package },
  { id: "artists",          label: "Artists",          icon: Users },
  { id: "reviews",          label: "Reviews",          icon: Star },
  { id: "feature-requests", label: "Feature Requests", icon: Lightbulb },
  { id: "bug-reports",      label: "Bug Reports",      icon: Flag },
  { id: "returns",          label: "Returns",          icon: RotateCcw },
  { id: "applications",     label: "Applications",     icon: ClipboardList },
  { id: "invite-codes",     label: "Invite Codes",     icon: KeyRound },
  { id: "hero-images",      label: "Hero Images",      icon: Image },
  { id: "messages",         label: "Messages",         icon: MessageCircle },
  { id: "forum",            label: "Forum",            icon: MessageSquare },
  { id: "traffic",          label: "Traffic",          icon: Activity },
  { id: "security",         label: "Security",         icon: ShieldCheck },
  { id: "storage",          label: "Storage",          icon: HardDrive },
];

type AlertLevel = "red" | "amber" | "blue";
type AlertConfig = { count: number; level: AlertLevel } | null;

const ALERT_STYLES: Record<AlertLevel, { tab: string; badge: string }> = {
  red:   { tab: "bg-red-50 text-red-700 hover:bg-red-100",       badge: "bg-red-500" },
  amber: { tab: "bg-amber-50 text-amber-700 hover:bg-amber-100", badge: "bg-amber-500" },
  blue:  { tab: "bg-blue-50 text-blue-700 hover:bg-blue-100",    badge: "bg-blue-500" },
};

const buildOverviewCards = (stats: Stats) => [
  { label: "Total Revenue",     value: fmt(stats.totalRevenueCents),        icon: TrendingUp,  note: "non-cancelled orders", tab: "revenue"          as Tab },
  { label: "Platform Revenue",  value: fmt(stats.platformRevenueCents),     icon: TrendingUp,  note: "Artyssn's share",      tab: "revenue"          as Tab },
  { label: "Total Orders",      value: stats.orderCount.toString(),          icon: ShoppingBag, note: "all time",             tab: "orders"           as Tab },
  { label: "Active Listings",   value: stats.listingCount.toString(),        icon: Package,     note: "currently live",       tab: "listings"         as Tab },
  { label: "Artists",           value: stats.artistCount.toString(),         icon: Users,       note: "registered",           tab: "artists"          as Tab },
  { label: "Reviews",           value: stats.reviewCount.toString(),         icon: Star,        note: "all products",         tab: "reviews"          as Tab },
  { label: "Feature Requests",  value: stats.featureRequestCount.toString(), icon: Lightbulb,   note: "from artists",         tab: "feature-requests" as Tab },
  { label: "Bug Reports",       value: stats.feedbackCount.toString(),       icon: Flag,        note: "open + in review",     tab: "bug-reports"      as Tab },
  { label: "Returns",           value: stats.returnCount.toString(),         icon: RotateCcw,   note: "all time",             tab: "returns"          as Tab },
  { label: "Pending Applications", value: stats.pendingApplicationCount.toString(), icon: ClipboardList, note: "awaiting review", tab: "applications" as Tab },
  {
    label: "Forum Posts",
    value: stats.forumPostCount.toString(),
    icon: stats.forumFlagCount > 0 ? Flag : MessageSquare,
    note: stats.forumFlagCount > 0 ? `${stats.forumFlagCount} pending report${stats.forumFlagCount !== 1 ? "s" : ""}` : "community discussions",
    tab: "forum" as Tab,
  },
];

const AdminDashboard = () => {
  const { profile, isAdmin } = useAuthStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("overview");

  const {
    isLoading, stats, orders, artists, reviews, feedbacks, listings, featureRequests, returns, forumPosts, forumFlags, moderationLog,
    filteredOrders, sortedArtists, monthlyRevenue, orderArtistsMap,
    orderFilter, setOrderFilter,
    revenueFilter, setRevenueFilter,
    artistSort, toggleArtistSort,
    updatingOrderId,
    updateOrderStatus, updateFeedbackStatus, deleteReview, approveDamageClaim, denyDamageClaim, resolveFlag, fetchAll,
    financialsData, financialsLoading, fetchFinancials,
    messagingStats, messagingLoading, fetchMessaging,
    applications, applicationsLoading, processingApplicationId, fetchApplications, approveApplication, declineApplication, requestApplicationInfo,
  } = useAdminData();

  useEffect(() => {
    if (profile && !isAdmin()) navigate("/unauthorized");
  }, [profile, isAdmin, navigate]);

  const alertForTab = (id: Tab): AlertConfig => {
    switch (id) {
      case "applications":
        return stats.pendingApplicationCount > 0
          ? { count: stats.pendingApplicationCount, level: "amber" } : null;
      case "orders":
        return stats.pendingOrderCount > 0
          ? { count: stats.pendingOrderCount, level: "amber" } : null;
      case "returns":
        return stats.pendingReturnCount > 0
          ? { count: stats.pendingReturnCount, level: "red" } : null;
      case "messages":
        return stats.unansweredMessagesOver24h > 0
          ? { count: stats.unansweredMessagesOver24h, level: "red" } : null;
      case "forum":
        return stats.forumFlagCount > 0
          ? { count: stats.forumFlagCount, level: "amber" } : null;
      case "feature-requests":
        return stats.featureRequestCount > 0
          ? { count: stats.featureRequestCount, level: "blue" } : null;
      case "inbox":
        return stats.unreadInboxCount > 0
          ? { count: stats.unreadInboxCount, level: "amber" } : null;
      default:
        return null;
    }
  };

  if (!profile || isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-neutral-200 flex items-center justify-center">
          <LoadingSpinner />
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-6xl">

          <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">Admin Dashboard</h1>
          <p className="text-gray-700 mb-8">Platform overview and management</p>

          <div className="flex flex-wrap gap-1 mb-8 bg-white rounded-xl p-1 border border-gray-100">
            {TABS.map(({ id, label, icon: Icon }) => {
              const isActive = tab === id;
              const alert = alertForTab(id);
              const alertStyle = alert ? ALERT_STYLES[alert.level] : null;

              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`relative flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#4A90A4] text-white"
                      : alertStyle
                      ? alertStyle.tab
                      : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                  {alert && !isActive && (
                    <span className={`absolute -top-1 -right-1 min-w-[16px] h-4 ${alertStyle!.badge} text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1`}>
                      {alert.count > 9 ? "9+" : alert.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {tab === "overview" && (
            <AdminOverviewTab stats={stats} cards={buildOverviewCards(stats)} onNavigate={setTab} />
          )}
          {tab === "inbox" && (
            <AdminInboxTab />
          )}
          {tab === "revenue" && (
            <AdminRevenueTab stats={stats} orders={orders} monthlyRevenue={monthlyRevenue} orderArtistsMap={orderArtistsMap} />
          )}
          {tab === "financials" && (
            <AdminFinancialsTab
              financialsData={financialsData}
              financialsLoading={financialsLoading}
              fetchFinancials={fetchFinancials}
            />
          )}
          {tab === "orders" && (
            <AdminOrdersTab
              filteredOrders={filteredOrders}
              orderFilter={orderFilter}
              setOrderFilter={setOrderFilter}
              updatingOrderId={updatingOrderId}
              onUpdateStatus={updateOrderStatus}
            />
          )}
          {tab === "listings" && (
            <AdminListingsTab listings={listings} />
          )}
          {tab === "artists" && (
            <AdminArtistsTab
              artists={artists}
              sortedArtists={sortedArtists}
              artistSort={artistSort}
              onToggleSort={toggleArtistSort}
              revenueFilter={revenueFilter}
              setRevenueFilter={setRevenueFilter}
              onResolveFlag={resolveFlag}
              onRefresh={fetchAll}
            />
          )}
          {tab === "reviews" && (
            <AdminReviewsTab reviews={reviews} onDelete={deleteReview} />
          )}
          {tab === "feature-requests" && (
            <AdminFeatureRequestsTab featureRequests={featureRequests} onRefresh={fetchAll} />
          )}
          {tab === "bug-reports" && (
            <AdminBugReportsTab feedbacks={feedbacks} onUpdateStatus={updateFeedbackStatus} />
          )}
          {tab === "returns" && (
            <AdminReturnsTab
              returns={returns}
              onViewOrder={() => { setTab("orders"); setOrderFilter("return_requested"); }}
              onApproveClaim={approveDamageClaim}
              onDenyClaim={denyDamageClaim}
            />
          )}
          {tab === "applications" && (
            <AdminApplicationsTab
              applications={applications}
              loading={applicationsLoading}
              processingId={processingApplicationId}
              fetchApplications={fetchApplications}
              onApprove={approveApplication}
              onDecline={declineApplication}
              onRequestInfo={requestApplicationInfo}
            />
          )}
          {tab === "invite-codes" && (
            <AdminInviteCodesTab />
          )}
          {tab === "hero-images" && (
            <AdminHeroImagesTab />
          )}
          {tab === "messages" && (
            <AdminMessagesTab
              stats={messagingStats}
              loading={messagingLoading}
              fetchMessaging={fetchMessaging}
            />
          )}
          {tab === "forum" && (
            <AdminForumTab posts={forumPosts} flags={forumFlags} moderationLog={moderationLog} onRefresh={fetchAll} />
          )}
          {tab === "traffic" && (
            <AdminTrafficTab />
          )}
          {tab === "security" && (
            <AdminSecurityTab />
          )}
          {tab === "storage" && (
            <AdminStorageTab artists={artists} />
          )}

        </div>
      </div>
      <Footer />
    </>
  );
};

export default AdminDashboard;
