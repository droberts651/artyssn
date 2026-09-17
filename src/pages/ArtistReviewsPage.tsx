import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Star, ChevronDown, ChevronUp, ArrowLeft } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";
import { supabase } from "@/lib/supabaseClient";
import { formatDate } from "@/lib/dateUtils";
import { resolveArtistUserId } from "@/lib/artistIdentity";

type Review = {
  id: string;
  user_id: string;
  reviewer_name: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  item_name: string | null;
};

type ArtistInfo = {
  full_name: string | null;
  avatar_url: string | null;
  store_name: string | null;
};

type SortBy = "date" | "rating_high" | "rating_low";

function renderStars(rating: number, size = "h-4 w-4") {
  return [1, 2, 3, 4, 5].map((i) => (
    <Star
      key={i}
      className={`${size} ${i <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-200"}`}
    />
  ));
}

const ArtistReviewsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [artist, setArtist] = useState<ArtistInfo | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("date");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const artistUserId = await resolveArtistUserId(id);
        if (!artistUserId) {
          setNotFound(true);
          return;
        }

        const [profileRes, accountRes, reviewsRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("full_name, avatar_url")
            .eq("id", artistUserId)
            .eq("role", "artist")
            .single(),
          supabase
            .from("artist_accounts")
            .select("slug, store_name")
            .eq("user_id", artistUserId)
            .maybeSingle(),
          supabase
            .from("product_reviews")
            .select("id, user_id, reviewer_name, rating, comment, created_at, item_name")
            .eq("artist_id", artistUserId)
            .order("created_at", { ascending: false }),
        ]);

        if (profileRes.error || !profileRes.data) {
          setNotFound(true);
          return;
        }

        const canonicalHandle = accountRes.data?.slug ?? artistUserId;
        if (canonicalHandle !== id) {
          navigate(`/artists/${canonicalHandle}/reviews`, { replace: true });
          return;
        }

        setArtist({
          full_name: profileRes.data.full_name,
          avatar_url: profileRes.data.avatar_url,
          store_name: accountRes.data?.store_name ?? null,
        });
        setReviews((reviewsRes.data as Review[]) || []);
      } catch {
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const toggleExpanded = (reviewId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.has(reviewId) ? next.delete(reviewId) : next.add(reviewId);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex items-center justify-center"><LoadingSpinner /></div>
        <Footer />
      </div>
    );
  }

  if (notFound || !artist) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex items-center justify-center text-gray-500">Artist not found.</div>
        <Footer />
      </div>
    );
  }

  const shopName = artist.store_name || artist.full_name || "Shop";
  const avgRating = reviews.length
    ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
    : 0;

  // Star distribution
  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  reviews.forEach((r) => { distribution[r.rating] = (distribution[r.rating] || 0) + 1; });
  const maxCount = Math.max(...Object.values(distribution), 1);

  const sorted = [...reviews].sort((a, b) => {
    if (sortBy === "rating_high") return b.rating - a.rating;
    if (sortBy === "rating_low")  return a.rating - b.rating;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const getInitials = (name: string | null) =>
    name ? name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) : "A";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">

        {/* ── Header ── */}
        <div className="bg-white py-8 border-b border-gray-100">
          <div className="max-w-3xl mx-auto px-4 md:px-8">
            <Link
              to={`/artists/${id}/shop`}
              className="inline-flex items-center gap-1.5 text-sm text-[#4A90A4] hover:text-[#1A4A5C] mb-6 transition-colors"
            >
              <ArrowLeft size={14} />
              Back to {shopName}
            </Link>

            {/* Artist identity */}
            <div className="flex items-center gap-4 mb-6">
              {artist.avatar_url ? (
                <img
                  src={artist.avatar_url}
                  alt={artist.full_name || "Artist"}
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-gray-100"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#EEF5F8] flex items-center justify-center ring-2 ring-gray-100">
                  <span className="text-lg font-bold text-[#4A90A4]">{getInitials(artist.full_name)}</span>
                </div>
              )}
              <div>
                <h1 className="text-xl font-bold text-gray-900">{shopName}</h1>
                {artist.store_name && artist.full_name && (
                  <p className="text-sm text-gray-500">{artist.full_name}</p>
                )}
              </div>
            </div>

            {reviews.length === 0 ? (
              <p className="text-gray-500">No reviews yet.</p>
            ) : (
              <>
                {/* Summary row */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="flex gap-0.5">{renderStars(Math.round(avgRating), "h-6 w-6")}</div>
                  <span className="text-2xl font-bold text-gray-900">{avgRating.toFixed(1)}</span>
                  <span className="text-gray-500 text-sm">·</span>
                  <span className="text-gray-500 text-sm">
                    {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
                  </span>
                </div>

                {/* Star distribution bars */}
                <div className="space-y-1.5 max-w-xs">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = distribution[star] || 0;
                    const pct = Math.round((count / maxCount) * 100);
                    return (
                      <div key={star} className="flex items-center gap-2 text-sm">
                        <span className="w-4 text-right text-gray-600 text-xs">{star}</span>
                        <Star className="h-3 w-3 fill-yellow-400 text-yellow-400 shrink-0" />
                        <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                          <div
                            className="h-full bg-yellow-400 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-4 text-xs text-gray-600">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* ── Sort + reviews list ── */}
        {reviews.length > 0 && (
          <div className="bg-neutral-200 py-8">
            <div className="max-w-3xl mx-auto px-4 md:px-8">
              {/* Sort control */}
              <div className="flex items-center justify-end gap-2 mb-4">
                <label className="text-sm text-gray-600">Sort by:</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="text-sm border border-gray-200 rounded-md px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                >
                  <option value="date">Most Recent</option>
                  <option value="rating_high">Highest Rated</option>
                  <option value="rating_low">Lowest Rated</option>
                </select>
              </div>

              {/* Review cards */}
              <div className="space-y-3">
                {sorted.map((review) => {
                  const isExpanded = expandedIds.has(review.id);
                  const shouldTruncate = (review.comment?.length || 0) > 120;

                  return (
                    <div key={review.id} className="bg-white rounded-lg shadow-sm p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#EEF5F8] flex items-center justify-center flex-shrink-0">
                            <span className="text-sm font-medium text-[#4A90A4]">
                              {(review.reviewer_name || "V")[0].toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-800">
                              {review.reviewer_name || "Verified Buyer"}
                            </p>
                            <p className="text-xs text-gray-600">{formatDate(review.created_at)}</p>
                          </div>
                        </div>
                        <div className="flex gap-0.5">{renderStars(review.rating)}</div>
                      </div>

                      {review.item_name && (
                        <p className="text-xs text-gray-600 mt-2 ml-11 italic">
                          Purchased: {review.item_name}
                        </p>
                      )}

                      {review.comment && (
                        <div className="mt-2 ml-11">
                          <p className="text-sm text-gray-600 leading-relaxed">
                            {isExpanded || !shouldTruncate
                              ? review.comment
                              : `${review.comment.slice(0, 120)}...`}
                          </p>
                          {shouldTruncate && (
                            <button
                              type="button"
                              onClick={() => toggleExpanded(review.id)}
                              className="mt-1 flex items-center gap-1 text-xs text-[#4A90A4] hover:text-[#1A4A5C] transition-colors"
                            >
                              {isExpanded ? (
                                <><ChevronUp size={12} /> Show less</>
                              ) : (
                                <><ChevronDown size={12} /> Read more</>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default ArtistReviewsPage;
