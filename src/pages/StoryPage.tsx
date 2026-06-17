import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { useCartStore } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";

type StoryBlock = {
  id: string;
  type: "text" | "image" | "video" | "step" | "quote" | "divider";
  content?: string;
  url?: string;
  caption?: string;
  title?: string;
  description?: string;
};

type Story = {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  blocks: StoryBlock[] | null;
  story_type: string;
  cover_image_url: string | null;
  artist_id: string;
  profiles: {
    full_name: string | null;
    avatar_url: string | null;
    artist_accounts: {
      store_name: string | null;
    } | null;
  } | null;
};

type RelatedItem = {
  id: string;
  title: string;
  price: number;
  image_url: string;
  category: string;
};

const STORY_TYPE_COLORS: Record<string, { badge: string; accent: string }> = {
  source:     { badge: "bg-teal-50 text-teal-800",     accent: "#4A90A4" },
  material:   { badge: "bg-amber-50 text-amber-800",   accent: "#854F0B" },
  care:       { badge: "bg-blue-50 text-blue-800",     accent: "#185FA5" },
  display:    { badge: "bg-green-50 text-green-800",   accent: "#3B6D11" },
  process:    { badge: "bg-purple-50 text-purple-800", accent: "#3C3489" },
  collection: { badge: "bg-pink-50 text-pink-800",     accent: "#993556" },
  other:      { badge: "bg-gray-50 text-gray-700",     accent: "#5F5E5A" },
};

const STORY_TYPE_LABELS: Record<string, string> = {
  source:     "Source story",
  material:   "Material source",
  care:       "Care instructions",
  display:    "Display suggestions",
  process:    "⚙️ Process notes",
  collection: "Collection notes",
  other:      "Other",
};

// Renders a single block in the main narrative column
const NarrativeBlock = ({
  block,
  accentColor,
}: {
  block: StoryBlock;
  accentColor: string;
}) => {
  if (block.type === "text") {
    return (
      <p className="text-gray-700 leading-relaxed text-base whitespace-pre-wrap mb-5">
        {block.content}
      </p>
    );
  }
  if (block.type === "image" && block.url) {
    return (
      <figure className="my-6">
        <img
          src={block.url}
          alt={block.caption || ""}
          className="w-full rounded-lg object-cover"
        />
        {block.caption && (
          <figcaption className="text-sm text-gray-400 text-center mt-2 italic">
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }
  if (block.type === "video" && block.url) {
    return (
      <figure className="my-6">
        <video src={block.url} controls className="w-full rounded-lg" />
        {block.caption && (
          <figcaption className="text-sm text-gray-400 text-center mt-2 italic">
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }
  if (block.type === "quote") {
    return (
      <blockquote
        className="border-l-4 pl-4 italic text-lg text-gray-600 leading-relaxed my-6"
        style={{ borderColor: accentColor, borderRadius: 0 }}
      >
        {block.content}
      </blockquote>
    );
  }
  if (block.type === "divider") {
    return (
      <div className="flex items-center gap-4 my-8">
        <div className="flex-1 h-px bg-gray-200" />
        <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />
        <div className="flex-1 h-px bg-gray-200" />
      </div>
    );
  }
  return null;
};

// Sidebar step card
const StepCard = ({
  block,
  number,
}: {
  block: StoryBlock;
  number: number;
}) => (
  <div className="bg-white rounded-lg p-4 border border-gray-100 flex gap-3 items-start">
    <div
      className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
      style={{ background: "#4A90A4" }}
    >
      <span className="text-white text-xs font-medium">{number}</span>
    </div>
    <div>
      <p className="text-sm font-medium text-gray-800 mb-1">{block.title}</p>
      <p className="text-xs text-gray-500 leading-relaxed">{block.description}</p>
    </div>
  </div>
);

const StoryPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [story, setStory] = useState<Story | null>(null);
  const [relatedItems, setRelatedItems] = useState<RelatedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const { addItem } = useCartStore();

  useEffect(() => {
    const fetchStory = async () => {
      if (!slug) return;
      setIsLoading(true);
      try {
        const { data, error } = await supabase
          .from("artist_stories")
          .select(`
            id,
            title,
            summary,
            content,
            blocks,
            story_type,
            cover_image_url,
            artist_id,
            profiles:artist_id (
              full_name,
              avatar_url,
              artist_accounts (
                store_name
              )
            )
          `)
          .eq("slug", slug)
          .eq("is_published", true)
          .single();

        if (error || !data) {
          setNotFound(true);
          return;
        }

        const rawProfile = (data.profiles as { full_name: string | null; avatar_url: string | null; artist_accounts: { store_name: string | null }[] | null }[] | null)?.[0];
        setStory({
          ...data,
          profiles: rawProfile ? {
            full_name: rawProfile.full_name,
            avatar_url: rawProfile.avatar_url,
            artist_accounts: rawProfile.artist_accounts?.[0] ?? null,
          } : null,
        });

        // Fetch related items attached to this story
        const { data: itemStories } = await supabase
          .from("item_stories")
          .select("item_id")
          .eq("story_id", data.id);

        if (itemStories && itemStories.length > 0) {
          const itemIds = itemStories.map((is) => is.item_id);
          const { data: items } = await supabase
            .from("items")
            .select("id, title, price, image_url, category")
            .in("id", itemIds)
            .eq("status", "active")
            .limit(6);
          setRelatedItems(items || []);
        } else {
          const { data: items } = await supabase
            .from("items")
            .select("id, title, price, image_url, category")
            .eq("artist_id", data.artist_id)
            .eq("status", "active")
            .limit(6);
          setRelatedItems(items || []);
        }
      } catch (err) {
        console.error("Failed to load story:", err instanceof Error ? err.message : err);
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStory();
  }, [slug]);

  const handleAddToCart = (item: RelatedItem) => {
    addItem({
      id: item.id,
      name: item.title,
      price: item.price,
      quantity: 1,
      image: item.image_url,
    });
    toast({
      title: "Added to cart",
      description: `${item.title} added to your cart`,
    });
  };

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  if (isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center">
          <LoadingSpinner />
        </div>
        <Footer />
      </>
    );
  }

  if (notFound || !story) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex flex-col items-center justify-center text-center px-4">
          <h1 className="text-3xl font-bold text-[#4A90A4] mb-4">Story not found</h1>
          <p className="text-gray-500 mb-8">
            This story may have been unpublished or the link may be incorrect.
          </p>
          <Button asChild className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
            <Link to="/">Back to home</Link>
          </Button>
        </div>
        <Footer />
      </>
    );
  }

  const colors = STORY_TYPE_COLORS[story.story_type] || STORY_TYPE_COLORS.other;
  const typeLabel = STORY_TYPE_LABELS[story.story_type] || "Story";
  const artistName = story.profiles?.full_name || "Artyssn Artist";
  const storeName = story.profiles?.artist_accounts?.store_name;
  const blocks = story.blocks || [];

  // Adaptive layout logic
  const stepBlocks = blocks.filter((b) => b.type === "step");
  const narrativeBlocks = blocks.filter((b) => b.type !== "step");
  const hasSidebar = stepBlocks.length > 0 || relatedItems.length > 0;

  // Shared header elements
  const Header = (
    <>
      {/* Hero */}
      <div className="relative w-full h-72 md:h-96 bg-gray-100 overflow-hidden">
        {story.cover_image_url ? (
          <img
            src={story.cover_image_url}
            alt={story.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{ background: "linear-gradient(135deg, #D1E8E2 0%, #A9D6E5 100%)" }}
          >
            <span className="text-6xl opacity-30">{typeLabel.split(" ")[0]}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/30" />
        <button
          onClick={() => window.history.back()}
          className="absolute top-4 left-4 md:top-6 md:left-8 flex items-center gap-2 text-white text-sm bg-black/30 hover:bg-black/50 px-3 py-2 rounded-lg transition-colors backdrop-blur-sm"
        >
          <ArrowLeft size={16} /> Back
        </button>
        {/* Title overlay for two-column layout */}
        {hasSidebar && (
          <div className="absolute bottom-0 left-0 right-0 px-8 py-6 bg-gradient-to-t from-black/60 to-transparent">
            <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full mb-3 ${colors.badge}`}>
              {typeLabel}
            </span>
            <h1 className="text-3xl md:text-4xl font-bold text-white leading-tight">
              {story.title}
            </h1>
          </div>
        )}
      </div>
    </>
  );

  // ── TWO-COLUMN LAYOUT (has steps) ──
  if (hasSidebar) {
    return (
      <>
        <Navbar />
        <article className="min-h-screen bg-neutral-200">
          {Header}

          <div className="max-w-6xl mx-auto px-4 py-10">
            {/* Artist byline */}
            <div className="flex items-center gap-3 mb-8 pb-8 border-b border-gray-100">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ background: colors.accent }}
              >
                {story.profiles?.avatar_url ? (
                  <img
                    src={story.profiles.avatar_url}
                    alt={artistName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-white text-sm font-medium">
                    {getInitials(artistName)}
                  </span>
                )}
              </div>
              <div>
                <Link
                  to={`/artists/${story.artist_id}`}
                  className="text-sm font-medium hover:underline"
                  style={{ color: colors.accent }}
                >
                  {artistName}
                </Link>
                {storeName && (
                  <p className="text-xs text-gray-400">{storeName}</p>
                )}
              </div>
            </div>

            {/* Two column grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">

              {/* Left — narrative */}
              <div className="lg:col-span-2">
                {/* Pull quote */}
                {story.summary && (
                  <blockquote
                    className="border-l-4 pl-4 italic text-lg text-gray-600 leading-relaxed mb-8"
                    style={{ borderColor: colors.accent, borderRadius: 0 }}
                  >
                    {story.summary}
                  </blockquote>
                )}

                {/* Narrative blocks (text, image, video, quote, divider) */}
                {narrativeBlocks.length > 0 ? (
                  narrativeBlocks.map((block) => (
                    <NarrativeBlock
                      key={block.id}
                      block={block}
                      accentColor={colors.accent}
                    />
                  ))
                ) : (
                  // Fallback to plain content
                  <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                    {story.content}
                  </p>
                )}
              </div>

              {/* Right — sidebar */}
              <div className="space-y-8">

                {/* Steps */}
                {stepBlocks.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-3">
                      Step by step
                    </p>
                    <div
                      className="rounded-xl p-4 space-y-3"
                      style={{ background: "#f8fafa" }}
                    >
                      {stepBlocks.map((block, index) => (
                        <StepCard
                          key={block.id}
                          block={block}
                          number={index + 1}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Related items */}
                {relatedItems.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-3">
                      {story.story_type === "source" || story.story_type === "material"
                        ? `Items from this ${story.story_type === "source" ? "source" : "material"}`
                        : `More from ${artistName}`}
                    </p>
                    <div className="space-y-2">
                      {relatedItems.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white rounded-lg border border-gray-100 overflow-hidden flex gap-3 hover:shadow-sm transition-shadow"
                        >
                          <div className="relative w-16 h-16 flex-shrink-0 overflow-hidden group">
                            <img
                              src={item.image_url}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                            <button
                              onClick={() => handleAddToCart(item)}
                              className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                            >
                              <ShoppingCart size={14} className="text-white" />
                            </button>
                          </div>
                          <div className="py-2 pr-3 flex-1 min-w-0">
                            <Link
                              to={`/product/${item.id}`}
                              className="text-sm font-medium text-gray-800 hover:text-[#4A90A4] line-clamp-2 block"
                            >
                              {item.title}
                            </Link>
                            <p className="text-sm font-semibold text-[#4A90A4] mt-0.5">
                              ${item.price.toFixed(2)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>

          {/* Artist footer */}
          <div className="py-10 text-center border-t border-gray-100">
            <p className="text-sm text-gray-400 mb-3">A story by</p>
            <p className="font-semibold text-gray-800 mb-1">{artistName}</p>
            {storeName && <p className="text-sm text-gray-500 mb-4">{storeName}</p>}
            <Button
              asChild
              variant="outline"
              className="border-[#4A90A4] text-[#4A90A4] hover:bg-[#D1E8E2]"
            >
              <Link to={`/artists/${story.artist_id}`}>View Artist's Shop</Link>
            </Button>
          </div>
        </article>
        <Footer />
      </>
    );
  }

  // ── SINGLE WIDE COLUMN (no steps — pure narrative) ──
  return (
    <>
      <Navbar />
      <article className="min-h-screen bg-neutral-200">
        {Header}

        <div className="max-w-3xl mx-auto px-4 py-10">

          {/* Type badge */}
          <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full mb-4 ${colors.badge}`}>
            {typeLabel}
          </span>

          {/* Title */}
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6 leading-tight">
            {story.title}
          </h1>

          {/* Artist byline */}
          <div className="flex items-center gap-3 mb-8 pb-8 border-b border-gray-100">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden"
              style={{ background: colors.accent }}
            >
              {story.profiles?.avatar_url ? (
                <img
                  src={story.profiles.avatar_url}
                  alt={artistName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-white text-sm font-medium">
                  {getInitials(artistName)}
                </span>
              )}
            </div>
            <div>
              <Link
                to="/artists"
                className="text-sm font-medium hover:underline"
                style={{ color: colors.accent }}
              >
                {artistName}
              </Link>
              {storeName && (
                <p className="text-xs text-gray-400">{storeName}</p>
              )}
            </div>
          </div>

          {/* Pull quote */}
          {story.summary && (
            <blockquote
              className="border-l-4 pl-4 italic text-lg text-gray-600 leading-relaxed mb-8"
              style={{ borderColor: colors.accent, borderRadius: 0 }}
            >
              {story.summary}
            </blockquote>
          )}

          {/* Content blocks */}
          {blocks.length > 0 ? (
            blocks.map((block) => (
              <NarrativeBlock
                key={block.id}
                block={block}
                accentColor={colors.accent}
              />
            ))
          ) : (
            <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
              {story.content}
            </p>
          )}

          {/* Related items — grid for single column */}
          {relatedItems.length > 0 && (
            <div className="mt-16 pt-10 border-t border-gray-100">
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-4">
                {story.story_type === "source" || story.story_type === "material"
                  ? `Items from this ${story.story_type === "source" ? "source" : "material"}`
                  : `More from ${artistName}`}
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {relatedItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-lg overflow-hidden border border-gray-100 hover:shadow-md transition-shadow"
                  >
                    <div className="relative h-36 overflow-hidden group">
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <button
                        onClick={() => handleAddToCart(item)}
                        className="absolute bottom-2 right-2 bg-white rounded-full p-1.5 shadow opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <ShoppingCart size={14} className="text-[#4A90A4]" />
                      </button>
                    </div>
                    <div className="p-3">
                      <Link
                        to={`/product/${item.id}`}
                        className="text-sm font-medium text-gray-800 hover:text-[#4A90A4] line-clamp-2 block mb-1"
                      >
                        {item.title}
                      </Link>
                      <p className="text-sm font-semibold text-[#4A90A4]">
                        ${item.price.toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Artist footer */}
        <div className="py-10 text-center border-t border-gray-100">
          <p className="text-sm text-gray-400 mb-3">A story by</p>
          <p className="font-semibold text-gray-800 mb-1">{artistName}</p>
          {storeName && <p className="text-sm text-gray-500 mb-4">{storeName}</p>}
          <Button
            asChild
            variant="outline"
            className="border-[#4A90A4] text-[#4A90A4] hover:bg-[#D1E8E2]"
          >
            <Link to={`/artists/${story.artist_id}`}>View Artist's Shop</Link>
          </Button>
        </div>
      </article>
      <Footer />
    </>
  );
};

export default StoryPage;

