import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { MapPin, ShoppingCart, ArrowLeft, MessageCircle, Star, Loader2, Pencil } from "lucide-react";
import { FaInstagram, FaPinterest, FaFacebook, FaTiktok, FaYoutube } from "react-icons/fa";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabaseClient";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import ProductFeedback, { FeedbackItem } from "@/components/ProductFeedback";
import { FollowButton } from "@/components/FollowButton";
import { WishlistButton } from "@/components/WishlistButton";

type ArtistProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  accepts_custom_orders: boolean;
  artist_accounts: { store_name: string | null; banner_image_url: string | null; social_links: Record<string, string> | null } | null;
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


const ArtistShopPage = () => {
  const { id } = useParams<{ id: string }>();
  const { addItem } = useCartStore();
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const handleMessageArtist = () => {
    if (!user) {
      toast({ title: "Sign in to message artists", description: "Please log in to start a conversation." });
      navigate("/auth");
      return;
    }
    navigate(`/messages?to=${id}`);
  };

  const handleOpenInquiry = () => {
    if (!user) {
      toast({ title: "Sign in to send an inquiry", description: "Please log in to contact this artist." });
      navigate("/auth");
      return;
    }
    setInquiryOpen(true);
  };

  const handleInquirySubmit = async () => {
    if (!inquiryForm.description.trim() || !user || !id) return;
    setIsSubmittingInquiry(true);

    const lines = ["✏️ Custom Work Inquiry\n", `What I'm looking for:\n${inquiryForm.description.trim()}`];
    if (inquiryForm.dimensions.trim()) lines.push(`\nSize / dimensions: ${inquiryForm.dimensions.trim()}`);
    if (inquiryForm.timeline.trim()) lines.push(`Timeline: ${inquiryForm.timeline.trim()}`);
    if (inquiryForm.budget.trim()) lines.push(`Budget: ${inquiryForm.budget.trim()}`);
    const body = lines.join("\n");

    try {
      // Find or create a conversation between this customer and the artist
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .eq("artist_id", id)
        .eq("customer_id", user.id)
        .maybeSingle();

      let convId: string;
      if (existing?.id) {
        convId = existing.id;
        await supabase.from("conversations").update({ last_message: body, last_message_at: new Date().toISOString() }).eq("id", convId);
      } else {
        const { data: newConv, error: convErr } = await supabase
          .from("conversations")
          .insert({ artist_id: id, customer_id: user.id, last_message: body, last_message_at: new Date().toISOString() })
          .select("id")
          .single();
        if (convErr || !newConv) throw new Error("Could not start conversation");
        convId = newConv.id;
      }

      const { error: msgErr } = await supabase.from("messages").insert({ conversation_id: convId, sender_id: user.id, body });
      if (msgErr) throw new Error("Could not send message");

      toast({ title: "Inquiry sent!", description: "The artist will be in touch via messages." });
      setInquiryOpen(false);
      setInquiryForm({ description: "", dimensions: "", timeline: "", budget: "" });
    } catch (err: any) {
      toast({ title: "Failed to send inquiry", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmittingInquiry(false);
    }
  };

  const [artist, setArtist] = useState<ArtistProfile | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [reviews, setReviews] = useState<FeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({ description: "", dimensions: "", timeline: "", budget: "" });
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false);

  useEffect(() => {
    if (!id) return;

    const fetchShop = async () => {
      setIsLoading(true);
      try {
        const [profileRes, itemsRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url, bio, location, accepts_custom_orders, artist_accounts(store_name, banner_image_url, social_links)")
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
        setArtist({
          ...raw,
          artist_accounts: raw.artist_accounts?.[0] ?? null,
        });

        const allItems = itemsRes.data || [];

        // Try to load featured items with order — gracefully falls back if columns don't exist yet
        const { data: featuredData } = await supabase
          .from("items")
          .select("id, featured_order")
          .eq("artist_id", id)
          .eq("status", "active")
          .eq("is_featured", true);

        if (featuredData && featuredData.length > 0) {
          const orderMap = new Map(featuredData.map((i: any) => [i.id, i.featured_order ?? 9999]));
          const featured = allItems
            .filter((i) => orderMap.has(i.id))
            .sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
          setItems(featured);
        } else {
          setItems(allItems);
        }

        // Fetch all reviews across this artist's items
        if (allItems.length > 0) {
          const itemIds = allItems.map((i) => i.id);
          const { data: reviewData } = await supabase
            .from("product_reviews")
            .select("id, item_id, user_id, reviewer_name, rating, comment, created_at")
            .in("item_id", itemIds)
            .order("created_at", { ascending: false });
          setReviews((reviewData as FeedbackItem[]) || []);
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
    addItem({
      id: item.id,
      name: item.title,
      price: item.price,
      quantity: 1,
      image: item.image_url || "",
    });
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
        <div className="flex-grow flex items-center justify-center">
          <LoadingSpinner />
        </div>
        <Footer />
      </div>
    );
  }

  if (notFound || !artist) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex flex-col items-center justify-center gap-4 text-center px-4">
          <p className="text-2xl font-semibold text-gray-700">Artist not found</p>
          <p className="text-gray-500">This shop may have moved or doesn't exist.</p>
          <Button asChild className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
            <Link to="/artists">Browse All Artists</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const storeName = artist.artist_accounts?.store_name;
  const heroImage = artist.artist_accounts?.banner_image_url || items.find((i) => i.image_url)?.image_url;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow">

        {/* ── Hero ── */}
        <div className="relative w-full h-80 md:h-[26rem] overflow-hidden bg-gray-200">
          {heroImage ? (
            <img
              src={heroImage}
              alt={storeName || artist.full_name || "Artist"}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 60%, #B8D4D0 100%)" }}
            />
          )}
          <div className="absolute inset-0 bg-black/40" />

          {/* Back button */}
          <Link
            to="/artists"
            className="absolute top-5 left-5 md:top-7 md:left-8 flex items-center gap-2 text-white text-sm bg-black/30 hover:bg-black/50 px-3 py-2 rounded-lg transition-colors backdrop-blur-sm"
          >
            <ArrowLeft size={15} /> All Artists
          </Link>

          {/* Artist identity overlay */}
          <div className="absolute bottom-0 left-0 right-0 px-6 md:px-12 py-8 bg-gradient-to-t from-black/70 via-black/30 to-transparent">
            <div className="max-w-6xl mx-auto flex items-end gap-5">
              {/* Avatar */}
              <div className="flex-shrink-0 mb-1">
                {artist.avatar_url ? (
                  <img
                    src={artist.avatar_url}
                    alt={artist.full_name || "Artist"}
                    className="w-20 h-20 md:w-24 md:h-24 rounded-full object-cover ring-4 ring-white/60 shadow-lg"
                  />
                ) : (
                  <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-[#2E7D7A] flex items-center justify-center ring-4 ring-white/60 shadow-lg">
                    <span className="text-white text-2xl md:text-3xl font-bold">{getInitials(artist.full_name)}</span>
                  </div>
                )}
              </div>

              {/* Name block */}
              <div className="pb-1">
                <h1 className="text-3xl md:text-4xl font-bold text-white font-fraunces leading-tight drop-shadow-md">
                  {artist.full_name || "Artyssn Artist"}
                </h1>
                {storeName && (
                  <p className="text-white/80 font-medium mt-0.5">{storeName}</p>
                )}
                {artist.location && (
                  <p className="flex items-center gap-1 text-white/70 text-sm mt-1">
                    <MapPin size={13} /> {artist.location}
                  </p>
                )}
                {(() => {
                  const sl = artist.artist_accounts?.social_links || {};
                  const links = [
                    { key: "instagram", icon: FaInstagram, label: "Instagram" },
                    { key: "pinterest", icon: FaPinterest, label: "Pinterest" },
                    { key: "facebook",  icon: FaFacebook,  label: "Facebook"  },
                    { key: "tiktok",    icon: FaTiktok,    label: "TikTok"    },
                    { key: "youtube",   icon: FaYoutube,   label: "YouTube"   },
                  ].filter(({ key }) => sl[key]);
                  if (!links.length) return null;
                  return (
                    <div className="flex items-center gap-3 mt-2">
                      {links.map(({ key, icon: Icon, label }) => (
                        <a
                          key={key}
                          href={sl[key]}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={label}
                          className="text-white/60 hover:text-white transition-colors"
                        >
                          <Icon size={18} />
                        </a>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* ── Profile section ── */}
        <section className="bg-white py-12">
          <div className="max-w-6xl mx-auto px-4 md:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">

              {/* Left — bio + stories */}
              <div className="lg:col-span-2">
                {artist.bio ? (
                  <>
                    <blockquote
                      className="border-l-4 pl-5 italic text-lg text-gray-600 leading-relaxed mb-6"
                      style={{ borderColor: "#2E7D7A" }}
                    >
                      {artist.bio.split("\n")[0]}
                    </blockquote>
                    {artist.bio.split("\n").slice(1).filter(Boolean).map((para, i) => (
                      <p key={i} className="text-gray-700 leading-relaxed mb-4">
                        {para}
                      </p>
                    ))}
                  </>
                ) : (
                  <p className="text-gray-400 italic">
                    This artist hasn't added a bio yet.
                  </p>
                )}

              </div>

              {/* Right — stats sidebar */}
              <div className="space-y-6">
                {/* Quick stats */}
                <div className="bg-[#F8FAFA] rounded-xl p-5 border border-gray-100">
                  <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-4">
                    At a glance
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white rounded-lg p-3 text-center border border-gray-100">
                      <p className="text-2xl font-bold text-[#4A90A4]">{items.length}</p>
                      <p className="text-xs text-gray-500 mt-0.5">Item{items.length !== 1 ? "s" : ""}</p>
                    </div>
                    <div className="bg-white rounded-lg p-3 text-center border border-gray-100">
                      <p className="text-2xl font-bold text-[#4A90A4]">
                        {new Set(items.map((i) => i.category).filter(Boolean)).size}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {new Set(items.map((i) => i.category).filter(Boolean)).size === 1 ? "Category" : "Categories"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Shop CTA */}
                <a href="#shop">
                  <Button className="w-full bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
                    Browse the full shop
                  </Button>
                </a>

                {/* Message artist */}
                <Button
                  variant="outline"
                  className="w-full border-[#4A90A4] text-[#4A90A4] hover:bg-[#EEF5F8]"
                  onClick={handleMessageArtist}
                >
                  <MessageCircle size={16} className="mr-2" />
                  Message {artist.artist_accounts?.store_name || artist.full_name || "Artist"}
                </Button>

                {/* Follow artist */}
                <FollowButton
                  artistId={id!}
                  artistName={artist.artist_accounts?.store_name || artist.full_name || undefined}
                />

                {/* Custom orders */}
                {artist.accepts_custom_orders && (
                  <Button
                    className="w-full bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white"
                    onClick={handleOpenInquiry}
                  >
                    <Pencil size={16} className="mr-2" />
                    Commission Custom Work
                  </Button>
                )}

                {/* Reviews link */}
                {reviews.length > 0 && (
                  <a
                    href="#reviews"
                    className="flex items-center justify-between w-full bg-[#F8FAFA] rounded-xl px-4 py-3 border border-gray-100 hover:border-[#2E7D7A]/40 transition-colors group"
                  >
                    <div className="flex items-center gap-2">
                      <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
                      <span className="text-sm font-medium text-gray-700">
                        {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)} avg rating
                      </span>
                    </div>
                    <span className="text-xs text-[#4A90A4] group-hover:underline">
                      {reviews.length} {reviews.length === 1 ? "review" : "reviews"} &rarr;
                    </span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ── Shop section ── */}
        <section id="shop" className="py-12 bg-neutral-200">
          <div className="container-custom">
            <div className="mb-8">
              <h2 className="text-2xl font-bold font-fraunces text-[#5B8A88] [filter:drop-shadow(0px_2px_6px_rgba(91,138,136,0.4))]">
                Featured items
              </h2>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-16 text-gray-500">
                <p className="text-lg">This artist hasn't listed any items yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {items.map((item) => (
                  <div key={item.id} className="bg-white rounded-lg overflow-hidden shadow-md card-hover">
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
                        <div className="w-full h-full flex items-center justify-center text-gray-300 text-sm">
                          No image
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                        <div className="pointer-events-auto flex gap-2">
                          <Button
                            size="icon"
                            variant="secondary"
                            className="rounded-full bg-craft-slateblue text-white hover:bg-craft-slateblue/90"
                            onClick={() => handleAddToCart(item)}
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
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── Reviews section ── */}
        {reviews.length > 0 && (
          <section id="reviews" className="py-12 bg-white">
            <div className="max-w-6xl mx-auto px-4 md:px-8">
              <h2 className="text-2xl font-bold font-fraunces text-[#5B8A88] mb-8">
                Customer Reviews
              </h2>
              <div className="max-w-2xl">
                <ProductFeedback feedback={reviews} showTitle={true} />
              </div>
            </div>
          </section>
        )}

      </main>
      <Footer />

      {/* Custom Order Inquiry Modal */}
      <Dialog open={inquiryOpen} onOpenChange={setInquiryOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Commission Custom Work</DialogTitle>
            <DialogDescription>
              Tell {artist?.artist_accounts?.store_name || artist?.full_name || "the artist"} what you have in mind. They'll follow up via messages.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>What are you looking for? <span className="text-red-500">*</span></Label>
              <Textarea
                value={inquiryForm.description}
                onChange={(e) => setInquiryForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe the piece you have in mind — style, materials, intended use, any reference images you can describe..."
                className="min-h-[6rem]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Size / dimensions <span className="text-gray-400 font-normal">(optional)</span></Label>
                <Input
                  value={inquiryForm.dimensions}
                  onChange={(e) => setInquiryForm((p) => ({ ...p, dimensions: e.target.value }))}
                  placeholder="e.g. 12 × 8 inches"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Timeline <span className="text-gray-400 font-normal">(optional)</span></Label>
                <Input
                  value={inquiryForm.timeline}
                  onChange={(e) => setInquiryForm((p) => ({ ...p, timeline: e.target.value }))}
                  placeholder="e.g. by end of June"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Budget <span className="text-gray-400 font-normal">(optional)</span></Label>
              <Input
                value={inquiryForm.budget}
                onChange={(e) => setInquiryForm((p) => ({ ...p, budget: e.target.value }))}
                placeholder="e.g. $150–$200"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setInquiryOpen(false)} disabled={isSubmittingInquiry}>
                Cancel
              </Button>
              <Button
                onClick={handleInquirySubmit}
                disabled={!inquiryForm.description.trim() || isSubmittingInquiry}
                className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white"
              >
                {isSubmittingInquiry ? (
                  <><Loader2 size={14} className="mr-2 animate-spin" /> Sending...</>
                ) : (
                  "Send Inquiry"
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ArtistShopPage;
