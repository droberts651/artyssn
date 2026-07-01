import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ShoppingCart, Clock } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabaseClient";
import { formatShortMonthYear } from "@/lib/dateUtils";
import { useCartStore } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";

type SoldItem = {
  id: string;
  product_id: string | null;
  item_title: string | null;
  item_image_url: string | null;
  item_price: number;
  quantity: number;
  artist_id: string | null;
  sold_at: string;
  artist_name: string | null;
};

const relativeTime = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins || 1}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const wks = Math.floor(days / 7);
  if (wks < 5) return `${wks}w ago`;
  return formatShortMonthYear(iso);
};

const SoldItemsPage = () => {
  const [soldItems, setSoldItems] = useState<SoldItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { addItem } = useCartStore();

  useEffect(() => {
    const fetchSold = async () => {
      setIsLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke("sold-items-feed");
        if (error) throw error;
        setSoldItems(data || []);
      } catch (err) {
        console.error("Failed to fetch sold items:", err instanceof Error ? err.message : err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSold();
  }, []);

  const handleAddToCart = (item: SoldItem) => {
    if (!item.product_id || !item.item_title) return;
    addItem({
      id: item.product_id,
      name: item.item_title,
      price: item.item_price / 100,
      quantity: 1,
      image: item.item_image_url || "",
    });
    toast({
      title: "Added to cart",
      description: `${item.item_title} added to your cart`,
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">

        {/* Header */}
        <section className="bg-[#A9D6E5] bg-opacity-20 py-12">
          <div className="container-custom text-center">
            <h1 className="text-4xl md:text-5xl font-bold text-[#4A90A4] mb-4 font-fraunces">
              Recently Sold
            </h1>
            <p className="text-gray-600 max-w-2xl mx-auto">
              Real pieces, bought by real people. Browse what our community has been
              loving lately — most items are made in limited quantities, so grab yours while it lasts.
            </p>
          </div>
        </section>

        {/* Grid */}
        <section className="py-12 bg-white">
          <div className="container-custom">
            {isLoading ? (
              <div className="flex justify-center items-center py-24">
                <LoadingSpinner />
              </div>
            ) : soldItems.length === 0 ? (
              <div className="text-center py-20">
                <p className="text-xl text-gray-500 mb-4">
                  No completed sales yet — be the first to grab something!
                </p>
                <Button asChild className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
                  <Link to="/new-arrivals">Browse New Arrivals</Link>
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {soldItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-lg overflow-hidden shadow-md card-hover border border-gray-100"
                  >
                    {/* Image */}
                    <div className="relative h-56 overflow-hidden group bg-gray-100">
                      {item.item_image_url ? (
                        item.product_id ? (
                          <Link to={`/product/${item.product_id}`}>
                            <img
                              src={item.item_image_url}
                              alt={item.item_title || "Sold item"}
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 cursor-pointer"
                            />
                          </Link>
                        ) : (
                          <img
                            src={item.item_image_url}
                            alt={item.item_title || "Sold item"}
                            className="w-full h-full object-cover"
                          />
                        )
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-600 text-sm">
                          No image
                        </div>
                      )}

                      {/* Sold badge */}
                      <div className="absolute top-2 left-2 flex items-center gap-1 bg-white/90 backdrop-blur-sm text-[#4A90A4] text-xs font-medium px-2 py-1 rounded-full shadow-sm">
                        <Clock size={11} />
                        {relativeTime(item.sold_at)}
                      </div>

                      {/* Cart overlay */}
                      {item.product_id && (
                        <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                          <div className="pointer-events-auto">
                            <Button
                              size="icon"
                              variant="secondary"
                              className="rounded-full bg-craft-slateblue text-white hover:bg-craft-slateblue/90"
                              onClick={() => handleAddToCart(item)}
                            >
                              <ShoppingCart size={18} />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="p-4">
                      <h3 className="font-semibold text-gray-800 leading-snug line-clamp-2 hover:text-[#4A90A4] transition-colors">
                        {item.product_id ? (
                          <Link to={`/product/${item.product_id}`}>
                            {item.item_title}
                          </Link>
                        ) : (
                          item.item_title
                        )}
                      </h3>

                      {item.artist_name && (
                        <p className="text-gray-500 text-sm mt-0.5">
                          by{" "}
                          {item.artist_id ? (
                            <Link
                              to={`/artists/${item.artist_id}`}
                              className="hover:text-[#4A90A4] hover:underline"
                            >
                              {item.artist_name}
                            </Link>
                          ) : (
                            item.artist_name
                          )}
                        </p>
                      )}

                      <div className="mt-3 flex justify-between items-center">
                        <span className="text-[#4A90A4] font-semibold">
                          ${(item.item_price / 100).toFixed(2)}
                        </span>
                        {item.product_id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-[#4A90A4] hover:bg-[#D1E8E2]"
                            asChild
                          >
                            <Link to={`/product/${item.product_id}`}>View</Link>
                          </Button>
                        )}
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
    </div>
  );
};

export default SoldItemsPage;

