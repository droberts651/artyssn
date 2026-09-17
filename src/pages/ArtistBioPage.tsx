import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { MapPin, MessageCircle, Star, Loader2, Pencil, AlertCircle } from "lucide-react";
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
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { safeExternalUrl } from "@/lib/safeUrl";
import { resolveArtistUserId } from "@/lib/artistIdentity";
import ProductFeedback, { FeedbackItem } from "@/components/ProductFeedback";
import { FollowButton } from "@/components/FollowButton";
import { ArrowLeft } from "lucide-react";
import { StoryBlock } from "@/components/StoryBlockEditor";
import BioContent from "@/components/BioContent";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

type ArtistProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  bio_blocks: StoryBlock[] | null;
  is_bio_published: boolean;
  location: string | null;
  accepts_custom_orders: boolean;
  artist_accounts: { store_name: string | null; banner_image_url: string | null; bio_banner_image_url: string | null; social_links: Record<string, string> | null } | null;
};

const ArtistBioPage = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [artist, setArtist] = useState<ArtistProfile | null>(null);
  const [bioBlocks, setBioBlocks] = useState<StoryBlock[] | null>(null);
  const [isBioPublished, setIsBioPublished] = useState(false);
  const [allItems, setAllItems] = useState<{ id: string; category: string | null }[]>([]);
  const [reviews, setReviews] = useState<FeedbackItem[]>([]);
  const [publishedStoryCount, setPublishedStoryCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({ description: "", dimensions: "", timeline: "", budget: "" });
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false);
  const [resolvedId, setResolvedId] = useState<string | null>(null);

  const artistDisplayName = artist?.artist_accounts?.store_name || artist?.full_name;
  useDocumentMeta({
    title: artistDisplayName ? `${artistDisplayName} | Artyssn` : undefined,
    description: artist?.bio?.slice(0, 160),
    canonical: id ? `https://artyssn.com/artists/${id}` : undefined,
  });

  const handleMessageArtist = () => {
    if (!user) {
      toast({ title: "Sign in to message artists", description: "Please log in to start a conversation." });
      navigate("/auth");
      return;
    }
    navigate(`/messages?to=${resolvedId}`);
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
    if (!inquiryForm.description.trim() || !user || !resolvedId) return;
    setIsSubmittingInquiry(true);

    const lines = ["✏️ Custom Work Inquiry\n", `What I'm looking for:\n${inquiryForm.description.trim()}`];
    if (inquiryForm.dimensions.trim()) lines.push(`\nSize / dimensions: ${inquiryForm.dimensions.trim()}`);
    if (inquiryForm.timeline.trim()) lines.push(`Timeline: ${inquiryForm.timeline.trim()}`);
    if (inquiryForm.budget.trim()) lines.push(`Budget: ${inquiryForm.budget.trim()}`);
    const body = lines.join("\n");

    try {
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .eq("artist_id", resolvedId)
        .eq("customer_id", user.id)
        .maybeSingle();

      let convId: string;
      if (existing?.id) {
        convId = existing.id;
        await supabase.from("conversations").update({ last_message: body, last_message_at: new Date().toISOString() }).eq("id", convId);
      } else {
        const { data: newConv, error: convErr } = await supabase
          .from("conversations")
          .insert({ artist_id: resolvedId, customer_id: user.id, last_message: body, last_message_at: new Date().toISOString() })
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
    } catch (err) {
      toast({ title: "Failed to send inquiry", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmittingInquiry(false);
    }
  };

  useEffect(() => {
    if (!id) return;

    const fetchBio = async () => {
      setIsLoading(true);
      try {
        const artistUserId = await resolveArtistUserId(id);
        if (!artistUserId) {
          setNotFound(true);
          return;
        }

        const [profileRes, accountRes, itemsRes, storyRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url, bio, bio_blocks, is_bio_published, location, accepts_custom_orders")
            .eq("id", artistUserId)
            .eq("role", "artist")
            .single(),
          supabase
            .from("artist_accounts")
            .select("slug, store_name, banner_image_url, bio_banner_image_url, social_links, is_shop_published")
            .eq("user_id", artistUserId)
            .maybeSingle(),
          supabase
            .from("items")
            .select("id, category")
            .eq("artist_id", artistUserId)
            .eq("status", "active")
            .eq("is_addon", false),
          supabase
            .from("artist_stories")
            .select("id", { count: "exact", head: true })
            .eq("artist_id", artistUserId)
            .eq("is_published", true),
        ]);

        if (profileRes.error || !profileRes.data) {
          setNotFound(true);
          return;
        }

        const raw = profileRes.data as ArtistProfile;

        const isOwner = user?.id === artistUserId;

        // The artist isn't discoverable at all — bio or shop — until they publish
        // their shop. This is the master gate; is_bio_published only matters once
        // the shop itself is live.
        if (!accountRes.data?.is_shop_published && !isOwner) {
          setNotFound(true);
          return;
        }

        // Canonicalize: once a shop has a slug, every /artists/... URL for it
        // should read as the slug, not the raw id (legacy bookmarks/links,
        // or an artist with no shop set up yet still resolve fine as-is).
        const canonicalHandle = accountRes.data?.slug ?? artistUserId;
        if (!raw.is_bio_published && !isOwner) {
          navigate(`/artists/${canonicalHandle}/shop`, { replace: true });
          return;
        }
        if (canonicalHandle !== id) {
          navigate(`/artists/${canonicalHandle}`, { replace: true });
          return;
        }

        setResolvedId(artistUserId);
        setArtist({
          ...raw,
          artist_accounts: accountRes.data
            ? { ...accountRes.data, social_links: (accountRes.data.social_links as Record<string, string> | null) ?? null }
            : null,
        });
        setBioBlocks((raw.bio_blocks as StoryBlock[]) || null);
        setIsBioPublished(raw.is_bio_published);

        const items = itemsRes.data || [];
        setAllItems(items);
        setPublishedStoryCount(storyRes.count ?? 0);

        const { data: reviewData } = await supabase
          .from("product_reviews")
          .select("id, artist_id, user_id, reviewer_name, rating, comment, created_at, item_name")
          .eq("artist_id", artistUserId)
          .order("created_at", { ascending: false })
          .limit(5);
        setReviews((reviewData as FeedbackItem[]) || []);
      } catch {
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchBio();
  }, [id]);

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
          <p className="text-2xl font-semibold text-gray-700">Artist not found</p>
          <p className="text-gray-500">This profile may have moved or doesn't exist.</p>
          <Button asChild className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white">
            <Link to="/artists">Browse All Artists</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const storeName = artist.artist_accounts?.store_name;
  const heroImage = artist.artist_accounts?.bio_banner_image_url || artist.artist_accounts?.banner_image_url;
  const categoryCount = new Set(allItems.map((i) => i.category).filter(Boolean)).size;

  const isOwner = user?.id === resolvedId;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {/* Preview banner — shown to the artist when bio is unpublished */}
      {!isBioPublished && isOwner && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="text-amber-600 flex-shrink-0" />
            <p className="text-xs text-amber-800">
              This is a preview — your bio page is not yet visible to customers. They are sent to your shop instead.
            </p>
          </div>
          <Button size="sm" variant="outline" asChild
            className="border-amber-400 text-amber-700 hover:bg-amber-100 flex-shrink-0 ml-4">
            <Link to="/artist/profile">Publish Bio</Link>
          </Button>
        </div>
      )}

      <main className="flex-grow">

        {/* ── Hero ── */}
        <div className="relative w-full h-80 md:h-[26rem] overflow-hidden bg-gray-200">
          {heroImage ? (
            <img src={heroImage} alt={storeName || artist.full_name || "Artist"} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full" style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 60%, #B8D4D0 100%)" }} />
          )}
          <div className="absolute inset-0 bg-black/40" />

          <Link
            to="/artists"
            className="absolute top-5 left-5 md:top-7 md:left-8 flex items-center gap-2 text-white text-sm bg-black/30 hover:bg-black/50 px-3 py-2 rounded-lg transition-colors backdrop-blur-sm"
          >
            <ArrowLeft size={15} /> All Artists
          </Link>

          <div className="absolute bottom-0 left-0 right-0 px-6 md:px-12 py-8 bg-gradient-to-t from-black/70 via-black/30 to-transparent">
            <div className="max-w-6xl mx-auto flex items-end justify-between gap-5">

              {/* Left — avatar + name */}
              <div className="flex items-end gap-5">
                <div className="flex-shrink-0 mb-1">
                  {artist.avatar_url ? (
                    <img src={artist.avatar_url} alt={artist.full_name || "Artist"} className="w-20 h-20 md:w-24 md:h-24 rounded-full object-cover ring-4 ring-white/60 shadow-lg" />
                  ) : (
                    <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-[#2E7D7A] flex items-center justify-center ring-4 ring-white/60 shadow-lg">
                      <span className="text-white text-2xl md:text-3xl font-bold">{getInitials(artist.full_name)}</span>
                    </div>
                  )}
                </div>
                <div className="pb-1">
                  <h1 className="text-3xl md:text-4xl font-bold text-white font-fraunces leading-tight drop-shadow-md">
                    {artist.full_name || "Artyssn Artist"}
                  </h1>
                  {storeName && (
                    <Link to={`/artists/${id}/shop`} className="text-white/90 font-medium mt-0.5 hover:text-white hover:underline inline-block">
                      {storeName}
                    </Link>
                  )}
                  {artist.location && (
                    <p className="flex items-center gap-1 text-white text-sm mt-1">
                      <MapPin size={13} /> {artist.location}
                    </p>
                  )}
                  {(() => {
                    const sl = artist.artist_accounts?.social_links || {};
                    // safeExternalUrl blocks javascript:/data:/etc — social_links is
                    // free text the artist enters in their dashboard settings, and
                    // this page renders it to every visitor, not just admins.
                    const links = [
                      { key: "instagram", icon: FaInstagram, label: "Instagram" },
                      { key: "pinterest", icon: FaPinterest, label: "Pinterest" },
                      { key: "facebook",  icon: FaFacebook,  label: "Facebook"  },
                      { key: "tiktok",    icon: FaTiktok,    label: "TikTok"    },
                      { key: "youtube",   icon: FaYoutube,   label: "YouTube"   },
                    ]
                      .map(({ key, icon, label }) => ({ key, icon, label, href: safeExternalUrl(sl[key]) }))
                      .filter((link): link is typeof link & { href: string } => !!link.href);
                    if (!links.length) return null;
                    return (
                      <div className="flex items-center gap-3 mt-2">
                        {links.map(({ key, icon: Icon, label, href }) => (
                          <a key={key} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="text-white/80 hover:text-white transition-colors">
                            <Icon size={18} />
                          </a>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Right — At a glance stats */}
              <div className="hidden md:flex flex-col items-end gap-2 pb-1 flex-shrink-0">
                <Link
                  to={`/artists/${id}/shop`}
                  className="text-white/50 text-[10px] uppercase tracking-wider font-medium hover:text-white/80 transition-colors"
                >
                  Shop at a glance
                </Link>
                <div className="flex items-center gap-3">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-white leading-none">{allItems.length}</p>
                    <p className="text-white/60 text-[10px] mt-0.5">{allItems.length !== 1 ? "Items" : "Item"}</p>
                  </div>
                  <div className="w-px h-8 bg-white/20" />
                  <div className="text-center">
                    <p className="text-2xl font-bold text-white leading-none">{categoryCount}</p>
                    <p className="text-white/60 text-[10px] mt-0.5">{categoryCount === 1 ? "Category" : "Categories"}</p>
                  </div>
                  {reviews.length > 0 && (
                    <>
                      <div className="w-px h-8 bg-white/20" />
                      <div className="text-center">
                        <p className="text-2xl font-bold text-white leading-none">
                          {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)}
                        </p>
                        <p className="text-white/60 text-[10px] mt-0.5">Rating</p>
                      </div>
                    </>
                  )}
                  {publishedStoryCount > 0 && (
                    <>
                      <div className="w-px h-8 bg-white/20" />
                      <div className="text-center">
                        <p className="text-2xl font-bold text-white leading-none">{publishedStoryCount}</p>
                        <p className="text-white/60 text-[10px] mt-0.5">{publishedStoryCount === 1 ? "Story" : "Stories"}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* ── Action bar ── */}
        <section className="bg-white border-b border-gray-100 py-4 sticky top-0 z-10">
          <div className="max-w-6xl mx-auto px-4 md:px-8">
            <div className="flex items-center gap-3 flex-wrap">

              {/* Shop button */}
              <Button type="button" size="sm" className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white" asChild>
                <Link to={`/artists/${id}/shop`}>
                  Shop {storeName || artist.full_name || "this artist"} →
                </Link>
              </Button>

              {/* Message button */}
              <Button type="button" size="sm" variant="outline"
                className="border-[#4A90A4] text-[#4A90A4] hover:bg-[#EEF5F8]"
                onClick={handleMessageArtist}>
                <MessageCircle size={14} className="mr-1.5" />
                Message
              </Button>

              {/* Follow */}
              <FollowButton
                artistId={resolvedId!}
                artistName={storeName || artist.full_name || undefined}
                size="sm"
              />

              {/* Custom orders */}
              {artist.accepts_custom_orders && (
                <Button type="button" size="sm"
                  className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white"
                  onClick={handleOpenInquiry}>
                  <Pencil size={14} className="mr-1.5" />
                  Commission Custom Work
                </Button>
              )}

              {/* Reviews link */}
              {reviews.length > 0 && (
                <Link to={`/artists/${id}/reviews`}
                  className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-[#4A90A4] transition-colors ml-auto">
                  <Star className="h-3.5 w-3.5 text-yellow-400 fill-yellow-400" />
                  {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)}
                  <span className="text-gray-400">({reviews.length})</span>
                </Link>
              )}

              {/* Mobile at-a-glance stats */}
              <div className="flex items-center gap-3 md:hidden ml-auto text-sm text-gray-500">
                <span>{allItems.length} items</span>
                {reviews.length > 0 && (
                  <span className="flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-yellow-400 fill-yellow-400" />
                    {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)}
                  </span>
                )}
              </div>

            </div>
          </div>
        </section>

        {/* ── Bio content — full width ── */}
        <section className="bg-white py-12">
          <div className="max-w-6xl mx-auto px-4 md:px-8">
            <BioContent bioBlocks={bioBlocks} legacyBio={artist.bio} />
          </div>
        </section>

        {/* ── Reviews ── */}
        {reviews.length > 0 && (
          <section id="reviews" className="py-12 bg-white border-t border-gray-100">
            <div className="max-w-6xl mx-auto px-4 md:px-8">
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold font-fraunces text-[#5B8A88]">Customer Reviews</h2>
                <Link
                  to={`/artists/${id}/reviews`}
                  className="text-sm text-[#4A90A4] hover:text-[#1A4A5C] font-medium transition-colors"
                >
                  See all reviews →
                </Link>
              </div>
              <div className="max-w-2xl">
                <ProductFeedback feedback={reviews} showTitle={false} />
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
              Tell {storeName || artist?.full_name || "the artist"} what you have in mind. They'll follow up via messages.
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
                <Label>Size / dimensions <span className="text-gray-600 font-normal">(optional)</span></Label>
                <Input value={inquiryForm.dimensions} onChange={(e) => setInquiryForm((p) => ({ ...p, dimensions: e.target.value }))} placeholder="e.g. 12 × 8 inches" />
              </div>
              <div className="space-y-1.5">
                <Label>Timeline <span className="text-gray-600 font-normal">(optional)</span></Label>
                <Input value={inquiryForm.timeline} onChange={(e) => setInquiryForm((p) => ({ ...p, timeline: e.target.value }))} placeholder="e.g. by end of June" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Budget <span className="text-gray-600 font-normal">(optional)</span></Label>
              <Input value={inquiryForm.budget} onChange={(e) => setInquiryForm((p) => ({ ...p, budget: e.target.value }))} placeholder="e.g. $150–$200" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setInquiryOpen(false)} disabled={isSubmittingInquiry}>Cancel</Button>
              <Button
                type="button"
                onClick={handleInquirySubmit}
                disabled={!inquiryForm.description.trim() || isSubmittingInquiry}
                className="bg-[#2E7D7A] hover:bg-[#2E7D7A]/90 text-white"
              >
                {isSubmittingInquiry ? <><Loader2 size={14} className="mr-2 animate-spin" /> Sending...</> : "Send Inquiry"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ArtistBioPage;
