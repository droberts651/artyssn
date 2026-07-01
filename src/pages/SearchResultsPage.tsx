import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShoppingCart, BookmarkPlus, BookmarkCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useCartStore, CartItem } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";
import { useSavedSearches } from "@/hooks/useSavedSearches";
import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "@/lib/shopVisibility";

type SearchResult = {
  id: string;
  title: string;
  price: number;
  category: string;
  quantity: number;
  status: string;
  image_url: string | null;
  artist_id: string;
  profiles: { full_name: string | null; bio: string | null } | null;
};

const SearchResultsPage = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { addItem } = useCartStore();
  const { saveSearch, isAlreadySaved } = useSavedSearches();

  // Tracks the query that triggered the in-flight fetch so stale responses
  // from a previous query don't overwrite results from a newer one.
  const activeQueryRef = useRef<string>("");

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }

    activeQueryRef.current = trimmed;
    setIsLoading(true);

    const run = async () => {
      const pattern = `%${trimmed}%`;

      // Query 1: items whose own fields match
      const itemsPromise = supabase
        .from("items")
        .select(`
          id,
          title,
          price,
          category,
          quantity,
          status,
          image_url,
          artist_id,
          profiles:artist_id ( full_name, bio )
        `)
        .eq("status", "active")
        .gt("quantity", 0)
        .or(`title.ilike.${pattern},description.ilike.${pattern},category.ilike.${pattern}`)
        .limit(50);

      // Query 2: profiles whose full_name matches — then fetch those artists' items
      const profilesPromise = supabase
        .from("profiles")
        .select("id")
        .ilike("full_name", pattern);

      const [itemsResult, profilesResult] = await Promise.all([itemsPromise, profilesPromise]);

      // Bail out if a newer query has already taken over
      if (activeQueryRef.current !== trimmed) return;

      let artistItems: SearchResult[] = [];
      if (profilesResult.data && profilesResult.data.length > 0) {
        const artistIds = profilesResult.data.map((p) => p.id);
        const { data } = await supabase
          .from("items")
          .select(`
            id,
            title,
            price,
            category,
            quantity,
            status,
            image_url,
            artist_id,
            profiles:artist_id ( full_name, bio )
          `)
          .eq("status", "active")
          .gt("quantity", 0)
          .in("artist_id", artistIds)
          .limit(50);
        artistItems = (data as unknown as SearchResult[]) ?? [];
      }

      if (activeQueryRef.current !== trimmed) return;

      // Merge both result sets, deduplicate by id
      const seen = new Set<string>();
      const merged = [
        ...((itemsResult.data as unknown as SearchResult[]) ?? []),
        ...artistItems,
      ].filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });

      setResults(await filterToPublishedShops(merged));
      setIsLoading(false);
    };

    run().catch((err) => {
      if (activeQueryRef.current !== trimmed) return;
      console.error("Search failed:", err);
      setIsLoading(false);
    });
  }, [query]);

  const handleAddToCart = (item: SearchResult) => {
    const cartItem: CartItem = {
      id: item.id,
      name: item.title,
      price: item.price,
      quantity: 1,
      image: item.image_url ?? "",
    };
    addItem(cartItem);
    toast({
      title: "Added to cart",
      description: `${item.title} has been added to your cart.`,
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow py-12">
        <div className="container-custom">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-craft-navy mb-2">
              Search Results for "{query}"
            </h1>
            <div className="flex items-center gap-4">
              <p className="text-gray-600">
                {isLoading
                  ? "Searching…"
                  : `${results.length} ${results.length === 1 ? "result" : "results"} found`}
              </p>
              {query.trim() && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-[#4A90A4] hover:bg-[#EEF5F8] h-7 px-2 text-xs gap-1.5"
                  onClick={() => saveSearch(query)}
                  disabled={isAlreadySaved(query)}
                >
                  {isAlreadySaved(query) ? (
                    <><BookmarkCheck size={13} /> Saved</>
                  ) : (
                    <><BookmarkPlus size={13} /> Save search</>
                  )}
                </Button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-24">
              <LoadingSpinner />
            </div>
          ) : results.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {results.map((item) => (
                <Card key={item.id} className="overflow-hidden h-full flex flex-col">
                  <div className="relative h-48 overflow-hidden group">
                    <Link to={`/product/${item.id}`}>
                      <img
                        src={item.image_url ?? ""}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                      />
                    </Link>
                    <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                      <div className="pointer-events-auto">
                        <Button
                          size="icon"
                          variant="secondary"
                          className="rounded-full bg-craft-navy text-white hover:bg-craft-navy/90"
                          onClick={(e) => {
                            e.preventDefault();
                            handleAddToCart(item);
                          }}
                        >
                          <ShoppingCart size={18} />
                        </Button>
                      </div>
                    </div>
                  </div>
                  <CardContent className="p-4 flex-grow">
                    <h3 className="text-lg font-semibold text-craft-navy hover:text-craft-slateblue transition-colors duration-300">
                      <Link to={`/product/${item.id}`}>{item.title}</Link>
                    </h3>
                    <p className="text-gray-600 text-sm">
                      by <Link to={`/artists/${item.artist_id}`} className="hover:text-[#4A90A4] hover:underline transition-colors">{item.profiles?.full_name ?? "Artyssn Artist"}</Link>
                    </p>
                    {item.profiles?.bio && (
                      <p className="text-gray-700 text-sm font-semibold mt-1 line-clamp-2">
                        {item.profiles.bio}
                      </p>
                    )}
                  </CardContent>
                  <CardFooter className="border-t p-4 flex justify-between items-center">
                    <span className="text-craft-navy font-semibold">
                      ${item.price.toFixed(2)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-craft-navy hover:text-craft-slateblue"
                      onClick={() => handleAddToCart(item)}
                    >
                      Add to Cart
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-16">
              <h2 className="text-xl font-medium text-gray-700">No results found</h2>
              <p className="text-gray-700 mt-2">
                Try searching with different keywords or browse our categories.
              </p>
              <Button
                className="mt-6 bg-craft-slateblue hover:bg-craft-slateblue/90"
                onClick={() => window.history.back()}
              >
                Go Back
              </Button>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default SearchResultsPage;
