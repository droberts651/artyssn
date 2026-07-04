import { ArrowRight } from "lucide-react";
import { Stats, Tab } from "@/hooks/useAdminData";
import { fmt } from "@/hooks/useAdminData";

type OverviewCard = {
  label: string;
  value: string;
  icon: React.ElementType;
  note: string;
  tab: Tab;
};

type Props = {
  stats: Stats;
  cards: OverviewCard[];
  onNavigate: (tab: Tab) => void;
};

const AdminOverviewTab = ({ stats, cards, onNavigate }: Props) => {
  const alerts = [
    stats.pendingApplicationCount > 0 && {
      label: `${stats.pendingApplicationCount} application${stats.pendingApplicationCount !== 1 ? "s" : ""} awaiting review`,
      tab: "applications" as Tab,
      level: "amber",
    },
    stats.pendingOrderCount > 0 && {
      label: `${stats.pendingOrderCount} order${stats.pendingOrderCount !== 1 ? "s" : ""} need attention`,
      tab: "orders" as Tab,
      level: "amber",
    },
    stats.pendingReturnCount > 0 && {
      label: `${stats.pendingReturnCount} return${stats.pendingReturnCount !== 1 ? "s" : ""} pending`,
      tab: "returns" as Tab,
      level: "red",
    },
    stats.unansweredMessagesOver24h > 0 && {
      label: `${stats.unansweredMessagesOver24h} unanswered message${stats.unansweredMessagesOver24h !== 1 ? "s" : ""} over 24h`,
      tab: "messages" as Tab,
      level: "red",
    },
    stats.forumFlagCount > 0 && {
      label: `${stats.forumFlagCount} flagged forum post${stats.forumFlagCount !== 1 ? "s" : ""}`,
      tab: "forum" as Tab,
      level: "amber",
    },
  ].filter(Boolean) as Array<{ label: string; tab: Tab; level: string }>;

  return (
    <div>
      {alerts.length > 0 && (
        <div className="mb-6 bg-white rounded-xl border border-gray-100 divide-y divide-gray-50">
          {alerts.map((alert) => (
            <button
              key={alert.tab}
              type="button"
              onClick={() => onNavigate(alert.tab)}
              className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors text-left group"
            >
              <div className="flex items-center gap-2.5">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  alert.level === "red" ? "bg-red-500" :
                  alert.level === "amber" ? "bg-amber-500" :
                  "bg-blue-500"
                }`} />
                <span className="text-sm text-gray-700">{alert.label}</span>
              </div>
              <span className="text-xs text-[#4A90A4] opacity-0 group-hover:opacity-100 transition-opacity">
                Go →
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {cards.map(({ label, value, icon: Icon, note, tab }) => (
          <button
            key={label}
            onClick={() => onNavigate(tab)}
            className="group bg-white rounded-xl border border-gray-100 p-6 text-left hover:shadow-md hover:-translate-y-0.5 hover:border-[#4A90A4]/30 transition-all"
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-gray-500">{label}</p>
              <div className="h-9 w-9 bg-[#EEF5F8] rounded-lg flex items-center justify-center group-hover:bg-[#4A90A4] transition-colors">
                <Icon className="h-4 w-4 text-[#4A90A4] group-hover:text-white transition-colors" />
              </div>
            </div>
            <p className="text-3xl font-bold text-gray-800">{value}</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xs text-gray-600">{note}</p>
              <ArrowRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-[#4A90A4] transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default AdminOverviewTab;
