import { useState, useEffect } from "react";
import { Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { useCartStore } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "@/lib/shopVisibility";
import LoadingSpinner from "@/components/LoadingSpinner";

type Item = {
  id: string;
  title: string;
  price: number;
  image_url: string;
  category: string;
  artist_id: string;
  profiles: {
    full_name: string | null;
  } | null;
};

const RecentItems = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { addItem } = useCartStore();

  useEffect(() => {
    const fetchItems = async () => {
      try {
        const { data, error } = await supabase
          .from("items")
          .select(`
            id,
            title,
            price,
            image_url,
            category,
            artist_id,
            profiles:artist_id (
              full_name
            )
          `)
          .eq("status", "active")
          .eq("is_addon", false)
          .order("created_at", { ascending: false })
          .limit(24); // fetch extra since some may be filtered out below, then slice to 6

        if (error) throw error;
        const mapped = (data || []).map(item => ({
          ...item,
          profiles: item.profiles as { full_name: string | null } | null,
        }));
        const published = await filterToPublishedShops(mapped);
        setItems(published.slice(0, 6));
      } catch (err) {
        console.error("Failed to fetch items:", err instanceof Error ? err.message : err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchItems();
  }, []);

  const handleAddToCart = (item: Item) => {
    addItem({
      id: item.id,
      name: item.title,
      price: item.price,
      quantity: 1,
      image: item.image_url,
    });
    toast({
      title: "Added to cart",
      description: `${item.title} added to your cart`,
    });
  };

  return (
    <section className="py-16 bg-neutral-300">
      <div className="container-custom">
        <h2 className="section-title font-fraunces md:text-[54px] !text-[#4A90A4] [filter:drop-shadow(2px_3px_4px_rgba(0,0,0,0.30))] mb-2">Recently Added</h2>
        <div className="flex items-center justify-between mb-12">
          <p className="text-gray-600 md:text-2xl [filter:drop-shadow(1px_2px_3px_rgba(0,0,0,0.25))] whitespace-nowrap">
            Discover our newest handcrafted items from talented independent artists.
          </p>
          <Button className="btn-primary shrink-0 ml-6" asChild>
            <Link to="/browse">Browse Artyssn</Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center py-24">
            <LoadingSpinner />
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-24 text-gray-600">
            <p className="text-lg">No items listed yet — check back soon!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {items.map(item => (
              <div key={item.id} className="bg-white rounded-lg overflow-hidden shadow-md card-hover">
                <div className="relative h-64 overflow-hidden group">
                  <Link to={`/product/${item.id}`}>
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 cursor-pointer"
                    />
                  </Link>
                  <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                    <div className="flex gap-3 pointer-events-auto">
                      <Button
                        size="icon"
                        variant="secondary"
                        className="rounded-full bg-white text-craft-navy hover:bg-white/90"
                      >
                        <Heart size={18} />
                      </Button>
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
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-semibold text-craft-navy hover:text-craft-slateblue transition-colors duration-300">
                    <Link to={`/product/${item.id}`}>{item.title}</Link>
                  </h3>
                  <p className="text-gray-600 text-sm">
                    by <Link to={`/artists/${item.artist_id}`} className="hover:text-[#4A90A4] hover:underline transition-colors">{item.profiles?.full_name || "Artyssn Artist"}</Link>
                  </p>
                  <div className="mt-3 flex justify-between items-center">
                    <span className="text-craft-navy font-semibold">
                      ${item.price.toFixed(2)}
                    </span>
                    <Button
                      size="sm"
                      className="text-craft-navy hover:bg-[#5B8A88] hover:text-white"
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
  );
};

export default RecentItems;
