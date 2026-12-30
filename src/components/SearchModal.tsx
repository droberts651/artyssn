
import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { filterToPublishedShops } from "@/lib/shopVisibility";
import PriceTag from "@/components/PriceTag";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type InstantResult = {
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  image_url: string | null;
  category: string;
  artist_id: string;
  profiles: { full_name: string | null } | null;
};

const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [instantResults, setInstantResults] = useState<InstantResult[]>([]);
  const [instantLoading, setInstantLoading] = useState(false);
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load recent searches from localStorage
  useEffect(() => {
    const savedSearches = localStorage.getItem("recentSearches");
    if (savedSearches) {
      setRecentSearches(JSON.parse(savedSearches));
    }
  }, []);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen]);

  // Trap focus inside modal when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "auto";
    }
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [isOpen]);

  // Clear instant results when modal closes
  useEffect(() => {
    if (!isOpen) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      setInstantResults([]);
      setSearchTerm("");
    }
  }, [isOpen]);

  const fetchInstant = useCallback(async (term: string) => {
    if (term.length < 2) { setInstantResults([]); return; }
    setInstantLoading(true);
    const pattern = `%${term}%`;
    const { data } = await supabase
      .from("items")
      .select(`
        id, title, price, sale_price, image_url, category, artist_id,
        profiles:artist_id ( full_name )
      `)
      .eq("status", "active")
      .eq("is_addon", false)
      .gt("quantity", 0)
      .or(`title.ilike.${pattern},category.ilike.${pattern},tags.ilike.${pattern}`)
      .limit(15); // fetch extra since unpublished shops are filtered out below, then sliced to 6

    const published = await filterToPublishedShops((data || []) as unknown as InstantResult[]);
    setInstantResults(published.slice(0, 6));
    setInstantLoading(false);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchInstant(val.trim()), 200);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;

    // Save search to recent searches
    const newRecentSearches = [
      searchTerm.trim(),
      ...recentSearches.filter((s) => s !== searchTerm.trim()),
    ].slice(0, 5);
    
    setRecentSearches(newRecentSearches);
    localStorage.setItem("recentSearches", JSON.stringify(newRecentSearches));

    // Clear input and navigate to search results page
    const term = searchTerm.trim();
    setSearchTerm("");
    setInstantResults([]);
    navigate(`/search?q=${encodeURIComponent(term)}`);
    onClose();
  };

  const handleRecentSearchClick = (term: string) => {
    navigate(`/search?q=${encodeURIComponent(term)}`);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-start justify-center">
      <div className="bg-white w-full max-w-2xl mt-20 rounded-lg shadow-lg overflow-hidden">
        <div className="p-4 border-b flex justify-between items-center">
          <h2 className="text-lg font-semibold">Search products</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            <X size={20} />
          </Button>
        </div>
        
        <div className="p-4">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 text-gray-400" size={20} />
              <Input
                ref={searchInputRef}
                type="text"
                placeholder="Search for handmade items..."
                className="pl-10 py-6"
                value={searchTerm}
                onChange={handleInputChange}
              />
            </div>
            <Button type="submit" className="bg-craft-navy hover:bg-craft-navy/90 text-white">
              Search
            </Button>
          </form>

          {instantResults.length > 0 && (
            <div className="border border-gray-100 rounded-xl overflow-hidden mt-2 shadow-sm">
              {instantResults.map((item) => (
                <Link
                  key={item.id}
                  to={`/product/${item.id}`}
                  onClick={onClose}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[#EEF5F8] transition-colors border-b border-gray-50 last:border-0"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-gray-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{item.title}</p>
                    <p className="text-xs text-gray-400">
                      {item.profiles?.full_name || "Artist"} · {item.category}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-[#1A4A5C] flex-shrink-0">
                    <PriceTag item={item} />
                  </p>
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
                  onClose();
                }}
                className="w-full text-center text-sm text-[#4A90A4] hover:text-[#1A4A5C] py-3 border-t border-gray-100 transition-colors"
              >
                See all results for "{searchTerm}" →
              </button>
            </div>
          )}

          {instantLoading && searchTerm.length >= 2 && instantResults.length === 0 && (
            <div className="flex items-center justify-center py-4">
              <Loader2 size={16} className="animate-spin text-gray-400" />
            </div>
          )}

          {recentSearches.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-medium text-gray-500 mb-2">Recent searches</h3>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term, index) => (
                  <Button
                    key={index}
                    variant="outline"
                    size="sm"
                    className="text-sm"
                    onClick={() => handleRecentSearchClick(term)}
                  >
                    {term}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
        
        <div className="bg-gray-50 p-4">
          <h3 className="text-sm font-medium text-gray-500 mb-2">Popular categories</h3>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Ceramics", slug: "ceramics" },
              { label: "Painting", slug: "painting" },
              { label: "Textiles", slug: "textiles" },
              { label: "Jewelry", slug: "jewelry" },
              { label: "Woodworking", slug: "woodworking" },
              { label: "Glass Art", slug: "glass" },
              { label: "Paper & Books", slug: "paper" },
              { label: "Leather Goods", slug: "leather" },
            ].map(({ label, slug }) => (
              <Button
                key={slug}
                variant="outline"
                size="sm"
                className="text-sm"
                onClick={() => {
                  navigate(`/categories/${slug}`);
                  onClose();
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SearchModal;
