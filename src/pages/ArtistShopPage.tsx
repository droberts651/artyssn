import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ShoppingCart, Star, AlertCircle, Coffee } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabaseClient";
import { useAddonPrompt } from "@/hooks/useAddonPrompt";
import PriceTag from "@/components/PriceTag";
import { currentPrice, isSaleActive } from "@/lib/sale";
import { useAuthStore } from "@/lib/auth";
import { WishlistButton } from "@/components/WishlistButton";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { resolveArtistUserId } from "@/lib/artistIdentity";

type ArtistProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  artist_accounts: {
    store_name: string | null;
    banner_image_url: string | null;
    is_shop_published: boolean;
    on_break: boolean;
    break_returns_at: string | null;
    break_message: string | null;
    shop_logo_url: string | null;
    store_sale_percent: number | null;
    store_sale_ends_at: string | null;
    store_sale_message: string | null;
    bogo_percent: number | null;
    bogo_ends_at: string | null;
    bogo_message: string | null;
  } | null;
};

type Item = {
  id: string;
  title: string;
  price: number;
  sale_price?: number | null;
  image_url: string | null;
  category: string | null;
  quantity: number;
  status: string | null;
};

const ItemCard = ({ item, onAddToCart, onBreak }: { item: Item; onAddToCart: (item: Item) => void; onBreak: boolean }) => (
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
        <div className="w-full h-full flex items-center justify-center text-gray-600 text-sm">No image</div>
      )}
      <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
        <div className="flex gap-2">
          {!onBreak && item.status === "active" && item.quantity > 0 && (
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="rounded-full bg-craft-slateblue text-white hover:bg-craft-slateblue/90 pointer-events-auto"
              onClick={() => onAddToCart(item)}
            >
              <ShoppingCart size={18} />
            </Button>
          )}
          <WishlistButton itemId={item.id} className="bg-white/90 hover:bg-white pointer-events-auto" />
        </div>
      </div>
    </div>
    <div className="p-4">
      <h3 className="font-semibold text-craft-navy hover:text-[#4A90A4] transition-colors">
        <Link to={`/product/${item.id}`}>{item.title}</Link>
      </h3>
      <div className="mt-3 flex justify-between items-center">
        <span className="text-craft-navy font-semibold">{item.status === "sold" || item.status === "sold_out" ? "Sold" : <PriceTag item={item} />}</span>
        <Button variant="ghost" size="sm" className="text-craft-navy hover:bg-[#5B8A88] hover:text-white" asChild>
          <Link to={`/product/${item.id}`}>View</Link>
        </Button>
      </div>
    </div>
  </div>
);

// Add-ons are small extras, not the main event — image and footprint are
// ~75% smaller than ItemCard (56px thumbnail vs. a 224px hero image), laid
// out as a compact row instead of a tall card.
const AddonCard = ({ item, onAddToCart, onBreak }: { item: Item; onAddToCart: (item: Item) => void; onBreak: boolean }) => (
  <div className="bg-white rounded-lg shadow-sm border border-gray-100 flex items-center gap-3 p-2">
    <Link to={`/product/${item.id}`} className="flex-shrink-0">
      {item.image_url ? (
        <img
          src={item.image_url}
          alt={item.title}
          loading="lazy"
          className="w-14 h-14 rounded object-cover"
        />
      ) : (
        <div className="w-14 h-14 rounded bg-gray-100 flex items-center justify-center text-gray-600 text-[10px]">No image</div>
      )}
    </Link>
    <div className="flex-1 min-w-0">
      <Link to={`/product/${item.id}`} className="text-xs font-medium text-craft-navy hover:text-[#4A90A4] transition-colors line-clamp-2">
        {item.title}
      </Link>
      <p className="text-xs font-semibold text-craft-navy mt-0.5">${item.price.toFixed(2)}</p>
    </div>
    {!onBreak && (
      <Button
        type="button"
        size="icon"
        variant="secondary"
        className="rounded-full bg-craft-slateblue text-white hover:bg-craft-slateblue/90 flex-shrink-0 w-8 h-8"
        onClick={() => onAddToCart(item)}
      >
        <ShoppingCart size={14} />
      </Button>
    )}
  </div>
);

const ArtistShopPage = () => {
  const { id } = useParams<{ id: string }>();
  const { promptAddToCart, AddonPromptDialog } = useAddonPrompt();
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [artist, setArtist] = useState<ArtistProfile | null>(null);
  const [resolvedId, setResolvedId] = useState<string | null>(null);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [featuredItems, setFeaturedItems] = useState<Item[]>([]);
  const [soldItems, setSoldItems] = useState<Item[]>([]);
  const [addons, setAddons] = useState<Item[]>([]);
  const [reviewStats, setReviewStats] = useState<{ avg: number; count: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const shopDisplayName = artist?.artist_accounts?.store_name || artist?.full_name;
  useDocumentMeta({
    title: shopDisplayName ? `${shopDisplayName}'s Shop | Artyssn` : undefined,
    canonical: id ? `https://artyssn.com/artists/${id}/shop` : undefined,
  });

  useEffect(() => {
    if (!id) return;

    const fetchShop = async () => {
      setIsLoading(true);
      try {
        const artistUserId = await resolveArtistUserId(id);
        if (!artistUserId) {
          setNotFound(true);
          return;
        }

        const [profileRes, accountRes, itemsRes, soldRes, addonsRes, reviewsRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url")
            .eq("id", artistUserId)
            .eq("role", "artist")
            .single(),
          supabase
            .from("artist_accounts")
            .select("slug, store_name, banner_image_url, is_shop_published, on_break, break_returns_at, break_message, shop_logo_url, store_sale_percent, store_sale_ends_at, store_sale_message, bogo_percent, bogo_ends_at, bogo_message")
            .eq("user_id", artistUserId)
            .maybeSingle(),
          supabase
            .from("items")
            .select("id, title, price, sale_price, image_url, category, quantity, status")
            .eq("artist_id", artistUserId)
            .eq("status", "active")
            .eq("is_addon", false)
            .order("created_at", { ascending: false }),
          supabase
            .from("items")
            .select("id, title, price, image_url, category, quantity, status")
            .eq("artist_id", artistUserId)
            .in("status", ["sold", "sold_out"])
            .eq("is_addon", false)
            .order("updated_at", { ascending: false }),
          supabase
            .from("items")
            .select("id, title, price, image_url, category, quantity, status")
            .eq("artist_id", artistUserId)
            .eq("status", "active")
            .eq("is_addon", true)
            .order("created_at", { ascending: false }),
          supabase
            .from("product_reviews")
            .select("rating")
            .eq("artist_id", artistUserId),
        ]);

        if (profileRes.error || !profileRes.data) {
          setNotFound(true);
          return;
        }

        const isOwner = user?.id === artistUserId;
        if (!accountRes.data?.is_shop_published && !isOwner) {
          // ArtistBioPage enforces the same is_shop_published gate, so redirecting
          // there would just hit its own "not found" — show it directly instead.
          setNotFound(true);
          return;
        }

        const canonicalHandle = accountRes.data?.slug ?? artistUserId;
        if (canonicalHandle !== id) {
          navigate(`/artists/${canonicalHandle}/shop`, { replace: true });
          return;
        }

        setResolvedId(artistUserId);
        setArtist({
          ...profileRes.data,
          artist_accounts: accountRes.data ?? null,
        });

        if (soldRes.error) throw soldRes.error;
        const items = itemsRes.data || [];
        setAllItems(items);
        setSoldItems(soldRes.data || []);
        setAddons(addonsRes.data || []);

        const ratings = reviewsRes.data || [];
        if (ratings.length > 0) {
          const avg = ratings.reduce((s: number, r: { rating: number }) => s + r.rating, 0) / ratings.length;
          setReviewStats({ avg, count: ratings.length });
        }

        const { data: featuredData } = await supabase
          .from("items")
          .select("id, featured_order")
          .eq("artist_id", artistUserId)
          .eq("status", "active")
          .eq("is_addon", false)
          .eq("is_featured", true);

        if (featuredData && featuredData.length > 0) {
          const orderMap = new Map(featuredData.map((i) => [i.id, i.featured_order ?? 9999]));
          const featured = items
            .filter((i) => orderMap.has(i.id))
            .sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
          setFeaturedItems(featured);
        }
      } catch (error) {
        console.error("Failed to load artist shop:", error);
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchShop();
  }, [id]);

  const handleAddToCart = (item: Item) => {
    promptAddToCart({ id: item.id, name: item.title, price: currentPrice(item), quantity: 1, image: item.image_url || "" });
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
  const isOwner = user?.id === resolvedId;
  const isShopPublished = artist.artist_accounts?.is_shop_published ?? false;
  const onBreak = artist.artist_accounts?.on_break ?? false;
  const account = artist.artist_accounts;
  const offers: { text: string; endsAt: string | null }[] = [];
  if (!onBreak && account) {
    if (isSaleActive(account.store_sale_percent, account.store_sale_ends_at)) {
      offers.push({
        text: account.store_sale_message || `${account.store_sale_percent}% off store-wide`,
        endsAt: account.store_sale_ends_at,
      });
    }
    if (isSaleActive(account.bogo_percent, account.bogo_ends_at)) {
      offers.push({
        text: account.bogo_message || (account.bogo_percent === 100
          ? "Buy one, get one free"
          : `Buy one, get one ${account.bogo_percent}% off`),
        endsAt: account.bogo_ends_at,
      });
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {/* Preview banner — shown to the artist when shop is unpublished */}
      {!isShopPublished && isOwner && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="text-amber-600 flex-shrink-0" />
            <p className="text-xs text-amber-800">
              Preview only — your shop is not yet visible to customers.
              Complete your setup to publish.
            </p>
          </div>
          <Button size="sm" variant="outline" asChild
            className="border-amber-400 text-amber-700 hover:bg-amber-100 flex-shrink-0 ml-4">
            <Link to="/artist/dashboard">Go to setup →</Link>
          </Button>
        </div>
      )}

      {/* Break notice — visible to everyone including the artist */}
      {onBreak && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-4">
          <div className="container-custom flex items-start gap-3">
            <Coffee size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-800">
                {storeName || artist.full_name} is currently on a break
              </p>
              {artist.artist_accounts?.break_message && (
                <p className="text-sm text-amber-700 mt-0.5">{artist.artist_accounts.break_message}</p>
              )}
              {artist.artist_accounts?.break_returns_at ? (
                <p className="text-xs text-amber-600 mt-1">
                  Expected return:{" "}
                  {new Date(artist.artist_accounts.break_returns_at).toLocaleDateString("en-US", {
                    weekday: "long", month: "long", day: "numeric", year: "numeric",
                  })}
                </p>
              ) : (
                <p className="text-xs text-amber-600 mt-1">
                  New orders are paused. Check back soon — their work will be available when they return.
                </p>
              )}
            </div>
            <Link
              to={`/artists/${id}`}
              className="text-xs text-amber-600 hover:text-amber-800 underline flex-shrink-0 mt-0.5"
            >
              View artist bio →
            </Link>
          </div>
        </div>
      )}

      <main className="flex-grow">

        {/* ── Compact hero ── */}
        <div className="relative w-full h-48 md:h-64 overflow-hidden bg-gray-200">
          {heroImage ? (
            <img src={heroImage} alt={storeName || artist.full_name || "Artist"} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full" style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 60%, #B8D4D0 100%)" }} />
          )}
          <div className="absolute inset-0 bg-black/40" />

          <div className="absolute bottom-0 left-0 right-0 px-6 md:px-12 py-6 bg-gradient-to-t from-black/70 via-black/30 to-transparent">
            <div className="max-w-6xl mx-auto flex items-end gap-4">
              {artist.artist_accounts?.shop_logo_url && (
                <div
                  className="w-14 h-14 rounded-xl flex-shrink-0 mb-1 shadow-md"
                  style={{ backgroundImage: `url(${artist.artist_accounts.shop_logo_url})`, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat" }}
                />
              )}
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-white font-fraunces leading-tight drop-shadow-md">
                  {storeName || artist.full_name || "Shop"}
                </h1>
                {storeName && artist.full_name && (
                  <Link
                    to={`/artists/${id}`}
                    className="text-white/70 text-sm mt-0.5 hover:text-white transition-colors inline-block"
                  >
                    {artist.full_name}
                  </Link>
                )}
                {offers.map((offer) => (
                  <p key={offer.text} className="mt-2 w-fit rounded-2xl bg-red-600 px-3 py-1 text-sm font-semibold text-white shadow-md break-words">
                    {offer.text}
                    {offer.endsAt &&
                      ` · ends ${new Date(offer.endsAt).toLocaleDateString("en-US", {
                        month: "long", day: "numeric", year: "numeric",
                      })}`}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── Review stats strip ── */}
        {reviewStats && reviewStats.count > 0 && (
          <div className="bg-neutral-200 px-6 md:px-12 pt-6">
            <div className="max-w-6xl mx-auto">
              <div className="flex items-center justify-between bg-white rounded-lg px-4 py-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${
                          i <= Math.round(reviewStats.avg)
                            ? "fill-yellow-400 text-yellow-400"
                            : "text-gray-200"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-semibold text-gray-800">
                    {reviewStats.avg.toFixed(1)}
                  </span>
                  <span className="text-sm text-gray-500">
                    {reviewStats.count} {reviewStats.count === 1 ? "review" : "reviews"}
                  </span>
                </div>
                <Link
                  to={`/artists/${id}/reviews`}
                  className="text-sm text-[#4A90A4] hover:text-[#1A4A5C] font-medium transition-colors"
                >
                  See all reviews →
                </Link>
              </div>
            </div>
          </div>
        )}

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
                  <ItemCard key={item.id} item={item} onAddToCart={handleAddToCart} onBreak={onBreak} />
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
                <span className="text-sm text-gray-600">{allItems.length} listing{allItems.length !== 1 ? "s" : ""}</span>
              </div>
            )}

            {allItems.length === 0 ? (
              <div className="text-center py-16 text-gray-700">
                <p className="text-lg">This artist has no items currently available.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {allItems.map((item) => (
                  <ItemCard key={item.id} item={item} onAddToCart={handleAddToCart} onBreak={onBreak} />
                ))}
              </div>
            )}
          </div>
        </section>

        {soldItems.length > 0 && (
          <section className="py-12 bg-neutral-200">
            <div className="container-custom">
              <h2 className="text-2xl font-bold font-fraunces text-[#5B8A88] mb-8">Sold Work</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {soldItems.map((item) => (
                  <ItemCard key={item.id} item={item} onAddToCart={handleAddToCart} onBreak={onBreak} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Add-ons ── */}
        {addons.length > 0 && (
          <section className={`py-12 ${allItems.length > 0 ? "bg-neutral-200" : "bg-white"}`}>
            <div className="container-custom">
              <div className="mb-6">
                <h2 className="text-xl font-bold font-fraunces text-[#5B8A88]">Add-ons</h2>
                <p className="text-sm text-gray-600 mt-1">
                  Small extras from {storeName || artist.full_name} — pair them with any of their listings.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {addons.map((addon) => (
                  <AddonCard key={addon.id} item={addon} onAddToCart={handleAddToCart} onBreak={onBreak} />
                ))}
              </div>
            </div>
          </section>
        )}

      </main>
      <Footer />
      <AddonPromptDialog />
    </div>
  );
};

export default ArtistShopPage;
