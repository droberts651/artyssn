import { useState, useEffect } from "react";
import { Heart, ShoppingCart, Search, Package } from "lucide-react";
import { motion } from "framer-motion";
import { Parallax } from "react-scroll-parallax";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "@/lib/shopVisibility";
import { useAddonPrompt } from "@/hooks/useAddonPrompt";
import PriceTag from "@/components/PriceTag";
import { currentPrice } from "@/lib/sale";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Item = {
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  image_url: string | null;
  category: string | null;
  created_at: string;
  artist_id: string;
  profiles: {
    full_name: string | null;
  } | null;
};

const BrowsePage = () => {
  const [heroImages, setHeroImages] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [motionVariants, setMotionVariants] = useState({
    initial: { opacity: 0, scale: 1.05, x: 0, y: 0, filter: "blur(8px)" },
    animate: { opacity: 1, scale: 1, x: 0, y: 0, filter: "blur(0px)" },
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("newest");
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState<string[]>([]);
  const { promptAddToCart, AddonPromptDialog } = useAddonPrompt();

  useEffect(() => {
    supabase
      .from("hero_images")
      .select("url")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setHeroImages(data.map((r) => r.url));
        }
      });
  }, []);

  useEffect(() => {
    if (heroImages.length < 2) return;

    const interval = setInterval(() => {
      setPrevIndex(currentIndex);
      setCurrentIndex((prev) => (prev + 1) % heroImages.length);
      const x = (Math.random() - 0.5) * 20;
      const y = (Math.random() - 0.5) * 20;
      const scale = 1 + Math.random() * 0.02;
      setMotionVariants({
        initial: { opacity: 0, scale, x, y, filter: "blur(8px)" },
        animate: { opacity: 1, scale: 1, x: 0, y: 0, filter: "blur(0px)" },
      });
    }, 20000);
    return () => clearInterval(interval);
  }, [currentIndex, heroImages.length]);

  useEffect(() => {
    const fetchItems = async () => {
      setIsLoading(true);
      try {
        const { data, error } = await supabase
          .from("items")
          .select(`
            id,
            title,
            price,
            sale_price,
            image_url,
            category,
            created_at,
            artist_id,
            profiles:artist_id (
              full_name
            )
          `)
          .eq("status", "active")
          .eq("is_addon", false)
          .order("created_at", { ascending: false });

        if (error) throw error;

        const mapped = (data || []).map((item) => ({
          ...item,
          profiles: item.profiles as { full_name: string | null } | null,
        }));
        const fetched = await filterToPublishedShops(mapped);
        setItems(fetched);

        const uniqueCategories = [
          ...new Set(fetched.map((i) => i.category).filter((c): c is string => Boolean(c))),
        ].sort();
        setCategories(uniqueCategories);
      } catch (err) {
        console.error("Failed to fetch items:", err instanceof Error ? err.message : err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchItems();
  }, []);

  const handleAddToCart = (item: Item) => {
    promptAddToCart({
      id: item.id,
      name: item.title,
      price: currentPrice(item),
      quantity: 1,
      image: item.image_url || "",
    });
  };

  const filteredItems = items
    .filter((item) => {
      const matchesCategory =
        categoryFilter === "All" || item.category === categoryFilter;
      const matchesSearch =
        !searchTerm ||
        item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.profiles?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.category?.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortOrder === "newest")
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortOrder === "oldest")
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortOrder === "price-low") return currentPrice(a) - currentPrice(b);
      if (sortOrder === "price-high") return currentPrice(b) - currentPrice(a);
      return 0;
    });

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">
        {/* Hero — 37.5% of landing hero (500px → 188px, text clamp scaled) */}
        <section className="relative h-[188px] flex items-center justify-start overflow-hidden bg-craft-slateblue">
          <div className="absolute inset-0 bg-craft-slateblue z-0" />

          {prevIndex !== null && heroImages[prevIndex] && (
            <motion.div
              key={`prev-${prevIndex}`}
              initial={{ opacity: 1, scale: 1, x: 0, y: 0, filter: "blur(0px)" }}
              animate={{ opacity: 0, scale: 1.05 }}
              transition={{ duration: 2 }}
              className="absolute inset-0 bg-cover bg-center z-0"
              style={{
                backgroundImage: `url(${heroImages[prevIndex]})`,
                mixBlendMode: "overlay",
              }}
            />
          )}

          {heroImages[currentIndex] && (
            <motion.div
              key={`current-${currentIndex}`}
              initial={motionVariants.initial}
              animate={motionVariants.animate}
              transition={{ duration: 2 }}
              className="absolute inset-0 bg-cover bg-center z-0"
              style={{ backgroundImage: `url(${heroImages[currentIndex]})` }}
            />
          )}

          <div className="absolute inset-0 bg-black/40 z-10" />

          <div className="relative z-20 text-white w-full px-6 md:px-12 -mt-[88px]">
            <Parallax speed={-5}>
              <div className="w-full">
                <h1
                  className="font-inter font-bold mb-4 text-[clamp(2.8125rem,5.625vw+0.5625rem,6.75rem)] leading-[1.1]"
                  style={{ textShadow: "4px 6px 10px rgba(0, 0, 0, 0.75)" }}
                >
                  Artyssn
                </h1>
                <p className="text-fluid-small mb-4"></p>
              </div>
            </Parallax>
          </div>
        </section>

        {/* Filters */}
        <section className="bg-[#A9D6E5] bg-opacity-20 py-8">
          <div className="container-custom">
            <div className="flex flex-col md:flex-row gap-4 max-w-4xl mx-auto">
              <div className="relative flex-grow">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <Input
                  type="text"
                  placeholder="Search items..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-white border-[#D1E8E2] focus:border-[#4A90A4]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Categories</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={sortOrder} onValueChange={setSortOrder}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest</SelectItem>
                    <SelectItem value="oldest">Oldest</SelectItem>
                    <SelectItem value="price-low">Price: Low to High</SelectItem>
                    <SelectItem value="price-high">Price: High to Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </section>

        {/* Items */}
        <section className="py-12 bg-white">
          <div className="container-custom">
            {isLoading ? (
              <div className="flex justify-center items-center py-24">
                <LoadingSpinner />
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600">
                  {items.length === 0
                    ? "No items listed yet — check back soon!"
                    : "No items found matching your criteria."}
                </p>
                {items.length > 0 && (
                  <Button
                    className="mt-4 bg-[#4A90A4] hover:bg-opacity-90"
                    onClick={() => {
                      setSearchTerm("");
                      setCategoryFilter("All");
                    }}
                  >
                    Reset Filters
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {filteredItems.map((item) => (
                  <div key={item.id} className="bg-white rounded-lg overflow-hidden shadow-md card-hover">
                    <div className="relative h-64 overflow-hidden group">
                      <Link to={`/product/${item.id}`}>
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gray-100 text-gray-300">
                            <Package size={32} />
                          </div>
                        )}
                      </Link>
                      <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                        <div className="flex gap-3">
                          <Button
                            size="icon"
                            variant="secondary"
                            className="rounded-full bg-white text-[#4A90A4] hover:bg-white/90 pointer-events-auto"
                          >
                            <Heart size={18} />
                          </Button>
                          <Button
                            size="icon"
                            variant="secondary"
                            className="rounded-full bg-[#4A90A4] text-white hover:bg-[#62A8BC] pointer-events-auto"
                            onClick={() => handleAddToCart(item)}
                          >
                            <ShoppingCart size={18} />
                          </Button>
                        </div>
                      </div>
                    </div>
                    <div className="p-5">
                      <h3 className="text-lg font-semibold text-[#4A90A4] hover:text-[#A9D6E5] transition-colors duration-300">
                        <Link to={`/product/${item.id}`}>{item.title}</Link>
                      </h3>
                      <p className="text-gray-600 text-sm">
                        by{" "}
                        <Link
                          to={`/artists/${item.artist_id}`}
                          className="hover:text-[#4A90A4] hover:underline transition-colors"
                        >
                          {item.profiles?.full_name || "Artyssn Artist"}
                        </Link>
                      </p>
                      <div className="mt-3 flex justify-between items-center">
                        <span className="text-[#4A90A4] font-semibold">
                          <PriceTag item={item} />
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[#4A90A4] hover:text-[#A9D6E5]"
                          asChild
                        >
                          <Link to={`/product/${item.id}`}>View Details</Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
      <AddonPromptDialog />
    </div>
  );
};

export default BrowsePage;
