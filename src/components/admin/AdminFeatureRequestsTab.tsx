import { useState } from "react";
import { ThumbsUp, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { FeatureRequest } from "@/hooks/useAdminData";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

type Props = { featureRequests: FeatureRequest[]; onRefresh: () => void };

const AdminFeatureRequestsTab = ({ featureRequests, onRefresh }: Props) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (fr: FeatureRequest) => {
    if (!confirm(`Delete "${fr.title}"? This cannot be undone.`)) return;
    setDeletingId(fr.id);
    try {
      // Feature requests are forum_posts rows under the hood.
      const { error } = await supabase.from("forum_posts").delete().eq("id", fr.id);
      if (error) throw error;
      toast({ title: "Feature request deleted" });
      onRefresh();
    } catch (err) {
      toast({ title: "Delete failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      {featureRequests.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-16 text-center text-gray-600 text-sm">No feature requests yet.</div>
      ) : (
        featureRequests.map((fr) => (
          <div key={fr.id} className="bg-white rounded-xl border border-gray-100 p-5 flex items-start gap-4">
            <div className="flex flex-col items-center gap-1 min-w-[52px] bg-[#EEF5F8] rounded-lg px-3 py-2">
              <ThumbsUp className="h-4 w-4 text-[#4A90A4]" />
              <span className="text-lg font-bold text-[#4A90A4] leading-none">{fr.vote_count}</span>
              <span className="text-[10px] text-gray-600">votes</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-gray-800">{fr.title}</p>
                <span className="text-xs text-gray-600 whitespace-nowrap flex-shrink-0">{formatDate(fr.created_at)}</span>
              </div>
              <p className="text-sm text-gray-500 mt-1 line-clamp-2">{fr.content}</p>
              <p className="text-xs text-gray-600 mt-2">by {fr.author_name || "Anonymous"}</p>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(fr)}
              disabled={deletingId === fr.id}
              title="Delete feature request"
              className="p-1.5 rounded-lg hover:bg-red-50 transition-colors group flex-shrink-0"
            >
              <Trash2 size={14} className="text-gray-300 group-hover:text-red-500 transition-colors" />
            </button>
          </div>
        ))
      )}
    </div>
  );
};

export default AdminFeatureRequestsTab;
