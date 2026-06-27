import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabaseClient";
import { useCartStore } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";
import { WishlistButton } from "@/components/WishlistButton";

type ArtistProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  artist_accounts: { store_name: string | null; banner_image_url: string | null } | null;
};

type Item = {
  id: string;
  title: string;
  price: number;
  image_url: string | null;
  category: string | null;
  quantity: number;
  status: string;
};

const ItemCard = ({ item, onAddToCart }: { item: Item; onAddToCart: (item: Item) => void }) => (
  <div className="bg-white rounded-lg overflow-hidden shadow-md card-hover">
    <div className="relative h-56 overflow-hidden group bg-gray-100">
      {item.image_url ? (
        <Link to={`/product/${item.id}`}>
          <img
            src={item.image_url}
            alt={item.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 cursor-pointer"
          />
        </Link>
      ) : (
        <div className="w-full h-full flex items-center justify-center text-gray-300 text-sm">No image</div>
      )}
      <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
        <div className="pointer-events-auto flex gap-2">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="rounded-full bg-craft-slateblue text-white hover:bg-craft-slateblue/90"
            onClick={() => onAddToCart(item)}
          >
            <ShoppingCart size={18} />
          </Button>
          <WishlistButton itemId={item.id} className="bg-white/90 hover:bg-white" />
        </div>
      </div>
    </div>
    <div className="p-4">
      <h3 className="font-semibold text-craft-navy hover:text-[#4A90A4] transition-colors">
        <Link to={`/product/${item.id}`}>{item.title}</Link>
      </h3>
      <div className="mt-3 flex justify-between items-center">
        <span className="text-craft-navy font-semibold">${item.price.toFixed(2)}</span>
        <Button variant="ghost" size="sm" className="text-craft-navy hover:bg-[#5B8A88] hover:text-white" asChild>
          <Link to={`/product/${item.id}`}>View</Link>
        </Button>
      </div>
    </div>
  </div>
);

const ArtistShopPage = () => {
  const { id } = useParams<{ id: string }>();
  const { addItem } = useCartStore();

  const [artist, setArtist] = useState<ArtistProfile | null>(null);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [featuredItems, setFeaturedItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) return;

    const fetchShop = async () => {
      setIsLoading(true);
      try {
        const [profileRes, itemsRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url, artist_accounts(store_name, banner_image_url)")
            .eq("id", id)
            .eq("role", "artist")
            .single(),
          supabase
            .from("items")
            .select("id, title, price, image_url, category, quantity, status")
            .eq("artist_id", id)
            .eq("status", "active")
            .order("created_at", { ascending: false }),
        ]);

        if (profileRes.error || !profileRes.data) {
          setNotFound(true);
          return;
        }

        const raw = profileRes.data as ArtistProfile & { artist_accounts: { store_name: string | null; banner_image_url: string | null }[] | null };
        setArtist({ ...raw, artist_accounts: raw.artist_accounts?.[0] ?? null });

        const items = itemsRes.data || [];
        setAllItems(items);

        const { data: featuredData } = await supabase
          .from("items")
          .select("id, featured_order")
          .eq("artist_id", id)
          .eq("status", "active")
          .eq("is_featured", true);

        if (featuredData && featuredData.length > 0) {
          const orderMap = new Map(featuredData.map((i) => [i.id, i.featured_order ?? 9999]));
          const featured = items
            .filter((i) => orderMap.has(i.id))
            .sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
          setFeaturedItems(featured);
        }
      } catch {
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchShop();
  }, [id]);

  const handleAddToCart = (item: Item) => {
    addItem({ id: item.id, name: item.title, price: item.price, quantity: 1, image: item.image_url || "" });
    toast({ title: "Added to cart", description: `${item.title} added to your cart` });
  };

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex items-center justify-center"><LoadingSpinner /></div>
        <Footer />
      </div>
    );
  }

  if (notFound || !artist) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex flex-col items-center justify-center gap-4 text-center px-4">
          <p className="text-2xl font-semibold text-gray-700">Shop not found</p>
          <Button asChild className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
            <Link to="/artists">Browse All Artists</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const storeName = artist.artist_accounts?.store_name;
  const heroImage = artist.artist_accounts?.banner_image_url || allItems.find((i) => i.image_url)?.image_url;
  const hasFeatured = featuredItems.length > 0;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">

        {/* ── Compact hero ── */}
        <div className="relative w-full h-48 md:h-64 overflow-hidden bg-gray-200">
          {heroImage ? (
            <img src={heroImage} alt={storeName || artist.full_name || "Artist"} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full" style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 60%, #B8D4D0 100%)" }} />
          )}
          <div className="absolute inset-0 bg-black/40" />

          <Link
            to={`/artists/${id}`}
            className="absolute top-5 left-5 md:top-7 md:left-8 flex items-center gap-2 text-white text-sm bg-black/30 hover:bg-black/50 px-3 py-2 rounded-lg transition-colors backdrop-blur-sm"
          >
            <ArrowLeft size={15} /> About {storeName || artist.full_name || "Artist"}
          </Link>

          <div className="absolute bottom-0 left-0 right-0 px-6 md:px-12 py-5 bg-gradient-to-t from-black/70 via-black/30 to-transparent">
            <div className="max-w-6xl mx-auto flex items-end gap-4">
              <div className="flex-shrink-0">
                {artist.avatar_url ? (
                  <img src={artist.avatar_url} alt={artist.full_name || "Artist"} className="w-14 h-14 md:w-16 md:h-16 rounded-full object-cover ring-2 ring-white/60 shadow-md" />
                ) : (
                  <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-[#2E7D7A] flex items-center justify-center ring-2 ring-white/60 shadow-md">
                    <span className="text-white text-lg md:text-xl font-bold">{getInitials(artist.full_name)}</span>
                  </div>
                )}
              </div>
              <div className="pb-0.5">
                <h1 className="text-xl md:text-2xl font-bold text-white font-fraunces leading-tight drop-shadow-md">
                  {storeName || artist.full_name || "Shop"}
                </h1>
                {storeName && artist.full_name && (
                  <p className="text-white/80 text-sm">by {artist.full_name}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Featured section ── */}
        {hasFeatured && (
          <section className="py-12 bg-neutral-200">
            <div className="container-custom">
              <div className="mb-8">
                <h2 className="text-2xl font-bold font-fraunces text-[#5B8A88] [filter:drop-shadow(0px_2px_6px_rgba(91,138,136,0.4))]">
                  Featured items
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {featuredItems.map((item) => (
                  <ItemCard key={item.id} item={item} onAddToCart={handleAddToCart} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── All items ── */}
        <section id="shop" className={`py-12 ${hasFeatured ? "bg-white" : "bg-neutral-200"}`}>
          <div className="container-custom">
            {hasFeatured && (
              <div className="mb-8 flex items-center gap-4">
                <h2 className="text-2xl font-bold font-fraunces text-[#5B8A88]">All Items</h2>
                <div className="flex-1 h-px bg-gray-200" />
                <span className="text-sm text-gray-400">{allItems.length} listing{allItems.length !== 1 ? "s" : ""}</span>
              </div>
            )}

            {allItems.length === 0 ? (
              <div className="text-center py-16 text-gray-700">
                <p className="text-lg">This artist hasn't listed any items yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {allItems.map((item) => (
                  <ItemCard key={item.id} item={item} onAddToCart={handleAddToCart} />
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

export default ArtistShopPage;
