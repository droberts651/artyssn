import { Star, StarHalf, User } from "lucide-react";

export interface FeedbackItem {
  id: string;
  item_id: string;
  user_id: string;
  reviewer_name: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
}

interface ProductFeedbackProps {
  feedback: FeedbackItem[];
  showTitle?: boolean;
}

const renderStars = (rating: number) => {
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    if (i <= rating) {
      stars.push(<Star key={i} className="h-4 w-4 fill-yellow-400 text-yellow-400" />);
    } else if (i - rating < 1) {
      stars.push(<StarHalf key={i} className="h-4 w-4 fill-yellow-400 text-yellow-400" />);
    } else {
      stars.push(<Star key={i} className="h-4 w-4 text-gray-300" />);
    }
  }
  return stars;
};

const ProductFeedback = ({ feedback, showTitle = true }: ProductFeedbackProps) => {
  if (!feedback || feedback.length === 0) return null;

  const averageRating = feedback.reduce((sum, item) => sum + item.rating, 0) / feedback.length;

  return (
    <div className="space-y-6">
      {showTitle && (
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-semibold text-gray-800">Customer Reviews</h3>
          <div className="flex items-center gap-1">
            {renderStars(averageRating)}
            <span className="ml-1 text-sm text-gray-500">
              {averageRating.toFixed(1)} ({feedback.length} {feedback.length === 1 ? "review" : "reviews"})
            </span>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {feedback.map((item) => (
          <div key={item.id} className="border-b border-gray-100 pb-4 last:border-0">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                  <User className="h-4 w-4 text-gray-400" />
                </div>
                <div>
                  <span className="font-medium text-sm text-gray-800">
                    {item.reviewer_name || "Verified Buyer"}
                  </span>
                  <p className="text-xs text-gray-400">
                    {new Date(item.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>
              <div className="flex gap-0.5">{renderStars(item.rating)}</div>
            </div>
            {item.comment && (
              <p className="text-gray-600 text-sm leading-relaxed ml-10">{item.comment}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ProductFeedback;
