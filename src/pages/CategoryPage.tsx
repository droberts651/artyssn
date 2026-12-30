import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  Palette, Scissors, Gem, Flame, Home, Leaf, BookOpen,
  Sparkles, Hammer, Layers, Star, Shirt, PenLine, Mountain,
  TreePine, Briefcase, Coffee, Aperture, ArrowLeft, ShoppingCart,
  Package,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { useAddonPrompt } from "@/hooks/useAddonPrompt";
import PriceTag from "@/components/PriceTag";
import { currentPrice } from "@/lib/sale";
import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "@/lib/shopVisibility";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

// ── Top-level category definitions ──────────────────────────────────────────
// subcategories must match the values artists pick in CreateItemForm exactly
const TOP_LEVEL_CATEGORIES = [
  {
    slug: "ceramics",
    label: "Ceramics",
    Icon: Coffee,
    color: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-100",
    subcategories: ["Ceramics", "Ceramics & Pottery", "Functional Ware", "Ceramic Sculpture", "Ceramic Tiles", "Vessels", "Tableware"],
  },
  {
    slug: "woodworking",
    label: "Woodworking",
    Icon: TreePine,
    color: "bg-orange-50",
    text: "text-orange-700",
    border: "border-orange-100",
    subcategories: ["Woodworking", "Wood Furniture", "Wood Carving", "Wood Utensils", "Turnery", "Cabinetry"],
  },
  {
    slug: "textiles",
    label: "Textiles",
    Icon: Scissors,
    color: "bg-purple-50",
    text: "text-purple-700",
    border: "border-purple-100",
    subcategories: ["Textiles & Fiber Arts", "Weaving", "Knitting", "Crochet", "Quilting", "Felting", "Embroidery"],
  },
  {
    slug: "leather",
    label: "Leather Goods",
    Icon: Briefcase,
    color: "bg-yellow-50",
    text: "text-yellow-700",
    border: "border-yellow-100",
    subcategories: ["Leatherworking", "Leather Bags", "Belts", "Wallets", "Saddlery", "Leather Cases"],
  },
  {
    slug: "jewelry",
    label: "Jewelry",
    Icon: Gem,
    color: "bg-pink-50",
    text: "text-pink-700",
    border: "border-pink-100",
    subcategories: ["Jewelry & Metalsmithing", "Rings", "Necklaces", "Silverwork", "Brasswork", "Hand-Forged Adornment"],
  },
  {
    slug: "blacksmithing",
    label: "Blacksmithing",
    Icon: Hammer,
    color: "bg-slate-50",
    text: "text-slate-700",
    border: "border-slate-200",
    subcategories: ["Blacksmithing & Ironwork", "Hand-Forged Tools", "Decorative Ironwork", "Knives", "Gates"],
  },
  {
    slug: "glass",
    label: "Glass Art",
    Icon: Aperture,
    color: "bg-cyan-50",
    text: "text-cyan-700",
    border: "border-cyan-100",
    subcategories: ["Glasswork", "Blown Glass", "Stained Glass", "Fused Glass", "Glass Beads"],
  },
  {
    slug: "paper",
    label: "Paper & Books",
    Icon: BookOpen,
    color: "bg-green-50",
    text: "text-green-700",
    border: "border-green-100",
    subcategories: ["Paper Goods & Book Arts", "Handmade Paper", "Journals", "Prints", "Cards"],
  },
  {
    slug: "painting",
    label: "Painting",
    Icon: Palette,
    color: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-100",
    subcategories: ["Painting & Illustration", "Original Paintings", "Drawings", "Hand-Rendered Art"],
  },
  {
    slug: "printmaking",
    label: "Printmaking",
    Icon: Layers,
    color: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-100",
    subcategories: ["Printmaking", "Screen Printing", "Linocut", "Etching", "Letterpress"],
  },
  {
    slug: "sculpture",
    label: "Sculpture",
    Icon: Mountain,
    color: "bg-stone-50",
    text: "text-stone-700",
    border: "border-stone-200",
    subcategories: ["Sculpture & Carving", "Stone Sculpture", "Mixed Media Sculpture"],
  },
  {
    slug: "soap-candles",
    label: "Soap & Candles",
    Icon: Flame,
    color: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-100",
    subcategories: ["Soap, Candle & Fragrance Making", "Soaps", "Candles", "Incense", "Perfumes"],
  },
  {
    slug: "fashion",
    label: "Fashion",
    Icon: Shirt,
    color: "bg-violet-50",
    text: "text-violet-700",
    border: "border-violet-100",
    subcategories: ["Fashion & Apparel", "Handmade Clothing", "Handmade Hats", "Scarves", "Bespoke Garments"],
  },
  {
    slug: "home-decor",
    label: "Home Décor",
    Icon: Home,
    color: "bg-teal-50",
    text: "text-teal-700",
    border: "border-teal-100",
    subcategories: ["Home Décor", "Wall Hangings", "Baskets", "Pillows", "Decorative Objects"],
  },
  {
    slug: "toys",
    label: "Toys & Dolls",
    Icon: Star,
    color: "bg-lime-50",
    text: "text-lime-700",
    border: "border-lime-100",
    subcategories: ["Toy & Doll Making", "Wooden Toys", "Plush Toys", "Collectible Dolls"],
  },
  {
    slug: "natural-crafts",
    label: "Natural Crafts",
    Icon: Leaf,
    color: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-100",
    subcategories: ["Natural Crafts", "Basketry", "Florals & Wreaths", "Bark Work"],
  },
  {
    slug: "stationery",
    label: "Stationery",
    Icon: PenLine,
    color: "bg-sky-50",
    text: "text-sky-700",
    border: "border-sky-100",
    subcategories: ["Stationery & Calligraphy", "Hand Lettering", "Invitations", "Custom Paper Sets"],
  },
  {
    slug: "mixed-media",
    label: "Mixed Media",
    Icon: Sparkles,
    color: "bg-fuchsia-50",
    text: "text-fuchsia-700",
    border: "border-fuchsia-100",
    subcategories: ["Mixed Media & Contemporary Craft", "Assemblage", "Experimental Design", "Musical Instrument Making"],
  },
] as const;

type TopLevelCategory = typeof TOP_LEVEL_CATEGORIES[number];

// ── Product type ─────────────────────────────────────────────────────────────
type Product = {
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  image_url: string | null;
  category: string;
  quantity: number;
  artist_id: string;
  profiles: { full_name: string | null } | null;
};

// ── Component ─────────────────────────────────────────────────────────────────
const CategoryPage = () => {
  const { categoryName } = useParams<{ categoryName: string }>();
  const navigate = useNavigate();
  const { promptAddToCart, AddonPromptDialog } = useAddonPrompt();

  const [isLoading, setIsLoading] = useState(true);
  // Index view state
  const [visibleCategories, setVisibleCategories] = useState<(TopLevelCategory & { itemCount: number; coverImage: string | null })[]>([]);
  // Detail view state
  const [items, setItems] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<TopLevelCategory | null>(null);

  // Only the detail view (a specific category slug) gets its own canonical —
  // the bare /categories index keeps the site-wide default.
  useDocumentMeta(
    categoryName
      ? {
          title: `${activeCategory?.label ?? categoryName} | Artyssn`,
          canonical: `https://artyssn.com/categories/${categoryName}`,
        }
      : {}
  );

  useEffect(() => {
    if (categoryName) {
      loadDetail(categoryName);
    } else {
      loadIndex();
    }
  }, [categoryName]);

  const loadIndex = async () => {
    setIsLoading(true);
    try {
      // Fetch all active items — category + image_url for counts and cover photos
      const { data, error } = await supabase
        .from("items")
        .select("category, image_url, artist_id")
        .eq("status", "active")
        .eq("is_addon", false)
        .gt("quantity", 0);

      if (error) throw error;

      const visibleItems = await filterToPublishedShops(data || []);

      // Build count map and image pool per DB category string
      const countMap: Record<string, number> = {};
      const imagesByCategory: Record<string, string[]> = {};
      for (const row of visibleItems) {
        if (!row.category) continue;
        countMap[row.category] = (countMap[row.category] || 0) + 1;
        if (row.image_url) {
          if (!imagesByCategory[row.category]) imagesByCategory[row.category] = [];
          imagesByCategory[row.category].push(row.image_url);
        }
      }

      // Map to top-level, sum counts, pick a random cover image, filter empty
      const enriched = TOP_LEVEL_CATEGORIES.map((cat) => {
        const itemCount = cat.subcategories.reduce((sum, sub) => sum + (countMap[sub] || 0), 0);
        const allImages = cat.subcategories.flatMap((sub) => imagesByCategory[sub] || []);
        const coverImage = allImages.length > 0
          ? allImages[Math.floor(Math.random() * allImages.length)]
          : null;
        return { ...cat, itemCount, coverImage };
      }).filter((cat) => cat.itemCount > 0);

      setVisibleCategories(enriched);
    } catch (err) {
      toast({ title: "Failed to load categories", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const loadDetail = async (slug: string) => {
    setIsLoading(true);
    const cat = TOP_LEVEL_CATEGORIES.find((c) => c.slug === slug) ?? null;
    setActiveCategory(cat);

    if (!cat) {
      setIsLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("items")
        .select("id, title, price, sale_price, image_url, category, quantity, artist_id, profiles:artist_id(full_name)")
        .in("category", cat.subcategories as unknown as string[])
        .eq("status", "active")
        .eq("is_addon", false)
        .gt("quantity", 0)
        .order("created_at", { ascending: false });

      if (error) throw error;
      const mapped = (data || []).map(item => ({
        ...item,
        profiles: item.profiles as { full_name: string | null } | null,
      })) as Product[];
      setItems(await filterToPublishedShops(mapped));
    } catch (err) {
      toast({ title: "Failed to load items", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddToCart = (item: Product) => {
    promptAddToCart({ id: item.id, name: item.title, price: currentPrice(item), quantity: 1, image: item.image_url || "" });
  };

  // ── Loading ───────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex items-center justify-center bg-neutral-200">
          <LoadingSpinner />
        </div>
        <Footer />
      </div>
    );
  }

  // ── Detail view ──────────────────────────────────────────────────────────
  if (categoryName) {
    if (!activeCategory) {
      return (
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <div className="flex-grow flex flex-col items-center justify-center gap-4 bg-neutral-200">
            <p className="text-xl font-semibold text-gray-600">Category not found</p>
            <Button onClick={() => navigate("/categories")} variant="outline">
              <ArrowLeft className="mr-2 h-4 w-4" /> All Categories
            </Button>
          </div>
          <Footer />
        </div>
      );
    }

    const { Icon, label, color, text } = activeCategory;

    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow bg-neutral-200 py-12">
          <div className="container-custom">
            <div className="flex items-center gap-4 mb-8">
              <Button variant="outline" onClick={() => navigate("/categories")} className="flex items-center gap-2">
                <ArrowLeft size={16} /> All Categories
              </Button>
              <div className="flex items-center gap-3">
                <div className={`h-10 w-10 rounded-lg ${color} flex items-center justify-center`}>
                  <Icon className={`h-5 w-5 ${text}`} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-800">{label}</h1>
                  <p className="text-sm text-gray-600">{items.length} {items.length === 1 ? "item" : "items"}</p>
                </div>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-100 py-20 text-center">
                <Package className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                <p className="text-gray-500">No items available in this category right now.</p>
                <Button onClick={() => navigate("/categories")} variant="outline" className="mt-6">
                  Browse other categories
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {items.map((item) => (
                  <div key={item.id} className="bg-white rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                    <div className="relative h-56 overflow-hidden group bg-gray-100">
                      {item.image_url ? (
                        <Link to={`/product/${item.id}`}>
                          <img
                            src={item.image_url}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </Link>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                          <Package size={32} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                        <Button
                          size="icon"
                          className="rounded-full bg-[#4A90A4] text-white hover:bg-[#62A8BC] pointer-events-auto"
                          onClick={() => handleAddToCart(item)}
                        >
                          <ShoppingCart size={18} />
                        </Button>
                      </div>
                    </div>
                    <div className="p-4">
                      <Link to={`/product/${item.id}`} className="font-semibold text-gray-800 hover:text-[#4A90A4] transition-colors line-clamp-2 block mb-1">
                        {item.title}
                      </Link>
                      <p className="text-xs text-gray-600 mb-3">
                        by <Link to={`/artists/${item.artist_id}`} className="hover:text-[#4A90A4] hover:underline transition-colors">{item.profiles?.full_name || "Artyssn Artist"}</Link>
                      </p>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#4A90A4]"><PriceTag item={item} /></span>
                        <Button variant="ghost" size="sm" asChild className="text-gray-500 hover:text-[#4A90A4] p-0 h-auto">
                          <Link to={`/product/${item.id}`}>View</Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {items.length > 0 && (
              <div className="text-center mt-10">
                <Button className="btn-primary" asChild>
                  <Link to="/browse">Browse Artyssn</Link>
                </Button>
              </div>
            )}
          </div>
        </main>
        <Footer />
        <AddonPromptDialog />
      </div>
    );
  }

  // ── Index view ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-neutral-200 py-12">
        <div className="container-custom">
          <h1 className="text-3xl md:text-4xl font-bold text-[#4A90A4] mb-2">Browse by Category</h1>
          <p className="text-gray-700 mb-10">Explore handmade goods from independent artists</p>

          {visibleCategories.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-100 py-20 text-center">
              <Package className="mx-auto h-12 w-12 text-gray-300 mb-4" />
              <p className="text-lg font-semibold text-gray-600 mb-2">No listings yet</p>
              <p className="text-gray-600 text-sm">Categories will appear here once artists start listing items.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              {visibleCategories.map(({ slug, label, Icon, color, text, border, itemCount, coverImage }) => (
                <Link
                  key={slug}
                  to={`/categories/${slug}`}
                  className={`group relative flex flex-col items-center gap-2 p-4 rounded-xl border overflow-hidden ${color} ${border} hover:shadow-md transition-all hover:-translate-y-0.5`}
                >
                  {/* Background image */}
                  {coverImage && (
                    <div
                      className="absolute inset-0 bg-cover bg-center"
                      style={{ backgroundImage: `url(${coverImage})` }}
                    />
                  )}
                  {/* Darkening mask — 10% */}
                  <div className="absolute inset-0 bg-black/35" />
                  {/* Foreground content */}
                  <div className={`relative z-10 h-9 w-9 rounded-lg ${color} flex items-center justify-center ring-1 ${border} group-hover:scale-110 transition-transform`}>
                    <Icon className="h-4.5 w-4.5 text-[#4A90A4]" />
                  </div>
                  <div className="relative z-10 text-center">
                    <p className="font-semibold text-sm text-white">{label}</p>
                    <p className="text-xs text-white/80 mt-0.5">
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="text-center mt-10">
            <Button className="btn-primary" asChild>
              <Link to="/browse">Browse Artyssn</Link>
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CategoryPage;
