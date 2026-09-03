
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { supabase } from "@/lib/supabaseClient";
import { formatDateTime } from "@/lib/dateUtils";
import LoadingSpinner from "@/components/LoadingSpinner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { 
  Card, 
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MessageSquare,
  MessageSquarePlus,
  User,
  Clock,
  MoreVertical,
  Edit,
  Trash2,
  Loader2,
  ArrowUpRight,
  ThumbsUp,
  Lightbulb,
  Flag,
  BookOpen,
  ChevronDown,
  Languages,
  ShieldAlert,
  VolumeX,
  Heart,
  Target,
  BadgeCheck,
  Search,
  X,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

const LANGUAGE_NAMES: Record<string, string> = {
  EN: "English",
  AR: "Arabic", BG: "Bulgarian", CS: "Czech", DA: "Danish",
  DE: "German", EL: "Greek", ES: "Spanish", ET: "Estonian",
  FI: "Finnish", FR: "French", HU: "Hungarian", ID: "Indonesian",
  IT: "Italian", JA: "Japanese", KO: "Korean", LT: "Lithuanian",
  LV: "Latvian", NB: "Norwegian", NL: "Dutch", PL: "Polish",
  PT: "Portuguese", RO: "Romanian", RU: "Russian", SK: "Slovak",
  SL: "Slovenian", SV: "Swedish", TR: "Turkish", UK: "Ukrainian",
  ZH: "Chinese",
};

type TranslationState = {
  status: "idle" | "loading" | "done" | "error" | "already";
  translatedText?: string;
  detectedLanguage?: string;
  errorMessage?: string;
};

const ForumGuidelines = () => {
  const [open, setOpen] = useState(false);

  const rules: { icon: React.ElementType; title: string; body: string }[] = [
    { icon: Lightbulb, title: "Be genuinely helpful", body: "Share real experience. If you're not sure, say so." },
    { icon: VolumeX, title: "No self-promotion", body: "Your shop page is for promoting your work. The forum is for conversation." },
    { icon: Heart, title: "Respect each other", body: "Critique ideas, not people. Disagreement is welcome, personal attacks aren't." },
    { icon: Target, title: "Stay on topic", body: "Discussions should relate to craft, selling, running a shop, or the Artyssn platform." },
    { icon: BadgeCheck, title: "Be accurate", body: "When sharing advice on taxes, shipping, or legal matters — be precise, or frame it as your own experience." },
    { icon: Languages, title: "Any language welcome", body: "Post in your language — use the Translate button to read posts in other languages." },
  ];

  return (
    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden sticky top-6">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <BookOpen size={14} className="text-[#4A90A4]" />
          <span className="text-sm font-semibold text-gray-800">Community Guidelines</span>
        </div>
        <ChevronDown
          size={14}
          className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-gray-50">
          <p className="text-xs text-gray-400 pt-3">
            This forum is for Artyssn artists. Keep it respectful and on topic.
          </p>
          {rules.map((rule) => {
            const RuleIcon = rule.icon;
            return (
              <div key={rule.title} className="flex items-start gap-2.5">
                <RuleIcon
                  size={14}
                  className="text-[#4A90A4] flex-shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs font-semibold text-gray-700">{rule.title}</p>
                  <p className="text-xs text-gray-400 leading-relaxed mt-0.5">{rule.body}</p>
                </div>
              </div>
            );
          })}
          <div className="pt-1 border-t border-gray-50">
            <p className="text-xs text-gray-400">
              See something that violates these guidelines? Use the ··· menu on any post to report it.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

type ForumPost = {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
  is_question: boolean | null;
  is_feature_request: boolean;
  parent_id: string | null;
  author_id: string | null;
  is_removed: boolean;
  author?: {
    full_name: string | null;
    avatar_url: string | null;
  } | null;
  replies?: ForumPost[];
  vote_count?: number;
  user_voted?: boolean;
};

const ArtistForum = () => {
  const { user, profile } = useAuthStore();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostContent, setNewPostContent] = useState("");
  const [openNewPostDialog, setOpenNewPostDialog] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<ForumPost | null>(null);
  const [flaggingPostId, setFlaggingPostId] = useState<string | null>(null);
  const [flagReason, setFlagReason] = useState("");
  const [flagSubmitting, setFlagSubmitting] = useState(false);
  // Track which posts the current user has already flagged
  const [flaggedPostIds, setFlaggedPostIds] = useState<Set<string>>(new Set());
  // Map of postId → translation result
  const [translations, setTranslations] = useState<Record<string, TranslationState>>({});
  // Track which top-level posts are collapsed (default: all expanded)
  const [collapsedPosts, setCollapsedPosts] = useState<Set<string>>(new Set());
  // Only auto-collapse on the very first load — refetches after posting/replying/
  // editing shouldn't re-collapse posts the artist just interacted with.
  const hasAppliedInitialCollapse = useRef(false);
  const [searchQuery, setSearchQuery] = useState("");

  const toggleCollapse = (postId: string) => {
    setCollapsedPosts((prev) => {
      const next = new Set(prev);
      next.has(postId) ? next.delete(postId) : next.add(postId);
      return next;
    });
  };

  const collapseAll = () => setCollapsedPosts(new Set(posts.map((p) => p.id)));
  const expandAll = () => setCollapsedPosts(new Set());

  // Matches title, content, author name, and reply content/author — a hit inside
  // a reply still surfaces the parent post, since that's the only way to read it.
  const matchesSearch = (post: ForumPost, query: string): boolean => {
    const q = query.toLowerCase();
    const hit = (text: string | null | undefined) => !!text && text.toLowerCase().includes(q);
    if (hit(post.title) || hit(post.content) || hit(post.author?.full_name)) return true;
    return (post.replies || []).some(
      (r) => hit(r.content) || hit(r.author?.full_name)
    );
  };

  const trimmedSearch = searchQuery.trim();
  const filteredPosts = trimmedSearch
    ? posts.filter((p) => matchesSearch(p, trimmedSearch))
    : posts;
  // While searching, ignore manual collapse state — a search result should be
  // readable immediately, including whichever reply is the reason it matched.
  const isEffectivelyCollapsed = (postId: string) =>
    !trimmedSearch && collapsedPosts.has(postId);

  // Derive target language from browser preference
  // navigator.language returns e.g. "fr-FR", "de", "ja", "en-US"
  // Google Cloud Translation expects 2-letter lowercase codes: "fr", "de", "ja", "en"
  const browserLang = navigator.language.split("-")[0].toLowerCase(); // "fr-FR" → "fr"
  const targetLang = browserLang.toUpperCase();                        // "fr" → "FR" for LANGUAGE_NAMES lookup

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }

    fetchPosts();
    fetchUserFlags();
  }, [user, navigate]);

  const fetchUserFlags = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("forum_flags")
      .select("post_id")
      .eq("reporter_id", user.id)
      .eq("status", "pending");
    setFlaggedPostIds(new Set((data || []).map((f) => f.post_id)));
  };

  const handleFlag = async () => {
    if (!flaggingPostId || !flagReason.trim() || !user) return;
    setFlagSubmitting(true);
    try {
      const { error } = await supabase
        .from("forum_flags")
        .insert({
          post_id: flaggingPostId,
          reporter_id: user.id,
          reason: flagReason.trim(),
        });
      if (error) {
        if (error.code === "23505") {
          toast({ title: "Already reported", description: "You've already reported this post." });
        } else {
          throw error;
        }
      } else {
        toast({ title: "Report submitted", description: "An admin will review this post." });
        setFlaggedPostIds((prev) => new Set([...prev, flaggingPostId]));
      }
    } catch (err) {
      toast({ title: "Failed to submit report", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setFlagSubmitting(false);
      setFlaggingPostId(null);
      setFlagReason("");
    }
  };

  const handleTranslate = async (postId: string, text: string) => {
    setTranslations((prev) => ({ ...prev, [postId]: { status: "loading" } }));

    try {
      const { data, error } = await supabase.functions.invoke("translate-post", {
        body: { text, targetLang: browserLang }, // e.g. "fr", "de", "en"
      });

      if (error) throw error;

      if (data.alreadyInLanguage) {
        setTranslations((prev) => ({ ...prev, [postId]: { status: "already" } }));
        return;
      }

      setTranslations((prev) => ({
        ...prev,
        [postId]: {
          status: "done",
          translatedText: data.translatedText,
          detectedLanguage: data.detectedLanguage,
        },
      }));
    } catch (err) {
      setTranslations((prev) => ({
        ...prev,
        [postId]: { status: "error", errorMessage: getErrorMessage(err) },
      }));
    }
  };

  const handleHideTranslation = (postId: string) => {
    setTranslations((prev) => ({ ...prev, [postId]: { status: "idle" } }));
  };

  const renderTranslation = (post: ForumPost) => {
    const t = translations[post.id];
    if (!t || t.status === "idle") {
      return (
        <button
          type="button"
          onClick={() => handleTranslate(post.id, (post.parent_id ? "" : post.title + "\n\n") + post.content)}
          className="mt-2 text-xs text-gray-400 hover:text-[#4A90A4] flex items-center gap-1 transition-colors"
        >
          <Languages size={11} />
          {targetLang === "EN" ? "Translate" : `Translate to ${LANGUAGE_NAMES[targetLang] || targetLang}`}
        </button>
      );
    }
    if (t.status === "loading") {
      return (
        <p className="mt-2 text-xs text-gray-400 flex items-center gap-1">
          <Loader2 size={11} className="animate-spin" /> Translating...
        </p>
      );
    }
    if (t.status === "already") {
      // Post already matches the reader's language — nothing worth showing
      return null;
    }
    if (t.status === "error") {
      return (
        <p className="mt-2 text-xs text-red-400">
          Translation failed — {t.errorMessage}
        </p>
      );
    }
    if (t.status === "done" && t.translatedText) {
      return (
        <div className="mt-3 pl-3 border-l-2 border-[#C2E0EA] space-y-1">
          <p className="text-xs text-[#4A90A4] font-medium flex items-center gap-1">
            <Languages size={11} />
            Translated from {LANGUAGE_NAMES[t.detectedLanguage || ""] || t.detectedLanguage}
          </p>
          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
            {t.translatedText}
          </p>
          <button
            type="button"
            onClick={() => handleHideTranslation(post.id)}
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            Hide translation
          </button>
        </div>
      );
    }
    return null;
  };

  const fetchPosts = async () => {
    try {
      setIsLoading(true);

      // Fetch all top-level posts
      const { data: topLevel, error } = await supabase
        .from("forum_posts")
        .select("*, author:profiles(full_name, avatar_url)")
        .is("parent_id", null)
        .order("created_at", { ascending: false });

      if (error) throw error;
      if (!topLevel || topLevel.length === 0) {
        setPosts([]);
        hasAppliedInitialCollapse.current = true;
        return;
      }

      // Fetch all replies in one query, group client-side
      const postIds = topLevel.map((p: ForumPost) => p.id);
      const { data: allReplies, error: repliesError } = await supabase
        .from("forum_posts")
        .select("*, author:profiles(full_name, avatar_url)")
        .in("parent_id", postIds)
        .order("created_at", { ascending: true });

      if (repliesError) throw repliesError;

      const repliesByPost: Record<string, ForumPost[]> = {};
      for (const reply of (allReplies || []) as ForumPost[]) {
        const pid = reply.parent_id!;
        if (!repliesByPost[pid]) repliesByPost[pid] = [];
        repliesByPost[pid].push(reply);
      }

      // Fetch vote counts and user votes for feature request posts
      const featureIds = (topLevel as ForumPost[]).filter((p) => p.is_feature_request).map((p) => p.id);
      const voteCountMap: Record<string, number> = {};
      const userVotedSet: Set<string> = new Set();

      if (featureIds.length > 0) {
        const { data: allVotes } = await supabase
          .from("forum_votes")
          .select("post_id")
          .in("post_id", featureIds);

        for (const v of (allVotes || []) as { post_id: string }[]) {
          voteCountMap[v.post_id] = (voteCountMap[v.post_id] || 0) + 1;
        }

        if (user) {
          const { data: myVotes } = await supabase
            .from("forum_votes")
            .select("post_id")
            .in("post_id", featureIds)
            .eq("user_id", user.id);

          for (const v of (myVotes || []) as { post_id: string }[]) {
            userVotedSet.add(v.post_id);
          }
        }
      }

      setPosts((topLevel as ForumPost[]).map((p) => ({
        ...p,
        replies: repliesByPost[p.id] || [],
        vote_count: voteCountMap[p.id] || 0,
        user_voted: userVotedSet.has(p.id),
      })));

      if (!hasAppliedInitialCollapse.current) {
        setCollapsedPosts(new Set((topLevel as ForumPost[]).map((p) => p.id)));
        hasAppliedInitialCollapse.current = true;
      }
    } catch (err) {
      toast({
        title: "Error loading forum",
        description: getErrorMessage(err, "Failed to load posts."),
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreatePost = async () => {
    if (!newPostTitle.trim() || !newPostContent.trim()) {
      toast({
        title: "Incomplete form",
        description: "Please provide both title and content for your post.",
        variant: "destructive",
      });
      return;
    }
    
    try {
      setIsSubmitting(true);
      
      const { error } = await supabase
        .from("forum_posts")
        .insert({
          title: newPostTitle,
          content: newPostContent,
          author_id: user?.id,
          is_question: true
        });
      
      if (error) throw error;
      
      toast({
        title: "Post created",
        description: "Your question has been posted to the forum.",
      });
      
      setNewPostTitle("");
      setNewPostContent("");
      setOpenNewPostDialog(false);
      fetchPosts();
    } catch (err) {
      toast({
        title: "Error creating post",
        description: getErrorMessage(err, "Failed to create post."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostReply = async (parentId: string) => {
    if (!replyContent.trim()) {
      toast({
        title: "Empty reply",
        description: "Please enter a reply before submitting.",
        variant: "destructive",
      });
      return;
    }
    
    try {
      setIsSubmitting(true);
      
      const { error } = await supabase
        .from("forum_posts")
        .insert({
          title: "Re: " + posts.find(p => p.id === parentId)?.title,
          content: replyContent,
          author_id: user?.id,
          parent_id: parentId,
          is_question: false
        });
      
      if (error) throw error;
      
      toast({
        title: "Reply posted",
        description: "Your answer has been added to the discussion.",
      });
      
      setReplyContent("");
      setActiveReplyId(null);
      fetchPosts();
    } catch (err) {
      toast({
        title: "Error posting reply",
        description: getErrorMessage(err, "Failed to post reply."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditPost = async () => {
    if (!editingPost) return;
    
    try {
      setIsSubmitting(true);
      
      const { error } = await supabase
        .from("forum_posts")
        .update({
          title: editingPost.title,
          content: editingPost.content,
          updated_at: new Date().toISOString()
        })
        .eq("id", editingPost.id);
      
      if (error) throw error;
      
      toast({
        title: "Post updated",
        description: "Your changes have been saved.",
      });
      
      setEditingPost(null);
      fetchPosts();
    } catch (err) {
      toast({
        title: "Error updating post",
        description: getErrorMessage(err, "Failed to update post."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!window.confirm("Are you sure you want to delete this post? This action cannot be undone.")) {
      return;
    }
    
    try {
      setIsSubmitting(true);
      
      const { error } = await supabase
        .from("forum_posts")
        .delete()
        .eq("id", postId);
      
      if (error) throw error;
      
      toast({
        title: "Post deleted",
        description: "The post has been removed.",
      });
      
      fetchPosts();
    } catch (err) {
      toast({
        title: "Error deleting post",
        description: getErrorMessage(err, "Failed to delete post."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVote = async (postId: string, currentlyVoted: boolean) => {
    if (!user) { navigate("/auth"); return; }
    if (currentlyVoted) {
      await supabase.from("forum_votes").delete().eq("post_id", postId).eq("user_id", user.id);
      setPosts((prev) =>
        prev.map((p) => p.id === postId ? { ...p, vote_count: (p.vote_count || 1) - 1, user_voted: false } : p)
      );
    } else {
      await supabase.from("forum_votes").insert({ post_id: postId, user_id: user.id });
      setPosts((prev) =>
        prev.map((p) => p.id === postId ? { ...p, vote_count: (p.vote_count || 0) + 1, user_voted: true } : p)
      );
    }
  };


  if (isLoading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-neutral-200 flex items-center justify-center">
          <div className="flex flex-col items-center">
            <LoadingSpinner />
            <p className="mt-4 text-[#4A90A4]">Loading forum discussions...</p>
          </div>
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">
          {profile?.forum_banned && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
              <p className="text-sm font-medium text-red-800">Your forum access has been restricted</p>
              <p className="text-xs text-red-600 mt-0.5">
                You can read discussions but cannot post or reply.
                Contact <a href="mailto:support@artyssn.com" className="underline">support@artyssn.com</a> if you believe this is an error.
              </p>
            </div>
          )}

          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-[#4A90A4]">Artist Forum</h1>
              <p className="text-gray-600 mt-1">Ask questions and share advice with other artists</p>
            </div>

            <div className="mt-4 md:mt-0 flex gap-3">
              <Dialog open={openNewPostDialog} onOpenChange={setOpenNewPostDialog}>
                <DialogTrigger asChild>
                  <Button className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white" disabled={profile?.forum_banned}>
                    <MessageSquarePlus className="mr-2 h-4 w-4" />
                    Ask a Question
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>New Question</DialogTitle>
                    <DialogDescription>
                      Share your question with the artist community
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div>
                      <Label htmlFor="post-title">Title</Label>
                      <Input
                        id="post-title"
                        placeholder="What's your question about?"
                        value={newPostTitle}
                        onChange={(e) => setNewPostTitle(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="post-content">Description</Label>
                      <Textarea
                        id="post-content"
                        placeholder="Provide details about your question..."
                        rows={6}
                        value={newPostContent}
                        onChange={(e) => setNewPostContent(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenNewPostDialog(false)}>
                      Cancel
                    </Button>
                    <Button 
                      type="button" 
                      onClick={handleCreatePost}
                      disabled={isSubmitting}
                      className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Posting...
                        </>
                      ) : (
                        "Post Question"
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              
              <Button asChild variant="outline">
                <Link to="/artist/analytics">
                  <ArrowUpRight className="mr-2 h-4 w-4" />
                  Dashboard
                </Link>
              </Button>
            </div>
          </div>

          {/* Two-column layout: posts left, guidelines sidebar right */}
          <div className="flex flex-col lg:flex-row gap-6 items-start">

          {/* Forum content */}
          <div className="flex-1 min-w-0 space-y-6">
            {posts.length > 0 && (
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search discussions — titles, content, replies, or author…"
                  className="pl-9 pr-9 bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    title="Clear search"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            )}
            {!trimmedSearch && posts.length > 1 && (
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={expandAll}
                  className="text-xs text-gray-400 hover:text-[#4A90A4] transition-colors"
                >
                  Expand all
                </button>
                <span className="text-gray-200 text-xs">·</span>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="text-xs text-gray-400 hover:text-[#4A90A4] transition-colors"
                >
                  Collapse all
                </button>
              </div>
            )}
            {posts.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <MessageSquare className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                  <h3 className="text-xl font-semibold text-gray-700 mb-2">No discussions yet</h3>
                  <p className="text-gray-500 mb-6">
                    Be the first to start a discussion in the artist community
                  </p>
                  <Button
                    onClick={() => setOpenNewPostDialog(true)}
                    disabled={profile?.forum_banned}
                    className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                  >
                    <MessageSquarePlus className="mr-2 h-4 w-4" />
                    Ask a Question
                  </Button>
                </CardContent>
              </Card>
            ) : filteredPosts.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Search className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                  <h3 className="text-xl font-semibold text-gray-700 mb-2">No matching discussions</h3>
                  <p className="text-gray-500 mb-6">
                    No titles, posts, replies, or authors match "{trimmedSearch}".
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-sm text-[#4A90A4] hover:underline"
                  >
                    Clear search
                  </button>
                </CardContent>
              </Card>
            ) : (
              filteredPosts.map((post) => (
                <Card key={post.id} className="overflow-hidden">
                  <CardHeader className="bg-[#F3F8F9] pb-3">
                    <div className="flex justify-between items-start">
                      <div className="flex items-start gap-2 flex-1 min-w-0">

                        {/* Collapse toggle */}
                        <button
                          type="button"
                          onClick={() => toggleCollapse(post.id)}
                          className="mt-1 flex-shrink-0 text-gray-400 hover:text-[#4A90A4] transition-colors"
                          title={isEffectivelyCollapsed(post.id) ? "Expand post" : "Collapse post"}
                        >
                          <ChevronDown
                            size={16}
                            className={`transition-transform duration-200 ${
                              isEffectivelyCollapsed(post.id) ? "-rotate-90" : ""
                            }`}
                          />
                        </button>

                        <div className="flex-1 min-w-0">
                          {post.is_feature_request && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium bg-amber-100 text-amber-700 border border-amber-200 rounded-full px-2 py-0.5 mb-2">
                              <Lightbulb className="h-3 w-3" /> Feature Request
                            </span>
                          )}
                          <CardTitle className="text-xl text-[#4A90A4]">{post.title}</CardTitle>
                        </div>
                      </div>{/* title block */}

                      {post.author_id === user?.id ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setEditingPost(post)}>
                              <Edit className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDeletePost(post.id)}>
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                if (!flaggedPostIds.has(post.id)) {
                                  setFlaggingPostId(post.id);
                                }
                              }}
                              disabled={flaggedPostIds.has(post.id)}
                              className="text-red-600 focus:text-red-600"
                            >
                              <Flag className="mr-2 h-4 w-4" />
                              {flaggedPostIds.has(post.id) ? "Already reported" : "Report post"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                    
                    <div className="flex items-center text-sm text-gray-500 mt-1 ml-6">
                      <div className="flex items-center mr-4">
                        <User className="h-3.5 w-3.5 mr-1" />
                        {post.author?.full_name || "Anonymous"}
                      </div>
                      <div className="flex items-center mr-4">
                        <Clock className="h-3.5 w-3.5 mr-1" />
                        {formatDateTime(post.created_at)}
                      </div>
                      {isEffectivelyCollapsed(post.id) && post.replies && post.replies.length > 0 && (
                        <div className="flex items-center text-[#4A90A4]">
                          <MessageSquare className="h-3.5 w-3.5 mr-1" />
                          {post.replies.length} {post.replies.length === 1 ? "reply" : "replies"}
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  {!isEffectivelyCollapsed(post.id) && (
                  <>
                  <CardContent className="pt-4">
                    <div className="prose max-w-none">
                      <p className="whitespace-pre-line">{post.content}</p>
                    </div>
                    {renderTranslation(post)}
                  </CardContent>
                  <CardFooter className="flex-col items-start border-t pt-4 pb-0">
                    <div className="flex items-center gap-3 mb-2 w-full">
                      <Button
                        variant="ghost"
                        onClick={() => setActiveReplyId(activeReplyId === post.id ? null : post.id)}
                        disabled={profile?.forum_banned}
                      >
                        <MessageSquare className="mr-2 h-4 w-4" />
                        {activeReplyId === post.id ? "Cancel Reply" : "Reply"}
                      </Button>
                      {post.is_feature_request && (
                        <button
                          onClick={() => handleVote(post.id, !!post.user_voted)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition-colors ${
                            post.user_voted
                              ? "bg-[#EEF5F8] border-[#4A90A4] text-[#4A90A4]"
                              : "bg-white border-gray-200 text-gray-500 hover:border-[#4A90A4] hover:text-[#4A90A4]"
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span className="font-medium">{post.vote_count || 0}</span>
                          <span className="text-xs">{post.user_voted ? "Upvoted" : "Upvote"}</span>
                        </button>
                      )}
                    </div>
                    {activeReplyId === post.id && (
                      <div className="w-full space-y-3 mb-4">
                        <Textarea
                          placeholder="Write your answer here..."
                          rows={4}
                          value={replyContent}
                          onChange={(e) => setReplyContent(e.target.value)}
                        />
                        <div className="flex justify-end">
                          <Button 
                            onClick={() => handlePostReply(post.id)}
                            disabled={isSubmitting}
                            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Posting...
                              </>
                            ) : (
                              "Post Answer"
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    {/* Replies */}
                    {post.replies && post.replies.length > 0 && (
                      <div className="w-full mt-2">
                        <Separator className="my-4" />
                        <h4 className="font-medium text-sm text-gray-500 mb-4 flex items-center">
                          <MessageSquare className="mr-2 h-4 w-4" />
                          {post.replies.length} {post.replies.length === 1 ? "Answer" : "Answers"}
                        </h4>
                        <div className="space-y-4">
                          {post.replies.map((reply) => (
                            <div key={reply.id} className="border-l-2 border-[#A9D6E5] pl-4">
                              <div className="flex justify-between items-start">
                                <div className="flex items-center text-sm mb-2">
                                  <span className="font-medium">
                                    {reply.author?.full_name || "Anonymous"}
                                  </span>
                                  <span className="mx-2 text-gray-400">•</span>
                                  <span className="text-gray-500 text-xs">
                                    {formatDateTime(reply.created_at)}
                                  </span>
                                </div>
                                
                                {reply.author_id === user?.id && !reply.is_removed && (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" className="h-6 w-6 p-0">
                                        <MoreVertical className="h-3 w-3" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem onClick={() => setEditingPost(reply)}>
                                        <Edit className="mr-2 h-4 w-4" />
                                        Edit
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => handleDeletePost(reply.id)}>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                )}
                              </div>
                              {reply.is_removed ? (
                                <p className="text-xs text-gray-400 italic flex items-center gap-1.5 py-1">
                                  <ShieldAlert size={11} className="text-gray-300 flex-shrink-0" />
                                  This reply was removed by Artyssn moderation.
                                </p>
                              ) : (
                                <>
                                  <div className="prose max-w-none text-sm">
                                    <p className="whitespace-pre-line">{reply.content}</p>
                                  </div>
                                  {renderTranslation(reply)}
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardFooter>
                  </>
                  )}
                </Card>
              ))
            )}
          </div>

          {/* Guidelines sidebar */}
          <aside className="lg:w-72 flex-shrink-0 w-full">
            <ForumGuidelines />
          </aside>

          </div>
        </div>
      </div>

      {/* Edit post dialog */}
      {editingPost && (
        <Dialog open={!!editingPost} onOpenChange={(open) => !open && setEditingPost(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Post</DialogTitle>
              <DialogDescription>
                Make changes to your post
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              {!editingPost.parent_id && (
                <div>
                  <Label htmlFor="edit-title">Title</Label>
                  <Input
                    id="edit-title"
                    value={editingPost.title}
                    onChange={(e) => setEditingPost({...editingPost, title: e.target.value})}
                    className="mt-1"
                  />
                </div>
              )}
              <div>
                <Label htmlFor="edit-content">Content</Label>
                <Textarea
                  id="edit-content"
                  rows={6}
                  value={editingPost.content}
                  onChange={(e) => setEditingPost({...editingPost, content: e.target.value})}
                  className="mt-1"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingPost(null)}>
                Cancel
              </Button>
              <Button 
                type="button" 
                onClick={handleEditPost}
                disabled={isSubmitting}
                className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Flag/report post dialog */}
      <Dialog open={!!flaggingPostId} onOpenChange={(open) => !open && setFlaggingPostId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report this post</DialogTitle>
            <DialogDescription>
              Tell us briefly why this post is a problem. An admin will review it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex flex-wrap gap-2">
              {[
                "Inappropriate content",
                "Spam or self-promotion",
                "Harassment",
                "Off-topic",
                "Other",
              ].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setFlagReason(reason)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                    flagReason === reason
                      ? "bg-red-50 border-red-300 text-red-700"
                      : "border-gray-200 text-gray-600 hover:border-gray-300"
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>
            <Textarea
              placeholder="Or describe the issue in your own words..."
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              className="min-h-[80px] text-sm resize-none"
              rows={3}
            />
            <p className="text-xs text-gray-400">
              Not sure if this violates the guidelines?{" "}
              <button
                type="button"
                onClick={() => setFlaggingPostId(null)}
                className="text-[#4A90A4] hover:underline"
              >
                Review the community guidelines →
              </button>
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFlaggingPostId(null)}>Cancel</Button>
            <Button
              onClick={handleFlag}
              disabled={!flagReason.trim() || flagSubmitting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {flagSubmitting ? <Loader2 size={14} className="animate-spin mr-2" /> : null}
              Submit Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </>
  );
};

export default ArtistForum;

