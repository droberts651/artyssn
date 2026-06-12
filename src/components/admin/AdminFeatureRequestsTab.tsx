import { ThumbsUp } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { FeatureRequest } from "@/hooks/useAdminData";

type Props = { featureRequests: FeatureRequest[] };

const AdminFeatureRequestsTab = ({ featureRequests }: Props) => (
  <div className="space-y-3">
    {featureRequests.length === 0 ? (
      <div className="bg-white rounded-xl border border-gray-100 p-16 text-center text-gray-400 text-sm">No feature requests yet.</div>
    ) : (
      featureRequests.map((fr) => (
        <div key={fr.id} className="bg-white rounded-xl border border-gray-100 p-5 flex items-start gap-4">
          <div className="flex flex-col items-center gap-1 min-w-[52px] bg-[#EEF5F8] rounded-lg px-3 py-2">
            <ThumbsUp className="h-4 w-4 text-[#4A90A4]" />
            <span className="text-lg font-bold text-[#4A90A4] leading-none">{fr.vote_count}</span>
            <span className="text-[10px] text-gray-400">votes</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold text-gray-800">{fr.title}</p>
              <span className="text-xs text-gray-400 whitespace-nowrap flex-shrink-0">{formatDate(fr.created_at)}</span>
            </div>
            <p className="text-sm text-gray-500 mt-1 line-clamp-2">{fr.content}</p>
            <p className="text-xs text-gray-400 mt-2">by {fr.author_name || "Anonymous"}</p>
          </div>
        </div>
      ))
    )}
  </div>
);

export default AdminFeatureRequestsTab;
