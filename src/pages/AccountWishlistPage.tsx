import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Heart, Bell, Search, Trash2, ShoppingCart, ExternalLink } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { useAddonPrompt } from "@/hooks/useAddonPrompt";
import PriceTag from "@/components/PriceTag";
import { currentPrice } from "@/lib/sale";
import { useWishlist } from "@/hooks/useWishlist";
import { useFollowArtist } from "@/hooks/useFollowArtist";
import { useSavedSearches } from "@/hooks/useSavedSearches";
import { cn } from "@/lib/utils";

type WishlistItem = {
  wishlistRowId: string;
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  image_url: string | null;
  status: string | null;
  artist_id: string;
};

type FollowedArtist = {
  followRowId: string;
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  store_name: string | null;
  slug: string | null;
};

type Tab = "wishlist" | "following" | "searches";

const AccountWishlistPage = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const { promptAddToCart, AddonPromptDialog } = useAddonPrompt();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { isFollowing, toggleFollow } = useFollowArtist();
  const { savedSearches, deleteSearch } = useSavedSearches();

  const [activeTab, setActiveTab] = useState<Tab>("wishlist");
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [followedArtists, setFollowedArtists] = useState<FollowedArtist[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) { navigate("/auth"); return; }
    fetchAll();
  }, [user?.id]);

  // Re-sync lists when wishlist/follow state changes (cover external navigations)
  useEffect(() => {
    if (!user) return;
    setWishlistItems((prev) => prev.filter((i) => isWishlisted(i.id)));
  }, [isWishlisted]);

  const fetchAll = async () => {
    if (!user) return;
    setIsLoading(true);

    const [wishlistRes, followsRes] = await Promise.all([
      supabase
        .from("wishlists")
        .select("id, item_id, items(id, title, price, sale_price, image_url, status, artist_id)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("artist_follows")
        .select("id, artist_id")
        .eq("follower_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    // Wishlist items
    type WishlistRow = { id: string; items: Omit<WishlistItem, "wishlistRowId"> | null };
    const rawWishlist = (wishlistRes.data ?? []) as unknown as WishlistRow[];
    setWishlistItems(
      rawWishlist
        .filter((r) => r.items)
        .map((r) => ({ wishlistRowId: r.id, ...r.items! }))
    );

    // Followed artists — fetch profiles separately to avoid FK ambiguity
    const artistIds = (followsRes.data ?? []).map((r) => r.artist_id);
    if (artistIds.length > 0) {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, artist_accounts(store_name, slug)")
        .in("id", artistIds);

      type ProfileRow = { id: string; full_name: string | null; avatar_url: string | null; store_name: string | null; slug: string | null };
      const profileMap = new Map<string, ProfileRow>(
        (profileData ?? []).map((p) => {
          const account = p.artist_accounts as { store_name: string | null; slug: string | null } | null;
          return [
            p.id,
            { id: p.id, full_name: p.full_name, avatar_url: p.avatar_url, store_name: account?.store_name ?? null, slug: account?.slug ?? null },
          ];
        })
      );

      setFollowedArtists(
        (followsRes.data ?? []).map((r) => {
          const p = profileMap.get(r.artist_id);
          return {
            followRowId: r.id,
            id: r.artist_id,
            full_name: p?.full_name ?? null,
            avatar_url: p?.avatar_url ?? null,
            store_name: p?.store_name ?? null,
            slug: p?.slug ?? null,
          };
        })
      );
    } else {
      setFollowedArtists([]);
    }

    setIsLoading(false);
  };

  const handleAddToCart = (item: WishlistItem) => {
    promptAddToCart({
      id: item.id,
      name: item.title,
      price: currentPrice(item),
      quantity: 1,
      image: item.image_url ?? "",
    });
  };

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode; count: number }[] = [
    { id: "wishlist",  label: "Wishlist",       icon: <Heart size={15} />,  count: wishlistItems.length },
    { id: "following", label: "Following",       icon: <Bell size={15} />,   count: followedArtists.length },
    { id: "searches",  label: "Saved Searches",  icon: <Search size={15} />, count: savedSearches.length },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow py-10">
        <div className="max-w-5xl mx-auto px-4 md:px-8">

          <h1 className="text-3xl font-bold font-fraunces text-[#1A4A5C] mb-8">My Saves</h1>

          {/* Tabs */}
          <div className="flex border-b border-gray-200 mb-8 gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors",
                  activeTab === tab.id
                    ? "border-[#4A90A4] text-[#4A90A4]"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                )}
              >
                {tab.icon}
                {tab.label}
                {tab.count > 0 && (
                  <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full leading-none">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="py-20 text-center text-gray-600">Loading…</div>
          ) : (
            <>
              {/* ── Wishlist ── */}
              {activeTab === "wishlist" && (
                wishlistItems.length === 0 ? (
                  <div className="py-20 text-center">
                    <Heart size={48} className="mx-auto text-gray-200 mb-4" />
                    <p className="text-gray-500 font-medium">Your wishlist is empty</p>
                    <p className="text-gray-600 text-sm mt-1 mb-6">Tap the heart on any item to save it here.</p>
                    <Button asChild className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
                      <Link to="/categories">Browse Items</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {wishlistItems.map((item) => (
                      <div key={item.id} className="bg-white rounded-lg overflow-hidden shadow-sm border border-gray-100 flex flex-col">
                        <div className="relative h-52 bg-gray-100 overflow-hidden group">
                          <Link to={`/product/${item.id}`}>
                            {item.image_url ? (
                              <img
                                src={item.image_url}
                                alt={item.title}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-gray-600 text-sm">
                                No image
                              </div>
                            )}
                          </Link>
                          {(item.status === "sold_out" || item.status === "sold") && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                              <span className="bg-white text-gray-700 text-xs font-semibold px-3 py-1 rounded-full">
                                Sold Out
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-4 flex flex-col gap-3 flex-1">
                          <div>
                            <h3 className="font-semibold text-[#2C3E4C] hover:text-[#4A90A4] transition-colors leading-snug">
                              <Link to={`/product/${item.id}`}>{item.title}</Link>
                            </h3>
                            <p className="text-lg font-bold text-[#1A4A5C] mt-1">
                              <PriceTag item={item} />
                            </p>
                          </div>

                          <div className="flex gap-2 mt-auto">
                            <Button
                              size="sm"
                              className="flex-1 bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white"
                              disabled={item.status === "sold_out" || item.status === "sold"}
                              onClick={() => handleAddToCart(item)}
                            >
                              <ShoppingCart size={14} className="mr-1.5" />
                              Add to Cart
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-gray-500 hover:text-red-500 hover:bg-red-50 px-2"
                              onClick={() => {
                                toggleWishlist(item.id);
                                setWishlistItems((prev) => prev.filter((i) => i.id !== item.id));
                              }}
                            >
                              <Heart size={15} className="fill-red-400 text-red-400" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* ── Following ── */}
              {activeTab === "following" && (
                followedArtists.length === 0 ? (
                  <div className="py-20 text-center">
                    <Bell size={48} className="mx-auto text-gray-200 mb-4" />
                    <p className="text-gray-500 font-medium">You're not following any artists yet</p>
                    <p className="text-gray-600 text-sm mt-1 mb-6">Follow artists to get notified when they list new work.</p>
                    <Button asChild className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
                      <Link to="/artists">Browse Artists</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {followedArtists.map((artist) => {
                      const artistHandle = artist.slug || artist.id;
                      return (
                      <div key={artist.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-center gap-4">
                        <Link to={`/artists/${artistHandle}`} className="flex-shrink-0">
                          {artist.avatar_url ? (
                            <img
                              src={artist.avatar_url}
                              alt={artist.full_name ?? "Artist"}
                              className="w-14 h-14 rounded-full object-cover ring-2 ring-gray-100"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-full bg-[#2E7D7A] flex items-center justify-center ring-2 ring-gray-100">
                              <span className="text-white text-lg font-bold">
                                {getInitials(artist.full_name)}
                              </span>
                            </div>
                          )}
                        </Link>

                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-[#2C3E4C] truncate">
                            {artist.full_name ?? "Artist"}
                          </p>
                          {artist.store_name && (
                            <p className="text-sm text-gray-500 truncate">{artist.store_name}</p>
                          )}
                          <div className="flex items-center gap-2 mt-2">
                            <Link
                              to={`/artists/${artistHandle}`}
                              className="text-xs text-[#4A90A4] hover:underline flex items-center gap-1"
                            >
                              <ExternalLink size={11} /> Shop
                            </Link>
                            <button
                              className="text-xs text-gray-500 hover:text-red-500 transition-colors"
                              onClick={() => {
                                toggleFollow(artist.id);
                                setFollowedArtists((prev) => prev.filter((a) => a.id !== artist.id));
                              }}
                            >
                              Unfollow
                            </button>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )
              )}

              {/* ── Saved Searches ── */}
              {activeTab === "searches" && (
                savedSearches.length === 0 ? (
                  <div className="py-20 text-center">
                    <Search size={48} className="mx-auto text-gray-200 mb-4" />
                    <p className="text-gray-500 font-medium">No saved searches yet</p>
                    <p className="text-gray-600 text-sm mt-1 mb-6">Save searches to re-run them quickly.</p>
                    <Button asChild className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
                      <Link to="/categories">Start Browsing</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 max-w-lg">
                    {savedSearches.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center gap-3 bg-white border border-gray-100 rounded-lg px-4 py-3 shadow-sm"
                      >
                        <Search size={14} className="text-gray-600 flex-shrink-0" />
                        <span className="flex-1 text-sm text-[#2C3E4C] font-medium truncate">
                          {s.query}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[#4A90A4] hover:bg-[#EEF5F8] text-xs h-7 px-3 flex-shrink-0"
                          onClick={() => navigate(`/search?q=${encodeURIComponent(s.query)}`)}
                        >
                          Run
                        </Button>
                        <button
                          className="text-gray-500 hover:text-red-400 transition-colors flex-shrink-0"
                          onClick={() => deleteSearch(s.id)}
                          aria-label="Delete saved search"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
      <AddonPromptDialog />
    </div>
  );
};

export default AccountWishlistPage;
