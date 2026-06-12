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

const AdminOverviewTab = ({ stats, cards, onNavigate }: Props) => (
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
          <p className="text-xs text-gray-400">{note}</p>
          <ArrowRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-[#4A90A4] transition-colors" />
        </div>
      </button>
    ))}
  </div>
);

export default AdminOverviewTab;
