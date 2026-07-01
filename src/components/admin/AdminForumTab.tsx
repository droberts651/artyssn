import { useState } from "react";
import { Link } from "react-router-dom";
import { ForumPostRecord, FlagRecord } from "@/hooks/useAdminData";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import {
  MessageSquare, ThumbsUp, Trash2, ExternalLink,
  HelpCircle, MessagesSquare, AlertTriangle, Flag, UserX, UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  posts: ForumPostRecord[];
  flags: FlagRecord[];
  onRefresh: () => void;
};

const AdminForumTab = ({ posts, flags, onRefresh }: Props) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [banningId, setBanningId] = useState<string | null>(null);
  const [view, setView] = useState<"all" | "flagged">("flagged"); // default to flagged so urgent items surface first

  const handleDelete = async (post: ForumPostRecord) => {
    if (!confirm(`Delete "${post.title}"? This will also delete all replies. This cannot be undone.`)) return;
    setDeletingId(post.id);
    try {
      const { error } = await supabase.from("forum_posts").delete().eq("id", post.id);
      if (error) throw error;
      toast({ title: "Post deleted" });
      onRefresh();
    } catch (err) {
      toast({ title: "Delete failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const handleDismissFlag = async (flagId: string) => {
    const { error } = await supabase.from("forum_flags").update({ status: "dismissed" }).eq("id", flagId);
    if (error) {
      toast({ title: "Failed to dismiss flag", description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    onRefresh();
  };

  const handleToggleBan = async (authorId: string, ban: boolean) => {
    setBanningId(authorId);
    const { error } = await supabase
      .from("profiles")
      .update({ forum_banned: ban })
      .eq("id", authorId);
    if (error) {
      toast({ title: "Failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      toast({ title: ban ? "Artist banned from forum" : "Forum access restored" });
      onRefresh();
    }
    setBanningId(null);
  };

  const flaggedPostIds = new Set(flags.filter((f) => f.status === "pending").map((f) => f.postId));
  const displayPosts = view === "flagged" ? posts.filter((p) => flaggedPostIds.has(p.id)) : posts;

  if (posts.length === 0) {
    return (
      <div className="text-center py-16">
        <MessageSquare size={32} className="mx-auto text-gray-300 mb-3" />
        <p className="text-gray-500 text-sm">No forum posts yet.</p>
        <p className="text-gray-400 text-xs mt-1">
          Posts will appear here once artists start using the forum.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {([["flagged", `Flagged (${flaggedPostIds.size})`], ["all", "All posts"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setView(value)}
              className={`text-sm px-3 py-1.5 rounded-lg transition-colors ${
                view === value
                  ? "bg-[#2C3E4C] text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link to="/artist/forum" target="_blank" className="flex items-center gap-1.5">
            <ExternalLink size={12} /> View live forum
          </Link>
        </Button>
      </div>

      {displayPosts.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-gray-100">
          <p className="text-sm text-gray-500">
            {view === "flagged" ? "No flagged posts — all clear." : "No posts to show."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayPosts.map((post) => (
            <div key={post.id} className="bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-start justify-between gap-4 mb-3">
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <div className={`flex-shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center ${
                    post.isQuestion ? "bg-amber-100" : "bg-[#EEF5F8]"
                  }`}>
                    {post.isQuestion
                      ? <HelpCircle size={11} className="text-amber-600" />
                      : <MessagesSquare size={11} className="text-[#4A90A4]" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800">{post.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {post.authorName || "Unknown artist"}
                      {post.authorBanned && (
                        <span className="ml-1.5 text-amber-600 font-medium">· Banned</span>
                      )}
                      {" · "}
                      {new Date(post.createdAt).toLocaleDateString("en-US", {
                        month: "short", day: "numeric", year: "numeric",
                        hour: "numeric", minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="flex items-center gap-2 text-xs text-gray-400 mr-1">
                    {post.replyCount > 0 && (
                      <span className="flex items-center gap-1">
                        <MessageSquare size={11} /> {post.replyCount}
                      </span>
                    )}
                    {post.voteCount > 0 && (
                      <span className="flex items-center gap-1">
                        <ThumbsUp size={11} /> {post.voteCount}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => post.authorId && handleToggleBan(post.authorId, !post.authorBanned)}
                    disabled={!post.authorId || banningId === post.authorId}
                    title={post.authorBanned ? "Unban from forum" : "Ban from forum"}
                    className="p-1.5 rounded-lg hover:bg-amber-50 transition-colors group"
                  >
                    {post.authorBanned
                      ? <UserCheck size={13} className="text-amber-500" />
                      : <UserX size={13} className="text-gray-300 group-hover:text-amber-500 transition-colors" />
                    }
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(post)}
                    disabled={deletingId === post.id}
                    title="Delete post"
                    className="p-1.5 rounded-lg hover:bg-red-50 transition-colors group"
                  >
                    <Trash2 size={13} className="text-gray-300 group-hover:text-red-500 transition-colors" />
                  </button>
                </div>
              </div>

              <div className="pl-7">
                <p className="text-sm text-gray-600 leading-relaxed line-clamp-3">
                  {post.content}
                </p>
                {post.content.length > 300 && (
                  <p className="text-xs text-gray-400 mt-1 italic">
                    Content truncated — view full post in the forum
                  </p>
                )}
              </div>

              {/* Flags for this post */}
              {flags.filter((f) => f.postId === post.id && f.status === "pending").map((flag) => (
                <div key={flag.id} className="pl-7 mt-2 flex items-start gap-2 p-2 bg-red-50 rounded-lg border border-red-100">
                  <Flag size={11} className="text-red-500 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-red-700">{flag.reason}</p>
                    <p className="text-xs text-red-400">
                      Reported by {flag.reporterName || "artist"} · {new Date(flag.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDismissFlag(flag.id)}
                    className="text-xs text-red-400 hover:text-red-600 flex-shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              ))}

              {post.replyCount === 0 && post.isQuestion && (() => {
                const ageHours = (Date.now() - new Date(post.createdAt).getTime()) / 3600000;
                return ageHours > 48 ? (
                  <div className="pl-7 mt-3">
                    <p className="text-xs text-amber-600 flex items-center gap-1">
                      <AlertTriangle size={10} />
                      Unanswered question — {Math.round(ageHours / 24)} days old
                    </p>
                  </div>
                ) : null;
              })()}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminForumTab;
