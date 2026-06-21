import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Review } from "@/hooks/useAdminData";

type Props = {
  reviews: Review[];
  onDelete: (id: string) => void;
};

const AdminReviewsTab = ({ reviews, onDelete }: Props) => (
  <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
    {reviews.length === 0 ? (
      <p className="text-center text-gray-600 py-16 text-sm">No reviews yet.</p>
    ) : (
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-100">
          <tr>
            {["Reviewer", "Item", "Rating", "Comment", "Date", ""].map((h) => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {reviews.map((review) => (
            <tr key={review.id} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 font-medium text-gray-800">{review.reviewer_name || "Anonymous"}</td>
              <td className="px-4 py-3 text-gray-600">
                <Link to={`/product/${review.item_id}`} className="hover:text-[#4A90A4] hover:underline">
                  {review.item_title || "—"}
                </Link>
              </td>
              <td className="px-4 py-3"><span className="font-semibold text-yellow-500">{review.rating}★</span></td>
              <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
                {review.comment || <span className="text-gray-500 italic">No comment</span>}
              </td>
              <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{formatDate(review.created_at)}</td>
              <td className="px-4 py-3">
                <Button variant="ghost" size="sm" onClick={() => onDelete(review.id)}
                  className="h-7 w-7 p-0 text-gray-500 hover:text-red-500 hover:bg-red-50">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
);

export default AdminReviewsTab;
