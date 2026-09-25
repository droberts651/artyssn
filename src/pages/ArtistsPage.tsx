import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Search } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabaseClient";

type Artist = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  artist_accounts: {
    store_name: string | null;
    is_shop_published: boolean;
    exclude_from_discovery: boolean;
    slug: string | null;
  } | null;
  categories: string[];
  itemCount: number;
};

const ArtistsPage = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterOption, setFilterOption] = useState("All");
  const [artists, setArtists] = useState<Artist[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    const fetchArtists = async () => {
      setIsLoading(true);
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select(`
            id,
            full_name,
            avatar_url,
            bio,
            artist_accounts (
              store_name,
              is_shop_published,
              exclude_from_discovery,
              slug
            )
          `)
          .eq("role", "artist");

        if (error) throw error;

        // Artists aren't discoverable until they've published their shop.
        // artist_accounts.user_id has a UNIQUE constraint, so PostgREST embeds
        // it as a single object here, not an array.
        const publishedArtists = (data || []).filter((artist) => {
          const account = artist.artist_accounts as { store_name: string | null; is_shop_published: boolean; exclude_from_discovery: boolean; slug: string | null } | null;
          return account?.is_shop_published && !account.exclude_from_discovery;
        });

        // Enrich each artist with their item categories and count
        const enriched = await Promise.all(
          publishedArtists.map(async (artist) => {
            const { data: items } = await supabase
              .from("items")
              .select("category")
              .eq("artist_id", artist.id)
              .eq("status", "active")
              .eq("is_addon", false);

            const artistCategories = [
              ...new Set((items || []).map((i) => i.category).filter((c): c is string => Boolean(c)))
            ];

            return {
              ...artist,
              artist_accounts: artist.artist_accounts as { store_name: string | null; is_shop_published: boolean; exclude_from_discovery: boolean; slug: string | null } | null,
              categories: artistCategories,
              itemCount: items?.length || 0,
            };
          })
        );

        // Build unique category list for filter dropdown
        const allCategories = [
          ...new Set(enriched.flatMap((a) => a.categories))
        ].sort();
        setCategories(allCategories);
        setArtists(enriched);
      } catch (err) {
        console.error("Failed to fetch artists:", err instanceof Error ? err.message : err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchArtists();
  }, []);

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const filteredArtists = artists.filter((artist) => {
    const matchesSearch =
      !searchTerm ||
      artist.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      artist.artist_accounts?.store_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      artist.categories.some((c) => c.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesFilter =
      filterOption === "All" || artist.categories.includes(filterOption);

    return matchesSearch && matchesFilter;
  });

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">
        <section className="bg-[#A9D6E5] bg-opacity-20 py-[17px]">
          <div className="container-custom">
            <h1 className="text-4xl md:text-5xl font-bold text-[#4A90A4] mb-4 text-center font-fraunces">
              Meet Our Artists
            </h1>
            <p className="text-center text-gray-600 max-w-3xl mx-auto mb-8">
              Discover the talented artists behind our handcrafted items. Each artist brings
              their own unique skills, perspective, and passion to create beautiful, one-of-a-kind pieces.
            </p>

            {/* Search and filter */}
            <div className="flex flex-col md:flex-row gap-4 mb-12 max-w-4xl mx-auto">
              <div className="relative flex-grow">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
                <Input
                  type="text"
                  placeholder="Search artists by name or specialty..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-white border-[#D1E8E2] focus:border-[#4A90A4]"
                />
              </div>
              <select
                value={filterOption}
                onChange={(e) => setFilterOption(e.target.value)}
                className="px-4 py-2 rounded-md border border-[#D1E8E2] focus:outline-none focus:ring-2 focus:ring-[#4A90A4] bg-white"
              >
                <option value="All">All Specialties</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="py-12 bg-white">
          <div className="container-custom">
            {isLoading ? (
              <div className="flex justify-center items-center py-24">
                <LoadingSpinner />
              </div>
            ) : filteredArtists.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600">
                  {artists.length === 0
                    ? "No artists have joined yet — check back soon!"
                    : "No artists found matching your criteria."}
                </p>
                {artists.length > 0 && (
                  <Button
                    className="mt-4 bg-[#4A90A4] hover:bg-opacity-90"
                    onClick={() => {
                      setSearchTerm("");
                      setFilterOption("All");
                    }}
                  >
                    Reset Filters
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {filteredArtists.map((artist) => {
                  const artistHandle = artist.artist_accounts?.slug || artist.id;
                  return (
                  <div key={artist.id} className="bg-white rounded-lg overflow-hidden shadow-md card-hover">
                    <Link to={`/artists/${artistHandle}`} className="flex h-64 overflow-hidden bg-gray-100 items-center justify-center">
                      {artist.avatar_url ? (
                        <img
                          src={artist.avatar_url}
                          alt={artist.full_name || "Artist"}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-500 hover:scale-110"
                        />
                      ) : (
                        <div className="w-24 h-24 rounded-full bg-[#4A90A4] flex items-center justify-center">
                          <span className="text-white text-3xl font-bold">
                            {getInitials(artist.full_name)}
                          </span>
                        </div>
                      )}
                    </Link>
                    <div className="p-5">
                      <h3 className="text-xl font-semibold text-[#4A90A4]">
                        {artist.full_name || "Artyssn Artist"}
                      </h3>
                      {artist.artist_accounts?.store_name && (
                        <p className="text-craft-slateblue font-medium text-sm">
                          {artist.artist_accounts.store_name}
                        </p>
                      )}
                      {artist.bio && (
                        <p className="text-gray-700 text-sm font-semibold mt-1 line-clamp-2">
                          {artist.bio}
                        </p>
                      )}
                      {artist.categories.length > 0 && (
                        <p className="text-gray-500 text-sm mt-1">
                          {artist.categories.slice(0, 2).join(" · ")}
                        </p>
                      )}
                      <p className="text-gray-600 text-sm mt-1 mb-4">
                        {artist.itemCount} item{artist.itemCount !== 1 ? "s" : ""} listed
                      </p>
                      <div className="flex justify-end items-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[#4A90A4] hover:bg-[#D1E8E2]"
                          asChild
                        >
                          <Link to={`/artists/${artistHandle}/shop`}>
                            <ExternalLink size={16} className="mr-2" /> View Shop
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default ArtistsPage;

