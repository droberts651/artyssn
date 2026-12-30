import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import LoadingSpinner from "@/components/LoadingSpinner";
import { useAddonPrompt } from "@/hooks/useAddonPrompt";
import { currentPrice } from "@/lib/sale";
import StoryContent, { RelatedItem } from "@/components/StoryContent";
import { StoryBlock } from "@/components/StoryBlockEditor";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

type Story = {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  blocks: StoryBlock[] | null;
  story_type: string | null;
  cover_image_url: string | null;
  artist_id: string | null;
  profiles: {
    full_name: string | null;
    avatar_url: string | null;
    artist_accounts: {
      store_name: string | null;
      shop_logo_url: string | null;
    } | null;
  } | null;
};

const StoryPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [story, setStory] = useState<Story | null>(null);
  const [relatedItems, setRelatedItems] = useState<RelatedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const { promptAddToCart, AddonPromptDialog } = useAddonPrompt();

  useDocumentMeta({
    title: story ? `${story.title} | Artyssn` : undefined,
    description: story?.summary?.slice(0, 160),
    canonical: slug ? `https://artyssn.com/stories/${slug}` : undefined,
  });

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
                store_name,
                shop_logo_url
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

        // profiles:artist_id (forward FK) and artist_accounts (UNIQUE on user_id)
        // are both to-one relationships — PostgREST embeds both as plain objects.
        const rawProfile = data.profiles as { full_name: string | null; avatar_url: string | null; artist_accounts: { store_name: string | null; shop_logo_url: string | null } | null } | null;
        setStory({
          ...data,
          // blocks is jsonb (Json in the generated types) but always written/
          // read as StoryBlock[] by this app — same convention as bio_blocks.
          blocks: data.blocks as unknown as StoryBlock[] | null,
          profiles: rawProfile ? {
            full_name: rawProfile.full_name,
            avatar_url: rawProfile.avatar_url,
            artist_accounts: rawProfile.artist_accounts ?? null,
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
            .select("id, title, price, sale_price, image_url, category")
            .in("id", itemIds)
            .eq("status", "active")
            .eq("is_addon", false)
            .limit(6);
          setRelatedItems(items || []);
        } else if (data.artist_id) {
          const { data: items } = await supabase
            .from("items")
            .select("id, title, price, sale_price, image_url, category")
            .eq("artist_id", data.artist_id)
            .eq("status", "active")
            .eq("is_addon", false)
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
    promptAddToCart({
      id: item.id,
      name: item.title,
      price: currentPrice(item),
      quantity: 1,
      image: item.image_url || "",
    });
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

  return (
    <>
      <Navbar />
      <StoryContent
        title={story.title}
        summary={story.summary}
        content={story.content}
        storyType={story.story_type}
        coverImageUrl={story.cover_image_url}
        blocks={story.blocks || []}
        artistId={story.artist_id}
        artistName={story.profiles?.full_name || "Artyssn Artist"}
        storeName={story.profiles?.artist_accounts?.store_name ?? null}
        avatarUrl={story.profiles?.avatar_url ?? null}
        shopLogoUrl={story.profiles?.artist_accounts?.shop_logo_url ?? null}
        relatedItems={relatedItems}
        onAddToCart={handleAddToCart}
      />
      <Footer />
      <AddonPromptDialog />
    </>
  );
};

export default StoryPage;
