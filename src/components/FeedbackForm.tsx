import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { supabase } from "@/lib/supabaseClient";

interface FeedbackFormProps {
  artistId: string;
  artistName: string;
  storeName: string | null;
  itemName: string;
  // Set when reviewing one specific item (e.g. from the product page) so the
  // review can be attached to it via product_reviews.item_id. Omitted for a
  // shop-level review initiated from an order that may span several items —
  // item_id is left null there, which is what the nullable FK is for.
  itemId?: string | null;
  orderId: string;
  userId: string;
  reviewerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFeedbackSubmitted?: () => void;
}

const FeedbackForm = ({
  artistId,
  artistName,
  storeName,
  itemName,
  itemId,
  orderId: _orderId,
  userId,
  reviewerName,
  open,
  onOpenChange,
  onFeedbackSubmitted,
}: FeedbackFormProps) => {
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const shopName = storeName || artistName;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (rating === 0) {
      toast({ title: "Please select a star rating", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from("product_reviews").insert({
        artist_id: artistId,
        item_id: itemId ?? null,
        item_name: itemName,
        user_id: userId,
        rating,
        comment: comment.trim() || null,
        reviewer_name: reviewerName,
      });

      if (error) {
        if (error.code === "23505") {
          toast({ title: "You've already reviewed this shop", variant: "destructive" });
        } else {
          throw error;
        }
        return;
      }

      setSubmitted(true);
      setTimeout(() => {
        onOpenChange(false);
        setSubmitted(false);
        setRating(0);
        setComment("");
        onFeedbackSubmitted?.();
      }, 2500);
    } catch (err) {
      toast({ title: "Failed to submit review", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeRating = hoveredRating || rating;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !submitted) onOpenChange(false); }}>
      <DialogContent className="sm:max-w-[440px]">
        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="text-4xl">🎉</div>
            <h3 className="text-lg font-semibold text-gray-800">Thank you for your review!</h3>
            <p className="text-sm text-gray-500">
              Your feedback helps {shopName} and guides other buyers.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Write a Review</DialogTitle>
              <DialogDescription>
                Share your experience with {shopName}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-5 mt-2">
              {/* Item context */}
              <p className="text-xs text-gray-500 bg-[#EEF5F8] px-3 py-2 rounded-lg">
                Reviewing your purchase: <span className="font-medium text-[#1A4A5C]">{itemName}</span>
              </p>

              {/* Star picker */}
              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">Your Rating</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <button
                      key={i}
                      type="button"
                      onMouseEnter={() => setHoveredRating(i)}
                      onMouseLeave={() => setHoveredRating(0)}
                      onClick={() => setRating(i)}
                    >
                      <Star
                        className={`h-8 w-8 transition-colors ${
                          i <= activeRating
                            ? "fill-yellow-400 text-yellow-400"
                            : "text-gray-500 hover:text-yellow-400"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Comment */}
              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">
                  Your Review <span className="text-gray-600 font-normal">(optional)</span>
                </p>
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tell others what you think about this shop and purchase..."
                  className="min-h-[100px]"
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || rating === 0}
                  className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                >
                  {isSubmitting ? "Submitting..." : "Submit Review"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default FeedbackForm;
