import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShoppingCart, BookmarkPlus, BookmarkCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { CartItem } from "@/store/cartStore";
import { useAddonPrompt } from "@/hooks/useAddonPrompt";
import PriceTag from "@/components/PriceTag";
import { currentPrice } from "@/lib/sale";
import { useSavedSearches } from "@/hooks/useSavedSearches";
import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "@/lib/shopVisibility";

type SearchResult = {
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  category: string;
  quantity: number;
  status: string;
  image_url: string | null;
  artist_id: string;
  tags: string | null;
  created_at: string;
  profiles: { full_name: string | null; bio: string | null } | null;
};

type SortOrder = "relevance" | "newest" | "price-low" | "price-high";

const SORT_OPTIONS: [SortOrder, string][] = [
  ["relevance", "Best match"],
  ["newest", "Newest"],
  ["price-low", "Price: Low to High"],
  ["price-high", "Price: High to Low"],
];

const scoreItem = (item: SearchResult, term: string): number => {
  const t = term.toLowerCase();
  let score = 0;
  if (item.title?.toLowerCase().includes(t)) score += 100;
  if (item.category?.toLowerCase().includes(t)) score += 50;
  if (item.tags?.toLowerCase().includes(t)) score += 30;
  if (item.profiles?.bio?.toLowerCase().includes(t)) score += 10;
  if (item.title?.toLowerCase() === t) score += 200;
  return score;
};

const ITEM_SELECT = `
  id,
  title,
  price,
  sale_price,
  category,
  quantity,
  status,
  image_url,
  artist_id,
  tags,
  created_at,
  profiles:artist_id ( full_name, bio )
`;

const SearchResultsPage = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { promptAddToCart, AddonPromptDialog } = useAddonPrompt();
  const { saveSearch, isAlreadySaved } = useSavedSearches();

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("relevance");
  const [filtersOpen, setFiltersOpen] = useState(false);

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
    setSelectedCategories([]);
    setPriceMin("");
    setPriceMax("");
    setSortOrder("relevance");

    const run = async () => {
      const pattern = `%${trimmed}%`;

      // Query 1: items whose own fields match
      const itemsPromise = supabase
        .from("items")
        .select(ITEM_SELECT)
        .eq("status", "active")
        .eq("is_addon", false)
        .gt("quantity", 0)
        .or(`title.ilike.${pattern},description.ilike.${pattern},category.ilike.${pattern},tags.ilike.${pattern}`)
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
          .select(ITEM_SELECT)
          .eq("status", "active")
          .eq("is_addon", false)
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

      const published = await filterToPublishedShops(merged);
      const ranked = [...published].sort((a, b) => scoreItem(b, trimmed) - scoreItem(a, trimmed));

      setResults(ranked);
      setIsLoading(false);
    };

    run().catch((err) => {
      if (activeQueryRef.current !== trimmed) return;
      console.error("Search failed:", err);
      setIsLoading(false);
    });
  }, [query]);

  const availableCategories = useMemo(
    () => [...new Set(results.map((r) => r.category).filter(Boolean))].sort(),
    [results]
  );

  const displayResults = useMemo(() => {
    let filtered = results;

    if (selectedCategories.length > 0) {
      filtered = filtered.filter((item) => item.category && selectedCategories.includes(item.category));
    }

    const min = parseFloat(priceMin);
    const max = parseFloat(priceMax);
    if (!isNaN(min)) filtered = filtered.filter((item) => currentPrice(item) >= min);
    if (!isNaN(max)) filtered = filtered.filter((item) => currentPrice(item) <= max);

    if (sortOrder === "relevance") return filtered; // already ranked
    if (sortOrder === "newest") {
      return [...filtered].sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
    }
    if (sortOrder === "price-low") return [...filtered].sort((a, b) => currentPrice(a) - currentPrice(b));
    if (sortOrder === "price-high") return [...filtered].sort((a, b) => currentPrice(b) - currentPrice(a));
    return filtered;
  }, [results, selectedCategories, priceMin, priceMax, sortOrder]);

  const clearFilters = () => {
    setSelectedCategories([]);
    setPriceMin("");
    setPriceMax("");
    setSortOrder("relevance");
  };

  const hasActiveFilters = selectedCategories.length > 0 || !!priceMin || !!priceMax || sortOrder !== "relevance";

  const handleAddToCart = (item: SearchResult) => {
    const cartItem: CartItem = {
      id: item.id,
      name: item.title,
      price: currentPrice(item),
      quantity: 1,
      image: item.image_url ?? "",
    };
    promptAddToCart(cartItem);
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
          ) : results.length === 0 ? (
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
          ) : (
            <div className="flex gap-8">

              {/* Filters sidebar */}
              <aside className={`w-56 flex-shrink-0 ${filtersOpen ? "block" : "hidden"} md:block`}>
                <div className="bg-white rounded-xl border border-gray-100 p-4 space-y-6 sticky top-6">

                  {/* Sort */}
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Sort by</p>
                    <div className="space-y-1">
                      {SORT_OPTIONS.map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setSortOrder(value)}
                          className={`w-full text-left text-sm px-3 py-1.5 rounded-lg transition-colors ${
                            sortOrder === value
                              ? "bg-[#EEF5F8] text-[#1A4A5C] font-medium"
                              : "text-gray-600 hover:bg-gray-50"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Price range */}
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Price</p>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        placeholder="Min"
                        value={priceMin}
                        onChange={(e) => setPriceMin(e.target.value)}
                        className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                        min="0"
                      />
                      <span className="text-gray-400 text-xs">–</span>
                      <input
                        type="number"
                        placeholder="Max"
                        value={priceMax}
                        onChange={(e) => setPriceMax(e.target.value)}
                        className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
                        min="0"
                      />
                    </div>
                  </div>

                  {/* Category */}
                  {availableCategories.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Category</p>
                      <div className="space-y-1 max-h-64 overflow-y-auto">
                        {availableCategories.map((cat) => (
                          <label key={cat} className="flex items-center gap-2 cursor-pointer group">
                            <input
                              type="checkbox"
                              checked={selectedCategories.includes(cat)}
                              onChange={(e) => {
                                setSelectedCategories((prev) =>
                                  e.target.checked ? [...prev, cat] : prev.filter((c) => c !== cat)
                                );
                              }}
                              className="rounded border-gray-300 text-[#4A90A4] focus:ring-[#4A90A4]"
                            />
                            <span className="text-sm text-gray-600 group-hover:text-gray-800 transition-colors">
                              {cat}
                            </span>
                            <span className="text-xs text-gray-400 ml-auto">
                              {results.filter((r) => r.category === cat).length}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clear filters */}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-xs text-[#4A90A4] hover:text-[#1A4A5C] transition-colors"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>
              </aside>

              {/* Results */}
              <div className="flex-1 min-w-0">
                {/* Mobile filter toggle + result count */}
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm text-gray-600">
                    {displayResults.length} {displayResults.length === 1 ? "result" : "results"}
                    {displayResults.length !== results.length && ` (filtered from ${results.length})`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((v) => !v)}
                    className="md:hidden text-sm text-[#4A90A4] border border-[#C2E0EA] px-3 py-1.5 rounded-lg"
                  >
                    {filtersOpen ? "Hide filters" : "Filters"}
                    {(selectedCategories.length > 0 || priceMin || priceMax) && (
                      <span className="ml-1 bg-[#4A90A4] text-white text-xs rounded-full w-4 h-4 inline-flex items-center justify-center">
                        {selectedCategories.length + (priceMin ? 1 : 0) + (priceMax ? 1 : 0)}
                      </span>
                    )}
                  </button>
                </div>

                {displayResults.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {displayResults.map((item) => (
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
                            <Button
                              size="icon"
                              variant="secondary"
                              className="rounded-full bg-craft-navy text-white hover:bg-craft-navy/90 pointer-events-auto"
                              onClick={(e) => {
                                e.preventDefault();
                                handleAddToCart(item);
                              }}
                            >
                              <ShoppingCart size={18} />
                            </Button>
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
                            <PriceTag item={item} />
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
                    <p className="text-gray-600 mb-3">No results match your current filters.</p>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-sm text-[#4A90A4] hover:underline"
                    >
                      Clear filters to see all {results.length} results
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
      <AddonPromptDialog />
    </div>
  );
};

export default SearchResultsPage;
