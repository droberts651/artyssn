import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  Heart, ShoppingCart, Share2, ArrowLeft,
  ChevronDown, ChevronUp, Loader2, ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { toast } from "@/hooks/use-toast";
import { useCartStore } from "@/store/cartStore";
import { supabase } from "@/lib/supabaseClient";

type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  shipping_cost: number;
  category: string;
  tags: string | null;
  quantity: number;
  status: string;
  artist_id: string;
  profiles: {
    full_name: string | null;
    avatar_url: string | null;
    artist_accounts: {
      store_name: string | null;
    } | null;
  } | null;
};

type ProductImage = {
  id: string;
  url: string;
  display_order: number;
  is_cover: boolean;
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

const STORY_TYPE_STYLES: Record<string, { badge: string; border: string }> = {
  source:     { badge: "bg-teal-50 text-teal-800",     border: "border-teal-200" },
  material:   { badge: "bg-amber-50 text-amber-800",   border: "border-amber-200" },
  care:       { badge: "bg-blue-50 text-blue-800",     border: "border-blue-200" },
  display:    { badge: "bg-green-50 text-green-800",   border: "border-green-200" },
  process:    { badge: "bg-purple-50 text-purple-800", border: "border-purple-200" },
  collection: { badge: "bg-pink-50 text-pink-800",     border: "border-pink-200" },
  other:      { badge: "bg-gray-50 text-gray-700",     border: "border-gray-200" },
};

const STORY_TYPE_LABELS: Record<string, string> = {
  source:     "Source story",
  material:   "Material source",
  care:       "Care instructions",
  display:    "Display suggestions",
  process:    "âš’ï¸ Process notes",
  collection: "Collection notes",
  other:      "Other",
};

const ProductDetailsPage = () => {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const { addItem } = useCartStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [stories, setStories] = useState<AttachedStory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [expandedStoryId, setExpandedStoryId] = useState<string | null>(null);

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
            shipping_cost,
            category,
            tags,
            quantity,
            status,
            artist_id,
            profiles:artist_id (
              full_name,
              avatar_url,
              artist_accounts (
                store_name
              )
            )
          `)
          .eq("id", productId)
          .single();

        if (error || !data) {
          setNotFound(true);
          return;
        }

        setProduct(data);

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
        const published = (storyData || []).filter(
          (s: any) => s.artist_stories?.is_published
        );
        setStories(published);

      } catch (err: any) {
        console.error("Failed to load product:", err.message);
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProduct();
  }, [productId]);

  const handleAddToCart = () => {
    if (!product) return;
    addItem({
      id: product.id,
      name: product.title,
      price: product.price,
      quantity,
      image: images[0]?.url || "",
    });
    toast({
      title: "Added to cart",
      description: `${quantity} Ã— ${product.title} added to your cart`,
    });
  };

  const handleBuyNow = () => {
    if (!product) return;
    addItem({
      id: product.id,
      name: product.title,
      price: product.price,
      quantity,
      image: images[0]?.url || "",
    });
    navigate("/checkout");
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({ title: "Link copied to clipboard!" });
  };

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  if (isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 size={36} className="animate-spin text-[#19747E]" />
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
          <h1 className="text-2xl font-bold text-[#19747E] mb-4">Product Not Found</h1>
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
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={16} /> Back
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">

            {/* Images */}
            <div>
              <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden mb-4">
                {images[selectedImageIndex] && (
                  <img
                    src={images[selectedImageIndex].url}
                    alt={product.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              {images.length > 1 && (
                <div className="flex gap-3 flex-wrap">
                  {images.map((image, index) => (
                    <button
                      key={image.id}
                      className={`w-20 h-20 rounded-md overflow-hidden flex-shrink-0 transition-all ${
                        selectedImageIndex === index
                          ? "ring-2 ring-[#19747E]"
                          : "opacity-60 hover:opacity-100"
                      }`}
                      onClick={() => setSelectedImageIndex(index)}
                    >
                      <img
                        src={image.url}
                        alt={`${product.title} ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product details */}
            <div>
              {/* Artist */}
              <div className="flex items-center gap-3 mb-4">
                <div className="w-9 h-9 rounded-full bg-[#19747E] flex items-center justify-center overflow-hidden flex-shrink-0">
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
                  <p className="text-sm font-medium text-[#19747E]">{artistName}</p>
                  {storeName && (
                    <p className="text-xs text-gray-400">{storeName}</p>
                  )}
                </div>
              </div>

              <h1 className="text-3xl font-bold text-gray-900 mb-2">{product.title}</h1>
              <p className="text-2xl font-semibold text-[#19747E] mb-2">
                ${product.price.toFixed(2)}
              </p>
              {product.shipping_cost > 0 && (
                <p className="text-sm text-gray-400 mb-6">
                  + ${product.shipping_cost.toFixed(2)} shipping
                </p>
              )}
              {product.shipping_cost === 0 && (
                <p className="text-sm text-green-600 mb-6">Free shipping</p>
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
                      <span className="text-red-500 ml-2">Out of Stock</span>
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

              {/* CTA buttons */}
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

              {/* Save / Share */}
              <div className="flex items-center gap-4 text-gray-400">
                <button className="flex items-center gap-1 hover:text-[#19747E] transition-colors text-sm">
                  <Heart size={16} /> Save
                </button>
                <button
                  className="flex items-center gap-1 hover:text-[#19747E] transition-colors text-sm"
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
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-4">
                From the artist
              </p>
              <div className="space-y-3">
                {stories.map((s) => {
                  const story = s.artist_stories;
                  const styles = STORY_TYPE_STYLES[story.story_type] || STORY_TYPE_STYLES.other;
                  const label = STORY_TYPE_LABELS[story.story_type] || "Other";
                  const isExpanded = expandedStoryId === story.id;

                  return (
                    <div
                      key={story.id}
                      className={`border rounded-lg overflow-hidden ${styles.border}`}
                    >
                      {/* Accordion trigger */}
                      <button
                        className="w-full flex items-center justify-between p-4 text-left hover:bg-gray-50 transition-colors"
                        onClick={() =>
                          setExpandedStoryId(isExpanded ? null : story.id)
                        }
                      >
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${styles.badge}`}>
                            {label}
                          </span>
                          <span className="text-sm font-medium text-gray-800">
                            {story.title}
                          </span>
                        </div>
                        {isExpanded ? (
                          <ChevronUp size={16} className="text-gray-400 flex-shrink-0 ml-2" />
                        ) : (
                          <ChevronDown size={16} className="text-gray-400 flex-shrink-0 ml-2" />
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
                            <p className="text-sm text-gray-400 italic mt-3">
                              No summary available.
                            </p>
                          )}
                          {story.slug && (
                            <Link
                              to={`/stories/${story.slug}`}
                              className="inline-flex items-center gap-1 mt-3 text-sm text-[#19747E] hover:underline font-medium"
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

        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ProductDetailsPage;
