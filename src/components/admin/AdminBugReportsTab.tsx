import { ChevronDown } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { FeedbackSubmission, FEEDBACK_BADGE } from "@/hooks/useAdminData";

type Props = {
  feedbacks: FeedbackSubmission[];
  onUpdateStatus: (id: string, status: string) => void;
};

const AdminBugReportsTab = ({ feedbacks, onUpdateStatus }: Props) => (
  <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
    {feedbacks.length === 0 ? (
      <p className="text-center text-gray-400 py-16 text-sm">No bug reports yet.</p>
    ) : (
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-100">
          <tr>
            {["Submitter", "Title", "Description", "Status", "Date", ""].map((h) => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {feedbacks.map((fb) => (
            <tr key={fb.id} className="hover:bg-gray-50 transition-colors align-top">
              <td className="px-4 py-3 font-medium text-gray-800 whitespace-nowrap">{fb.submitter_name || "—"}</td>
              <td className="px-4 py-3 text-gray-800 max-w-[180px]"><span className="line-clamp-2">{fb.title}</span></td>
              <td className="px-4 py-3 text-gray-500 max-w-xs"><span className="line-clamp-2">{fb.description}</span></td>
              <td className="px-4 py-3">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${FEEDBACK_BADGE[fb.status] || FEEDBACK_BADGE.open}`}>
                  {fb.status}
                </span>
              </td>
              <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{formatDate(fb.created_at)}</td>
              <td className="px-4 py-3">
                <div className="relative inline-block">
                  <select
                    value={fb.status}
                    onChange={(e) => onUpdateStatus(fb.id, e.target.value)}
                    className="text-xs border border-gray-200 rounded-md px-2 py-1 pr-6 bg-white text-gray-600 appearance-none cursor-pointer hover:border-[#4A90A4] transition-colors"
                  >
                    {["open", "in_review", "resolved"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <ChevronDown className="h-3 w-3 text-gray-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
);

export default AdminBugReportsTab;
