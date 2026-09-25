import { useState, useEffect } from "react";
import { ExternalLink } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";

type Artist = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  artist_accounts: {
    store_name: string | null;
    slug: string | null;
  } | null;
  itemCount?: number;
  categories?: string[];
};

const FeaturedArtists = () => {
  const [artists, setArtists] = useState<Artist[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchArtists = async () => {
      try {
        // Fetch profiles with artist role, joined with artist_accounts
        // (fetch extra since unpublished shops are filtered out below, then sliced to 4)
        const { data, error } = await supabase
          .from("profiles")
          .select(`
            id,
            full_name,
            avatar_url,
            artist_accounts (
              store_name,
              is_shop_published,
              exclude_from_discovery,
              slug
            )
          `)
          .eq("role", "artist")
          .limit(50);

        if (error) throw error;

        // artist_accounts.user_id has a UNIQUE constraint, so PostgREST embeds
        // it as a single object here, not an array.
        const published = (data || [])
          .filter((artist) => {
            const account = artist.artist_accounts as { is_shop_published: boolean; exclude_from_discovery: boolean } | null;
            return account?.is_shop_published && !account.exclude_from_discovery;
          })
          .slice(0, 4);

        // For each artist fetch their item count and categories
        const enriched = await Promise.all(
          published.map(async (artist) => {
            const { data: items } = await supabase
              .from("items")
              .select("category")
              .eq("artist_id", artist.id)
              .eq("status", "active")
              .eq("is_addon", false);

            const categories = [
              ...new Set((items || []).map((i) => i.category).filter((c): c is string => Boolean(c)))
            ];

            return {
              ...artist,
              itemCount: items?.length || 0,
              categories,
            };
          })
        );

        setArtists(enriched);
      } catch (err) {
        console.error("Failed to fetch artists:", err instanceof Error ? err.message : err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchArtists();
  }, []);

  // Fallback avatar using initials
  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  return (
    <section className="py-16 bg-craft-sage">
      <div className="container-custom">
        <h2 className="section-title text-center !text-[#4A90A4] [filter:drop-shadow(0px_2px_8px_rgba(91,138,136,0.5))] [-webkit-text-stroke:0.5px_rgba(255,255,255,0.2)]">Meet Some of Our Artists</h2>
        <p className="text-center text-gray-300 max-w-2xl mx-auto mb-12">
          Get to know the talented people behind our handcrafted items and support independent artists.
        </p>

        {isLoading ? (
          <div className="flex justify-center items-center py-24">
            <LoadingSpinner />
          </div>
        ) : artists.length === 0 ? (
          <div className="text-center py-24 text-gray-300">
            <p className="text-lg">No artists have joined yet — check back soon!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {artists.map((artist) => {
              const artistHandle = artist.artist_accounts?.slug || artist.id;
              return (
              <div key={artist.id} className="bg-white rounded-lg overflow-hidden shadow-md card-hover">
                <Link to={`/artists/${artistHandle}`} className="flex h-64 overflow-hidden bg-gray-100 items-center justify-center">
                  {artist.avatar_url ? (
                    <img
                      src={artist.avatar_url}
                      alt={artist.full_name || "Artist"}
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-110"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-[#2E7D7A] flex items-center justify-center">
                      <span className="text-white text-3xl font-bold">
                        {getInitials(artist.full_name)}
                      </span>
                    </div>
                  )}
                </Link>
                <div className="p-5">
                  <h3 className="text-xl font-semibold text-gray-800">
                    {artist.full_name || "Artyssn Artist"}
                  </h3>
                  {artist.artist_accounts?.store_name && (
                    <p className="text-[#4A90A4] font-medium text-sm">
                      {artist.artist_accounts.store_name}
                    </p>
                  )}
                  {artist.categories && artist.categories.length > 0 && (
                    <p className="text-gray-500 text-sm mt-1">
                      {artist.categories.slice(0, 2).join(" · ")}
                    </p>
                  )}
                  <p className="text-gray-600 text-sm mt-1">
                    {artist.itemCount} item{artist.itemCount !== 1 ? "s" : ""} listed
                  </p>
                  <div className="flex justify-end items-center mt-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#4A90A4]"
                      asChild
                    >
                      <Link to={`/artists/${artistHandle}`}>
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

        <div className="text-center mt-12">
          <Button className="btn-primary" asChild>
            <Link to="/artists">View All Artists</Link>
          </Button>
        </div>
      </div>
    </section>
  );
};

export default FeaturedArtists;
