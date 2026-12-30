import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  Heart, ShoppingCart, Share2, ArrowLeft,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight, ArrowRight, Star, Loader2, Package, Coffee, Play,
  Maximize2, X, Check, PackagePlus
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { toast } from "@/hooks/use-toast";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/lib/auth";
import { supabase } from "@/lib/supabaseClient";
import ProductFeedback, { FeedbackItem } from "@/components/ProductFeedback";
import FeedbackForm from "@/components/FeedbackForm";
import { WishlistButton } from "@/components/WishlistButton";
import { getStoryType } from "@/lib/storyTypes";
import { AddonItemSummary } from "@/lib/itemFormConstants";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import PriceTag from "@/components/PriceTag";
import { currentPrice, isSaleActive } from "@/lib/sale";

const formatEndDate = (endsAt: string) =>
  new Date(endsAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

const SaleEndDate = ({ label, percent, endsAt }: {
  label: string;
  percent: number | null | undefined;
  endsAt: string | null | undefined;
}) => {
  if (!endsAt || !isSaleActive(percent, endsAt)) return null;
  return <p className="text-sm font-medium text-red-600 mb-2">{label} ends {formatEndDate(endsAt)}</p>;
};

type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  sale_price?: number | null;
  sale_percent?: number | null;
  sale_ends_at?: string | null;
  bogo_percent?: number | null;
  is_addon?: boolean;
  free_shipping: boolean;
  category: string;
  tags: string | null;
  quantity: number;
  status: string;
  artist_id: string;
  video_url: string | null;
  profiles: {
    full_name: string | null;
    avatar_url: string | null;
    // artist_accounts.user_id is UNIQUE, so PostgREST embeds it as an object here.
    artist_accounts: {
      store_name: string | null;
      on_break: boolean;
      slug: string | null;
      store_sale_percent?: number | null;
      store_sale_ends_at?: string | null;
      bogo_ends_at?: string | null;
    } | null;
  } | null;
};

type ProductImage = {
  id: string;
  url: string;
  display_order: number | null;
  is_cover: boolean | null;
};

type AttachedStory = {
  display_order: number;
  artist_stories: {
    id: string;
    title: string;
    summary: string | null;
    story_type: string;
    slug: string | null;
    is_published: boolean;
  };
};

type RelatedItem = {
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  image_url: string | null;
  category: string;
  artist_id: string;
  profiles: {
    full_name: string | null;
    // artist_accounts.user_id is UNIQUE, so PostgREST embeds it as an object here.
    artist_accounts: { store_name: string | null } | null;
  } | null;
};

const RelatedItemCard = ({ item }: { item: RelatedItem }) => {
  const storeName = item.profiles?.artist_accounts?.store_name;
  const artistName = storeName || item.profiles?.full_name || "Artyssn Artist";

  return (
    <Link
      to={`/product/${item.id}`}
      className="group bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
    >
      <div className="aspect-square bg-gray-100 overflow-hidden">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300">
            <Package size={32} />
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="text-xs text-gray-400 mb-0.5 truncate">{artistName}</p>
        <p className="text-sm font-medium text-gray-800 leading-snug line-clamp-2 mb-2">
          {item.title}
        </p>
        <p className="text-sm font-semibold text-[#1A4A5C]">
          <PriceTag item={item} />
        </p>
      </div>
    </Link>
  );
};

const ProductDetailsPage = () => {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Preview links from the listing editor open in a new tab (so in-progress edits
  // aren't lost) — that tab has no browser history to go "back" to, so navigate(-1)
  // silently does nothing there. Route back to the editor explicitly instead.
  const isEditorPreview = searchParams.get("preview") === "1";
  const { addItem } = useCartStore();
  const { user } = useAuthStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [stories, setStories] = useState<AttachedStory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [showingVideo, setShowingVideo] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [expandedStoryId, setExpandedStoryId] = useState<string | null>(null);
  const [linkedAddons, setLinkedAddons] = useState<AddonItemSummary[]>([]);
  const [selectedAddonIds, setSelectedAddonIds] = useState<Set<string>>(new Set());
  const [pendingAction, setPendingAction] = useState<"cart" | "buy" | null>(null);

  // Canonical is known as soon as the param resolves; title/description
  // only once the item finishes loading — the hook falls back to the
  // site-wide defaults for whichever isn't ready yet.
  useDocumentMeta({
    title: product ? `${product.title} | Artyssn` : undefined,
    description: product?.description?.slice(0, 160),
    canonical: productId ? `https://artyssn.com/product/${productId}` : undefined,
  });

  const [reviews, setReviews] = useState<FeedbackItem[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [userHasReviewed, setUserHasReviewed] = useState(false);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);

  const [relatedByArtist, setRelatedByArtist] = useState<RelatedItem[]>([]);
  const [relatedByCategory, setRelatedByCategory] = useState<RelatedItem[]>([]);

  // Shipping estimator state (non-free-shipping items only)
  const [zipInput, setZipInput] = useState("");
  const [zipExpanded, setZipExpanded] = useState(false);
  const [estimateCents, setEstimateCents] = useState<number | null>(null);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [estimateError, setEstimateError] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!productId) return;
      setIsLoading(true);

      try {
        // Fetch product with artist profile
        const { data, error } = await supabase
          .from("items")
          .select(`
            id,
            title,
            description,
            price,
            sale_price,
            sale_percent,
            sale_ends_at,
            bogo_percent,
            is_addon,
            free_shipping,
            category,
            tags,
            quantity,
            status,
            artist_id,
            video_url,
            profiles:artist_id (
              full_name,
              avatar_url,
              artist_accounts (
                store_name,
                on_break,
                slug,
                store_sale_percent,
                store_sale_ends_at,
                bogo_ends_at              )
            )
          `)
          .eq("id", productId)
          .single();

        if (error || !data) {
          setNotFound(true);
          return;
        }

        setProduct(data as unknown as Product);

        // Fire-and-forget view count bump — skip the editor's own preview
        // link and the artist viewing their own listing, neither is a real view.
        if (!isEditorPreview && user?.id !== data.artist_id) {
          supabase.rpc("increment_item_view_count", { p_item_id: productId }).then(({ error }) => {
            if (error) console.error("increment_item_view_count failed:", error);
          });
        }

        // Fetch images from item_images table
        const { data: imageData } = await supabase
          .from("item_images")
          .select("id, url, display_order, is_cover")
          .eq("item_id", productId)
          .order("display_order");

        if (imageData && imageData.length > 0) {
          setImages(imageData);
        } else {
          // Fallback to single image_url
          const { data: itemData } = await supabase
            .from("items")
            .select("image_url")
            .eq("id", productId)
            .single();

          if (itemData?.image_url) {
            setImages([{
              id: "cover",
              url: itemData.image_url,
              display_order: 0,
              is_cover: true,
            }]);
          }
        }

        // Fetch attached published stories
        const { data: storyData } = await supabase
          .from("item_stories")
          .select(`
            display_order,
            artist_stories (
              id,
              title,
              summary,
              story_type,
              slug,
              is_published
            )
          `)
          .eq("item_id", productId)
          .order("display_order");

        // Only show published stories
        const published = ((storyData || []) as unknown as AttachedStory[]).filter(
          (s) => s.artist_stories?.is_published
        );
        setStories(published);

        // Fetch suggested add-ons linked to this listing
        const { data: addonData } = await supabase
          .from("item_addons")
          .select("items!addon_item_id ( id, title, price, image_url, quantity )")
          .eq("item_id", productId);

        const addons = ((addonData || []) as unknown as { items: AddonItemSummary | null }[])
          .map((row) => row.items)
          .filter((addon): addon is AddonItemSummary => !!addon);
        setLinkedAddons(addons);
        setSelectedAddonIds(new Set());

      } catch (err) {
        console.error("Failed to load product:", err instanceof Error ? err.message : err);
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProduct();
  }, [productId]);

  const fetchReviews = useCallback(async () => {
    if (!productId) return;

    const { data: reviewData } = await supabase
      .from("product_reviews")
      .select("id, item_id, user_id, reviewer_name, rating, comment, created_at")
      .eq("item_id", productId)
      .order("created_at", { ascending: false });

    setReviews((reviewData as FeedbackItem[]) || []);

    if (!user) return;

    const hasReviewed = (reviewData || []).some(
      (r: { user_id: string }) => r.user_id === user.id
    );
    setUserHasReviewed(hasReviewed);

    if (hasReviewed) {
      setCanReview(false);
      return;
    }

    // Verified purchase check: find any non-cancelled order for this user containing this item
    const { data: orderItemsData } = await supabase
      .from("order_items")
      .select("order_id")
      .eq("product_id", productId);

    if (!orderItemsData || orderItemsData.length === 0) return;

    const orderIds = orderItemsData.map((i: { order_id: string }) => i.order_id);
    const { data: ordersData } = await supabase
      .from("orders")
      .select("id")
      .in("id", orderIds)
      .eq("user_id", user.id)
      .in("status", ["completed", "delivered"])
      .limit(1);

    setCanReview(!!ordersData && ordersData.length > 0);
    setReviewOrderId(ordersData?.[0]?.id ?? null);
  }, [productId, user]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Related items — fetched separately so they never block the main product render
  useEffect(() => {
    if (!product) return;

    const fetchRelated = async () => {
      const RELATED_SELECT = `
        id, title, price, sale_price, image_url, category, artist_id,
        profiles:artist_id ( full_name, artist_accounts ( store_name ) )
      `;

      const [{ data: moreFromArtist }, { data: moreInCategory }] = await Promise.all([
        supabase
          .from("items")
          .select(RELATED_SELECT)
          .eq("artist_id", product.artist_id)
          .eq("status", "active")
          .gt("quantity", 0)
          .neq("id", product.id)
          .order("created_at", { ascending: false })
          .limit(4),

        supabase
          .from("items")
          .select(RELATED_SELECT)
          .eq("category", product.category)
          .eq("status", "active")
          .gt("quantity", 0)
          .neq("id", product.id)
          .neq("artist_id", product.artist_id)
          .order("created_at", { ascending: false })
          .limit(4),
      ]);

      setRelatedByArtist((moreFromArtist || []) as unknown as RelatedItem[]);
      setRelatedByCategory((moreInCategory || []) as unknown as RelatedItem[]);
    };

    fetchRelated();
  }, [product?.id]);

  // Pre-fill zip from the customer's most recent order when logged in
  useEffect(() => {
    if (!user || !product || product.free_shipping) return;
    supabase
      .from("orders")
      .select("shipping_address")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()
      .then(({ data }) => {
        const addr = data?.shipping_address as Record<string, string> | null;
        const zip = addr?.zipCode || addr?.zip;
        if (zip && /^\d{5}$/.test(zip)) {
          setZipInput(zip);
          setZipExpanded(true);
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, product?.id]);

  // Debounced estimate: fires 600 ms after the user stops typing a full zip
  useEffect(() => {
    if (!zipInput || !/^\d{5}$/.test(zipInput) || !productId) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setEstimateLoading(true);
      setEstimateError(false);
      try {
        const { data, error } = await supabase.functions.invoke("estimate-shipping", {
          body: { item_id: productId, zip: zipInput },
        });
        if (error || data?.error) throw new Error(error?.message || data?.error);
        setEstimateCents(data.estimatedCents as number);
      } catch {
        setEstimateError(true);
        setEstimateCents(null);
      } finally {
        setEstimateLoading(false);
      }
    }, 600);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [zipInput, productId]);

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Adds the selected add-ons (1 each) alongside the main item — shared by
  // both Add to Cart and Buy Now so the suggestion applies either way.
  const addSelectedAddonsToCart = () => {
    for (const addon of linkedAddons) {
      if (selectedAddonIds.has(addon.id)) {
        addItem({ id: addon.id, name: addon.title, price: addon.price, quantity: 1, image: addon.image_url || "" });
      }
    }
  };

  const proceedAddToCart = () => {
    if (!product) return;
    addItem({
      id: product.id,
      name: product.title,
      price: currentPrice(product),
      quantity,
      image: images[0]?.url || "",
    });
    addSelectedAddonsToCart();
    toast({
      title: "Added to cart",
      description: selectedAddonIds.size > 0
        ? `${quantity} × ${product.title} + ${selectedAddonIds.size} add-on${selectedAddonIds.size === 1 ? "" : "s"} added`
        : `${quantity} × ${product.title} added to your cart`,
    });
  };

  const proceedBuyNow = () => {
    if (!product) return;
    addItem({
      id: product.id,
      name: product.title,
      price: currentPrice(product),
      quantity,
      image: images[0]?.url || "",
    });
    addSelectedAddonsToCart();
    navigate("/checkout");
  };

  // If add-ons are available but none are checked yet, pause and remind the
  // customer before proceeding — same nudge the grid quick-add flow gives,
  // rather than silently skipping the suggestion just because it's inline here.
  const handleAddToCart = () => {
    if (!product) return;
    if (linkedAddons.length > 0 && selectedAddonIds.size === 0) {
      setPendingAction("cart");
      return;
    }
    proceedAddToCart();
  };

  const handleBuyNow = () => {
    if (!product) return;
    if (linkedAddons.length > 0 && selectedAddonIds.size === 0) {
      setPendingAction("buy");
      return;
    }
    proceedBuyNow();
  };

  const confirmPendingAction = () => {
    if (pendingAction === "cart") proceedAddToCart();
    else if (pendingAction === "buy") proceedBuyNow();
    setPendingAction(null);
  };

  const skipPendingAction = () => {
    setSelectedAddonIds(new Set());
    if (pendingAction === "cart") proceedAddToCart();
    else if (pendingAction === "buy") proceedBuyNow();
    setPendingAction(null);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({ title: "Link copied to clipboard!" });
  };

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  // Images and (if present) the video are treated as one ordered set of "media" for
  // chevron navigation and the lightbox — the video always sits at the last position,
  // matching where its thumbnail appears in the row below the main preview.
  const mediaCount = images.length + (product?.video_url ? 1 : 0);
  const currentMediaIndex = showingVideo ? images.length : selectedImageIndex;

  const goToMedia = (index: number) => {
    if (index >= images.length) {
      setShowingVideo(true);
    } else {
      setShowingVideo(false);
      setSelectedImageIndex(index);
    }
  };

  const goToNextMedia = () => goToMedia((currentMediaIndex + 1) % mediaCount);
  const goToPrevMedia = () => goToMedia((currentMediaIndex - 1 + mediaCount) % mediaCount);

  // Keyboard support while the lightbox is open — arrows to browse, Escape to close.
  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsLightboxOpen(false);
      else if (e.key === "ArrowRight") goToNextMedia();
      else if (e.key === "ArrowLeft") goToPrevMedia();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLightboxOpen, currentMediaIndex, mediaCount]);

  if (isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center">
          <LoadingSpinner />
        </div>
        <Footer />
      </>
    );
  }

  if (notFound || !product) {
    return (
      <>
        <Navbar />
        <div className="container-custom py-20 text-center">
          <h1 className="text-2xl font-bold text-[#4A90A4] mb-4">Product Not Found</h1>
          <p className="text-gray-500 mb-8">
            This item doesn't exist or has been removed.
          </p>
          <Button onClick={() => navigate(-1)} className="flex items-center gap-2">
            <ArrowLeft size={16} /> Go Back
          </Button>
        </div>
        <Footer />
      </>
    );
  }

  const artistName = product.profiles?.full_name || "Artyssn Artist";
  const storeName = product.profiles?.artist_accounts?.store_name;
  const artistOnBreak = product.profiles?.artist_accounts?.on_break ?? false;
  const artistHandle = product.profiles?.artist_accounts?.slug || product.artist_id;
  const inStock = product.quantity > 0 && product.status === "active";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">
        <div className="container-custom py-12">

          {/* Back button */}
          <Button
            variant="outline"
            className="mb-8 flex items-center gap-2"
            onClick={() => isEditorPreview ? navigate("/artist/listings") : navigate(-1)}
          >
            <ArrowLeft size={16} /> {isEditorPreview ? "Back to My Listings" : "Back"}
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">

            {/* Images */}
            <div>
              <div className="relative aspect-square bg-gray-100 rounded-lg overflow-hidden mb-4">
                {showingVideo && product.video_url ? (
                  <>
                    <video
                      src={product.video_url}
                      controls
                      autoPlay
                      className="w-full h-full object-contain bg-black"
                    />
                    <button
                      type="button"
                      onClick={() => setIsLightboxOpen(true)}
                      title="View larger"
                      className="absolute top-2 right-2 bg-black/50 hover:bg-black/70 text-white rounded-full p-1.5 transition-colors z-10"
                    >
                      <Maximize2 size={16} />
                    </button>
                  </>
                ) : images[selectedImageIndex] && (
                  <button
                    type="button"
                    onClick={() => setIsLightboxOpen(true)}
                    title="View larger"
                    className="w-full h-full cursor-zoom-in"
                  >
                    <img
                      src={images[selectedImageIndex].url}
                      alt={product.title}
                      className="w-full h-full object-cover"
                    />
                  </button>
                )}

                {/* Chevron navigation — moves through photos and video as one set */}
                {mediaCount > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={goToPrevMedia}
                      title="Previous"
                      className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5 transition-colors z-10"
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={goToNextMedia}
                      title="Next"
                      className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5 transition-colors z-10"
                    >
                      <ChevronRight size={20} />
                    </button>
                  </>
                )}
              </div>
              {(images.length > 1 || product.video_url) && (
                <div className="flex gap-3 flex-wrap">
                  {images.map((image, index) => (
                    <button
                      key={image.id}
                      className={`w-20 h-20 rounded-md overflow-hidden flex-shrink-0 transition-all ${
                        !showingVideo && selectedImageIndex === index
                          ? "ring-2 ring-[#4A90A4]"
                          : "opacity-60 hover:opacity-100"
                      }`}
                      onClick={() => goToMedia(index)}
                    >
                      <img
                        src={image.url}
                        alt={`${product.title} ${index + 1}`}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                  {product.video_url && (
                    <button
                      className={`relative w-20 h-20 rounded-md overflow-hidden flex-shrink-0 bg-black transition-all ${
                        showingVideo
                          ? "ring-2 ring-[#4A90A4]"
                          : "opacity-60 hover:opacity-100"
                      }`}
                      onClick={() => goToMedia(images.length)}
                    >
                      <video src={product.video_url} className="w-full h-full object-cover" muted />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <Play size={20} className="text-white fill-white" />
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Product details */}
            <div>
              {/* Artist */}
              <Link
                to={`/artists/${artistHandle}`}
                className="flex items-center gap-3 mb-4 group w-fit"
              >
                <div className="w-9 h-9 rounded-full bg-[#4A90A4] flex items-center justify-center overflow-hidden flex-shrink-0">
                  {product.profiles?.avatar_url ? (
                    <img
                      src={product.profiles.avatar_url}
                      alt={artistName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-white text-xs font-medium">
                      {getInitials(artistName)}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-[#4A90A4] group-hover:underline">{artistName}</p>
                  {storeName && (
                    <p className="text-xs text-gray-600">{storeName}</p>
                  )}
                </div>
              </Link>

              <h1 className="text-3xl font-bold text-gray-900 mb-2">{product.title}</h1>
              {reviews.length > 0 && (
                <a href="#reviews" className="inline-flex items-center gap-1.5 mb-3 group">
                  <div className="flex gap-0.5">
                    {[1,2,3,4,5].map((i) => {
                      const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
                      return (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${i <= Math.round(avg) ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`}
                        />
                      );
                    })}
                  </div>
                  <span className="text-sm text-gray-500 group-hover:underline">
                    {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)} ({reviews.length} {reviews.length === 1 ? "review" : "reviews"})
                  </span>
                </a>
              )}
              <p className="text-2xl font-semibold text-[#4A90A4] mb-2">
                <PriceTag item={product} />
              </p>
              {/* sale_price equals price for sold items, which hides the dates there. */}
              {currentPrice(product) < product.price && (
                <>
                  <SaleEndDate
                    label={`${product.sale_percent}% off`}
                    percent={product.sale_percent}
                    endsAt={product.sale_ends_at}
                  />
                  {!product.is_addon && (
                    <SaleEndDate
                      label={`Store-wide ${product.profiles?.artist_accounts?.store_sale_percent}% off`}
                      percent={product.profiles?.artist_accounts?.store_sale_percent}
                      endsAt={product.profiles?.artist_accounts?.store_sale_ends_at}
                    />
                  )}
                </>
              )}
              {!!product.bogo_percent && (
                <p className="text-sm font-medium text-red-600 mb-2">
                  {product.bogo_percent === 100
                    ? "Buy one, get one free"
                    : `Buy one, get one ${product.bogo_percent}% off`}{" "}
                  from this shop (the lower-priced item is discounted; not combined with other sales)
                  {isSaleActive(product.bogo_percent, product.profiles?.artist_accounts?.bogo_ends_at) &&
                    product.profiles?.artist_accounts?.bogo_ends_at &&
                    ` · offer ends ${formatEndDate(product.profiles.artist_accounts.bogo_ends_at)}`}
                </p>
              )}
              {product.free_shipping ? (
                <p className="text-sm text-green-600 font-medium mb-6">Free shipping</p>
              ) : (
                <div className="mb-6">
                  {!zipExpanded ? (
                    <button
                      type="button"
                      onClick={() => setZipExpanded(true)}
                      className="text-sm text-[#4A90A4] hover:underline"
                    >
                      See shipping estimate →
                    </button>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <label className="text-sm text-gray-500 shrink-0">Zip:</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={5}
                          value={zipInput}
                          onChange={(e) => {
                            const v = e.target.value.replace(/\D/g, "").slice(0, 5);
                            setZipInput(v);
                            setEstimateCents(null);
                            setEstimateError(false);
                          }}
                          placeholder="12345"
                          className="w-24 border border-gray-200 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                          // eslint-disable-next-line jsx-a11y/no-autofocus
                          autoFocus={!zipInput}
                        />
                        {estimateLoading && (
                          <Loader2 size={14} className="text-gray-400 animate-spin" />
                        )}
                      </div>
                      {estimateCents !== null && !estimateLoading && (
                        <div>
                          <p className="text-sm text-gray-700">
                            Estimated shipping to {zipInput}:{" "}
                            <span className="font-medium">
                              {estimateCents === 0 ? "Free" : `$${(estimateCents / 100).toFixed(2)}`}
                            </span>
                          </p>
                          <p className="text-xs text-gray-600">Final cost confirmed at checkout</p>
                        </div>
                      )}
                      {estimateError && !estimateLoading && (
                        <p className="text-sm text-gray-600">
                          Shipping cost will be calculated at checkout
                        </p>
                      )}
                      {estimateCents === null && !estimateLoading && !estimateError && zipInput.length < 5 && (
                        <p className="text-xs text-gray-600">Enter a 5-digit US zip code</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Details */}
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <h2 className="font-semibold mb-2 text-sm text-gray-700">Details</h2>
                <ul className="text-gray-600 text-sm space-y-1">
                  <li>
                    <span className="font-medium">Category:</span> {product.category}
                  </li>
                  <li>
                    <span className="font-medium">Availability:</span>
                    {inStock ? (
                      <span className="text-green-600 ml-2">
                        In Stock ({product.quantity} available)
                      </span>
                    ) : (
                      <span className="text-red-500 ml-2">{product.status === "sold" ? "Sold" : "Out of Stock"}</span>
                    )}
                  </li>
                </ul>
              </div>

              {/* Description */}
              <p className="text-gray-700 mb-8 leading-relaxed">{product.description}</p>

              {/* Quantity */}
              <div className="flex items-center gap-4 mb-6">
                <span className="font-medium text-sm">Quantity:</span>
                <div className="flex items-center border rounded-md">
                  <button
                    className="px-3 py-1 text-xl text-gray-500 hover:text-gray-800 disabled:opacity-30"
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                  >
                    -
                  </button>
                  <span className="px-4 py-1 border-x min-w-[3rem] text-center">
                    {quantity}
                  </span>
                  <button
                    className="px-3 py-1 text-xl text-gray-500 hover:text-gray-800 disabled:opacity-30"
                    onClick={() => setQuantity(q => Math.min(product.quantity, q + 1))}
                    disabled={quantity >= product.quantity}
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Suggested add-ons */}
              {linkedAddons.length > 0 && (
                <div className="mb-6">
                  <p className="font-medium text-sm mb-2">
                    Suggested add-on{linkedAddons.length === 1 ? "" : "s"}
                  </p>
                  <div className="space-y-1.5">
                    {linkedAddons.map((addon) => {
                      const outOfStock = addon.quantity <= 0;
                      const isSelected = selectedAddonIds.has(addon.id);
                      return (
                        <div
                          key={addon.id}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border transition-all ${
                            isSelected ? "border-craft-slateblue bg-craft-slateblue/5" : "border-gray-200 hover:border-gray-300 bg-white"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => toggleAddon(addon.id)}
                            className="flex items-center gap-3 flex-1 min-w-0 text-left disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
                              isSelected ? "bg-craft-slateblue" : "border-2 border-gray-300"
                            }`}>
                              {isSelected && <Check size={12} className="text-white" />}
                            </div>
                            {addon.image_url ? (
                              <img src={addon.image_url} alt={addon.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                            ) : (
                              <div className="w-10 h-10 rounded flex-shrink-0 flex items-center justify-center bg-gray-100 text-gray-300">
                                <Package size={16} />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{addon.title}</p>
                              <p className="text-xs text-gray-500">
                                ${addon.price.toFixed(2)}{outOfStock ? " — Out of stock" : ""}
                              </p>
                            </div>
                          </button>
                          <Link
                            to={`/product/${addon.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-craft-slateblue hover:underline flex-shrink-0"
                          >
                            More info
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* CTA buttons */}
              {artistOnBreak ? (
                <div className="w-full flex items-center justify-center gap-2 py-3 px-4 mb-6 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700">
                  <Coffee size={14} />
                  This artist is on a break — check back soon
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                  <Button
                    className="flex-1 bg-craft-slateblue hover:bg-craft-slateblue/90 text-white"
                    onClick={handleBuyNow}
                    disabled={!inStock}
                  >
                    Buy Now
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 flex items-center justify-center gap-2 border-craft-slateblue text-craft-slateblue hover:bg-craft-slateblue/10"
                    onClick={handleAddToCart}
                    disabled={!inStock}
                  >
                    <ShoppingCart size={18} /> Add to Cart
                  </Button>
                </div>
              )}

              {/* Save / Share */}
              <div className="flex items-center gap-4 text-gray-600">
                <WishlistButton
                  itemId={product!.id}
                  className="flex items-center gap-1 text-sm px-0 w-auto h-auto"
                />
                <button
                  className="flex items-center gap-1 hover:text-[#4A90A4] transition-colors text-sm"
                  onClick={handleShare}
                >
                  <Share2 size={16} /> Share
                </button>
              </div>
            </div>
          </div>

          {/* Stories accordion */}
          {stories.length > 0 && (
            <div className="mt-16 max-w-2xl">
              <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-4">
                From the artist
              </p>
              <div className="space-y-3">
                {stories.map((s) => {
                  const story = s.artist_stories;
                  const storyType = getStoryType(story.story_type);
                  const StoryTypeIcon = storyType.icon;
                  const isExpanded = expandedStoryId === story.id;

                  return (
                    <div
                      key={story.id}
                      className="border border-gray-200 rounded-lg overflow-hidden"
                    >
                      {/* Accordion trigger */}
                      <button
                        className="w-full flex items-center justify-between p-4 text-left hover:bg-gray-50 transition-colors"
                        onClick={() =>
                          setExpandedStoryId(isExpanded ? null : story.id)
                        }
                      >
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${storyType.color}`}>
                            <StoryTypeIcon size={11} strokeWidth={2} />
                            {storyType.label}
                          </span>
                          <span className="text-sm font-medium text-gray-800">
                            {story.title}
                          </span>
                        </div>
                        {isExpanded ? (
                          <ChevronUp size={16} className="text-gray-600 flex-shrink-0 ml-2" />
                        ) : (
                          <ChevronDown size={16} className="text-gray-600 flex-shrink-0 ml-2" />
                        )}
                      </button>

                      {/* Accordion body */}
                      {isExpanded && (
                        <div className="px-4 pb-4 border-t border-gray-100">
                          {story.summary ? (
                            <p className="text-sm text-gray-600 leading-relaxed mt-3">
                              {story.summary}
                            </p>
                          ) : (
                            <p className="text-sm text-gray-600 italic mt-3">
                              No summary available.
                            </p>
                          )}
                          {story.slug && (
                            <Link
                              to={`/stories/${story.slug}`}
                              className="inline-flex items-center gap-1 mt-3 text-sm text-[#4A90A4] hover:underline font-medium"
                            >
                              Read the full story
                              <ArrowRight size={14} />
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reviews section */}
          <div id="reviews" className="mt-16 max-w-2xl">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-gray-800">Reviews</h2>
                {reviews.length > 0 && (
                  <span className="text-sm text-gray-600">({reviews.length})</span>
                )}
              </div>
              {user && canReview && !userHasReviewed && (
                <button
                  onClick={() => setReviewDialogOpen(true)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A90A4] border border-[#4A90A4] px-3 py-1.5 rounded-lg hover:bg-[#4A90A4]/10 transition-colors"
                >
                  <Star className="h-3.5 w-3.5" />
                  Write a Review
                </button>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="text-sm text-gray-600">No reviews yet. Be the first!</p>
            ) : (
              <ProductFeedback feedback={reviews} showTitle={false} />
            )}
          </div>

        </div>

        {/* More from this artist */}
        {relatedByArtist.length > 0 && (
          <section className="border-t border-gray-100 mt-12 pt-10">
            <div className="container-custom">
              <div className="flex items-baseline justify-between mb-5">
                <h2 className="text-lg font-semibold text-[#1A4A5C]">
                  More from {artistName}
                </h2>
                <Link
                  to={`/artists/${artistHandle}/shop`}
                  className="text-sm text-[#4A90A4] hover:text-[#1A4A5C] transition-colors"
                >
                  View all →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {relatedByArtist.map((item) => (
                  <RelatedItemCard key={item.id} item={item} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* More in this category */}
        {relatedByCategory.length > 0 && (
          <section className="border-t border-gray-100 mt-10 pt-10 mb-12">
            <div className="container-custom">
              <div className="flex items-baseline justify-between mb-5">
                <h2 className="text-lg font-semibold text-[#1A4A5C]">
                  More in {product.category}
                </h2>
                <Link
                  to={`/search?q=${encodeURIComponent(product.category)}`}
                  className="text-sm text-[#4A90A4] hover:text-[#1A4A5C] transition-colors"
                >
                  Browse all →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {relatedByCategory.map((item) => (
                  <RelatedItemCard key={item.id} item={item} />
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {user && reviewOrderId && (
        <FeedbackForm
          artistId={product.artist_id}
          artistName={artistName}
          storeName={storeName ?? null}
          itemName={product.title}
          itemId={productId}
          orderId={reviewOrderId}
          userId={user.id}
          reviewerName={
            user.user_metadata?.full_name || user.email || "Verified Buyer"
          }
          open={reviewDialogOpen}
          onOpenChange={setReviewDialogOpen}
          onFeedbackSubmitted={fetchReviews}
        />
      )}

      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
          onClick={() => setIsLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            title="Close"
            className="absolute top-4 right-4 text-white hover:text-gray-300 transition-colors z-10"
          >
            <X size={28} />
          </button>

          {mediaCount > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goToPrevMedia(); }}
                title="Previous"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-white hover:text-gray-300 transition-colors z-10"
              >
                <ChevronLeft size={36} />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goToNextMedia(); }}
                title="Next"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white hover:text-gray-300 transition-colors z-10"
              >
                <ChevronRight size={36} />
              </button>
            </>
          )}

          <div onClick={(e) => e.stopPropagation()}>
            {showingVideo && product.video_url ? (
              <video
                src={product.video_url}
                controls
                autoPlay
                className="max-w-[90vw] max-h-[90vh] object-contain"
              />
            ) : images[selectedImageIndex] && (
              <img
                src={images[selectedImageIndex].url}
                alt={product.title}
                className="max-w-[90vw] max-h-[90vh] object-contain"
              />
            )}
          </div>
        </div>
      )}

      <Dialog open={!!pendingAction} onOpenChange={(open) => { if (!open) setPendingAction(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PackagePlus size={18} className="text-craft-slateblue" />
              Add a suggested add-on?
            </DialogTitle>
            <DialogDescription>
              Goes great with {product.title}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            {linkedAddons.map((addon) => {
              const outOfStock = addon.quantity <= 0;
              const isSelected = selectedAddonIds.has(addon.id);
              return (
                <div
                  key={addon.id}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border transition-all ${
                    isSelected ? "border-craft-slateblue bg-craft-slateblue/5" : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}
                >
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => toggleAddon(addon.id)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
                      isSelected ? "bg-craft-slateblue" : "border-2 border-gray-300"
                    }`}>
                      {isSelected && <Check size={12} className="text-white" />}
                    </div>
                    {addon.image_url ? (
                      <img src={addon.image_url} alt={addon.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded flex-shrink-0 flex items-center justify-center bg-gray-100 text-gray-300">
                        <Package size={16} />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">{addon.title}</p>
                      <p className="text-xs text-gray-500">
                        ${addon.price.toFixed(2)}{outOfStock ? " — Out of stock" : ""}
                      </p>
                    </div>
                  </button>
                  <Link
                    to={`/product/${addon.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-craft-slateblue hover:underline flex-shrink-0"
                  >
                    More info
                  </Link>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={skipPendingAction}>Skip</Button>
            <Button className="bg-craft-slateblue hover:bg-craft-slateblue/90 text-white" onClick={confirmPendingAction}>
              {pendingAction === "buy" ? "Buy Now" : "Add to Cart"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
};

export default ProductDetailsPage;

