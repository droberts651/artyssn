import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { ForumPostRecord, FlagRecord, ModerationLogEntry } from "@/hooks/useAdminData";
import { supabase } from "@/lib/supabaseClient";
import type { Database } from "@/integrations/supabase/types";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import {
  MessageSquare, ThumbsUp, Trash2, ExternalLink,
  HelpCircle, MessagesSquare, AlertTriangle, Flag, UserX, UserCheck,
  Pencil, MinusCircle, ChevronDown, ArrowUp, ArrowDown, ChevronsUpDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  posts: ForumPostRecord[];
  flags: FlagRecord[];
  moderationLog: ModerationLogEntry[];
  onRefresh: () => void;
};

const ACTION_LABELS: Record<string, string> = {
  ban:            "Banned",
  unban:          "Unbanned",
  reply_removed:  "Reply removed",
  post_deleted:   "Post deleted",
  flag_dismissed: "Flag dismissed",
};

type BanAction = {
  authorId: string;
  authorName: string | null;
  ban: boolean; // true = banning, false = unbanning
};

type RemoveAction = {
  post: ForumPostRecord;
};

const AdminForumTab = ({ posts, flags, moderationLog, onRefresh }: Props) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [banningId, setBanningId] = useState<string | null>(null);
  const [view, setView] = useState<"all" | "flagged">("all");
  const [logOpen, setLogOpen] = useState(false);
  const [historyView, setHistoryView] = useState<"activity" | "banned">("activity");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [logSort, setLogSort] = useState<{ field: "action" | "artist" | "when"; dir: "asc" | "desc" }>({ field: "when", dir: "desc" });

  const toggleLogSort = (field: "action" | "artist" | "when") => {
    setLogSort((prev) =>
      prev.field === field ? { field, dir: prev.dir === "asc" ? "desc" : "asc" } : { field, dir: field === "when" ? "desc" : "asc" }
    );
  };

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [saving, setSaving] = useState(false);

  const logModerationAction = async (params: {
    action: "ban" | "unban" | "reply_removed" | "post_deleted" | "flag_dismissed";
    targetUserId?: string | null;
    targetPostId?: string | null;
    targetFlagId?: string | null;
    note?: string | null;
    targetUserName?: string | null;
    targetPostPreview?: string | null;
  }) => {
    const { data: { session } } = await supabase.auth.getSession();
    await supabase.from("forum_moderation_log").insert({
      action:              params.action,
      target_user_id:      params.targetUserId   ?? null,
      target_post_id:      params.targetPostId   ?? null,
      target_flag_id:      params.targetFlagId   ?? null,
      admin_id:            session?.user.id       ?? null,
      note:                params.note            ?? null,
      target_user_name:    params.targetUserName  ?? null,
      target_post_preview: params.targetPostPreview
        ? params.targetPostPreview.slice(0, 200)
        : null,
    });
    // Don't throw if logging fails — the action already succeeded
  };

  const banCountByUser = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entry of moderationLog) {
      if (entry.action === "ban" && entry.targetUserId) {
        counts[entry.targetUserId] = (counts[entry.targetUserId] || 0) + 1;
      }
    }
    return counts;
  }, [moderationLog]);

  // Group ban/unban log entries by user so admin can review one artist's full
  // ban history (including notes from bans that have since been lifted, which
  // clears forum_ban_reason on the profile row — the log is the only place
  // that history survives).
  const banHistoryByUser = useMemo(() => {
    const map = new Map<string, { userId: string; name: string | null; events: ModerationLogEntry[] }>();
    for (const entry of moderationLog) {
      if (entry.action !== "ban" && entry.action !== "unban") continue;
      if (!entry.targetUserId) continue;
      if (!map.has(entry.targetUserId)) {
        map.set(entry.targetUserId, { userId: entry.targetUserId, name: entry.targetUserName, events: [] });
      }
      const rec = map.get(entry.targetUserId)!;
      rec.events.push(entry);
      if (entry.targetUserName) rec.name = entry.targetUserName; // keep the freshest known name
    }
    return [...map.values()]
      .map((u) => {
        const events = [...u.events].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return {
          ...u,
          events,
          banCount: events.filter((e) => e.action === "ban").length,
          currentlyBanned: events[0]?.action === "ban",
        };
      })
      .sort((a, b) => b.banCount - a.banCount || new Date(b.events[0].createdAt).getTime() - new Date(a.events[0].createdAt).getTime());
  }, [moderationLog]);

  const sortedModerationLog = useMemo(() => {
    const { field, dir } = logSort;
    const sign = dir === "asc" ? 1 : -1;
    return [...moderationLog].sort((a, b) => {
      if (field === "action") return sign * (ACTION_LABELS[a.action] || a.action).localeCompare(ACTION_LABELS[b.action] || b.action);
      if (field === "artist") return sign * (a.targetUserName || "").localeCompare(b.targetUserName || "");
      return sign * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    });
  }, [moderationLog, logSort]);

  const [pendingBan, setPendingBan] = useState<BanAction | null>(null);
  const [banNote, setBanNote] = useState("");
  const [pendingRemoval, setPendingRemoval] = useState<RemoveAction | null>(null);
  const [removalNote, setRemovalNote] = useState("");

  const handleDelete = async (post: ForumPostRecord) => {
    if (!confirm(`Delete "${post.title}"? This will also delete all replies. This cannot be undone.`)) return;
    setDeletingId(post.id);
    try {
      // Log before deleting — target_post_id has a FK to forum_posts, so it must
      // still exist at insert time. The preview/name are already snapshotted here too.
      await logModerationAction({
        action: "post_deleted",
        targetUserId: post.authorId,
        targetPostId: post.id,
        targetUserName: post.authorName,
        targetPostPreview: post.content,
        note: null, // deletion has no note UI currently — can add later
      });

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
    await logModerationAction({ action: "flag_dismissed", targetFlagId: flagId, note: null });
    onRefresh();
  };

  const initiateBan = (authorId: string, authorName: string | null, ban: boolean) => {
    setPendingBan({ authorId, authorName, ban });
    setBanNote("");
  };

  const handleConfirmBan = async () => {
    if (!pendingBan) return;
    setBanningId(pendingBan.authorId);
    try {
      // Admin-only RPC, not a direct update — same reasoning as
      // AdminArtistsTab's unban action. forum_banned_by/forum_banned_at are
      // stamped server-side from auth.uid()/now() by the RPC itself now.
      const { error } = await supabase.rpc("admin_set_forum_ban", {
        target_user_id: pendingBan.authorId,
        banned: pendingBan.ban,
        // Postgres accepts NULL for a plain `text` param (see the function
        // body — it's only read when banned=true) even though the generated
        // Args type doesn't reflect that nullability.
        reason: (pendingBan.ban ? (banNote.trim() || null) : null) as string,
      });
      if (error) throw error;

      await logModerationAction({
        action: pendingBan.ban ? "ban" : "unban",
        targetUserId: pendingBan.authorId,
        targetUserName: pendingBan.authorName,
        note: banNote.trim() || null,
      });

      toast({
        title: pendingBan.ban
          ? `${pendingBan.authorName || "Artist"} banned from forum`
          : `Forum access restored for ${pendingBan.authorName || "artist"}`,
      });
      setPendingBan(null);
      setBanNote("");
      onRefresh();
    } catch (err) {
      toast({ title: "Failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setBanningId(null);
    }
  };

  const initiateRemoval = (post: ForumPostRecord) => {
    setPendingRemoval({ post });
    setRemovalNote("");
  };

  const handleConfirmRemoval = async () => {
    if (!pendingRemoval) return;
    setDeletingId(pendingRemoval.post.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase
        .from("forum_posts")
        .update({
          is_removed: true,
          removed_by: session?.user.id,
          removed_at: new Date().toISOString(),
          removed_reason: removalNote.trim() || null,
        })
        .eq("id", pendingRemoval.post.id);
      if (error) throw error;

      await logModerationAction({
        action: "reply_removed",
        targetUserId: pendingRemoval.post.authorId,
        targetPostId: pendingRemoval.post.id,
        targetUserName: pendingRemoval.post.authorName,
        targetPostPreview: pendingRemoval.post.content,
        note: removalNote.trim() || null,
      });

      toast({ title: "Reply removed" });
      setPendingRemoval(null);
      setRemovalNote("");
      onRefresh();
    } catch (err) {
      toast({ title: "Remove failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const handleStartEdit = (post: ForumPostRecord) => {
    setEditingId(post.id);
    setEditContent(post.content);
    setEditTitle(post.title || "");
  };

  const handleSaveEdit = async (post: ForumPostRecord) => {
    if (!editContent.trim()) return;
    setSaving(true);
    try {
      const update: Database["public"]["Tables"]["forum_posts"]["Update"] = { content: editContent.trim() };
      if (!post.parentId && editTitle.trim()) update.title = editTitle.trim();

      const { error } = await supabase
        .from("forum_posts")
        .update(update)
        .eq("id", post.id);
      if (error) throw error;
      toast({ title: "Post updated" });
      setEditingId(null);
      onRefresh();
    } catch (err) {
      toast({ title: "Update failed", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const topLevelPosts = posts.filter((p) => !p.parentId);
  const repliesByParent = new Map<string, ForumPostRecord[]>();
  for (const p of posts) {
    if (!p.parentId) continue;
    if (!repliesByParent.has(p.parentId)) repliesByParent.set(p.parentId, []);
    repliesByParent.get(p.parentId)!.push(p);
  }

  const pendingFlagPostIds = new Set(flags.filter((f) => f.status === "pending").map((f) => f.postId));
  const flaggedTopLevelIds = new Set(
    topLevelPosts
      .filter((p) => pendingFlagPostIds.has(p.id) || (repliesByParent.get(p.id) || []).some((r) => pendingFlagPostIds.has(r.id)))
      .map((p) => p.id)
  );
  const displayPosts = view === "flagged" ? topLevelPosts.filter((p) => flaggedTopLevelIds.has(p.id)) : topLevelPosts;

  if (topLevelPosts.length === 0 && moderationLog.length === 0) {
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

  const renderEditForm = (post: ForumPostRecord) => (
    <div className="pl-7 space-y-2">
      {!post.parentId && (
        <input
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          className="w-full text-sm font-semibold border border-[#C2E0EA] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
          placeholder="Post title"
        />
      )}
      <textarea
        value={editContent}
        onChange={(e) => setEditContent(e.target.value)}
        rows={6}
        className="w-full text-sm border border-[#C2E0EA] rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
      />
      <div className="flex gap-2 justify-end">
        <button
          type="button"
          onClick={() => setEditingId(null)}
          className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1.5 border border-gray-200 rounded-lg"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => handleSaveEdit(post)}
          disabled={saving || !editContent.trim()}
          className="text-xs bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-3 py-1.5 rounded-lg disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );

  const renderFlagsFor = (postId: string) =>
    flags.filter((f) => f.postId === postId && f.status === "pending").map((flag) => (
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
    ));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {([["all", "All posts"], ["flagged", `Flagged (${flaggedTopLevelIds.size})`]] as const).map(([value, label]) => (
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
          {displayPosts.map((post) => {
            const replies = repliesByParent.get(post.id) || [];
            return (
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
                      {post.authorBanned && post.authorBanReason && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          <span className="text-gray-300">Ban note:</span> {post.authorBanReason}
                        </p>
                      )}
                      {post.authorId && (banCountByUser[post.authorId] || 0) > 1 && (
                        <p className="text-xs text-amber-600 flex items-center gap-1 mt-0.5">
                          <AlertTriangle size={10} />
                          {banCountByUser[post.authorId]}× previous ban{banCountByUser[post.authorId] !== 1 ? "s" : ""}
                        </p>
                      )}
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
                      onClick={() => handleStartEdit(post)}
                      title="Edit post content"
                      className="p-1.5 rounded-lg hover:bg-[#EEF5F8] transition-colors group"
                    >
                      <Pencil size={13} className="text-gray-300 group-hover:text-[#4A90A4] transition-colors" />
                    </button>
                    <button
                      type="button"
                      onClick={() => post.authorId && initiateBan(post.authorId, post.authorName, !post.authorBanned)}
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
                      title="Delete post and all replies"
                      className="p-1.5 rounded-lg hover:bg-red-50 transition-colors group"
                    >
                      <Trash2 size={13} className="text-gray-300 group-hover:text-red-500 transition-colors" />
                    </button>
                  </div>
                </div>

                {editingId === post.id ? renderEditForm(post) : (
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
                )}

                {renderFlagsFor(post.id)}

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

                {/* Replies */}
                {replies.length > 0 && (
                  <div className="pl-7 mt-4 space-y-3 border-t border-gray-50 pt-3">
                    {replies.map((reply) => (
                      <div key={reply.id} className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-500">
                            <span className="font-medium text-gray-700">{reply.authorName || "Unknown artist"}</span>
                            {reply.authorBanned && (
                              <span className="ml-1.5 text-amber-600 font-medium">· Banned</span>
                            )}
                            {" · "}
                            {new Date(reply.createdAt).toLocaleDateString("en-US", {
                              month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
                            })}
                          </p>
                          {reply.authorBanned && reply.authorBanReason && (
                            <p className="text-xs text-gray-400 mt-0.5">
                              <span className="text-gray-300">Ban note:</span> {reply.authorBanReason}
                            </p>
                          )}
                          {editingId === reply.id ? renderEditForm(reply) : reply.isRemoved ? (
                            <>
                              <p className="text-xs text-gray-400 italic mt-1">
                                This reply was removed by Artyssn moderation.
                              </p>
                              {reply.removedReason && (
                                <p className="text-xs text-gray-400 mt-1 flex items-start gap-1">
                                  <span className="text-gray-300 flex-shrink-0">Note:</span>
                                  {reply.removedReason}
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-sm text-gray-600 leading-relaxed mt-1">{reply.content}</p>
                          )}
                          {renderFlagsFor(reply.id)}
                        </div>

                        {editingId !== reply.id && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(reply)}
                              title="Edit reply content"
                              className="p-1.5 rounded-lg hover:bg-[#EEF5F8] transition-colors group"
                            >
                              <Pencil size={12} className="text-gray-300 group-hover:text-[#4A90A4] transition-colors" />
                            </button>
                            <button
                              type="button"
                              onClick={() => reply.authorId && initiateBan(reply.authorId, reply.authorName, !reply.authorBanned)}
                              disabled={!reply.authorId || banningId === reply.authorId}
                              title={reply.authorBanned ? "Unban from forum" : "Ban from forum"}
                              className="p-1.5 rounded-lg hover:bg-amber-50 transition-colors group"
                            >
                              {reply.authorBanned
                                ? <UserCheck size={12} className="text-amber-500" />
                                : <UserX size={12} className="text-gray-300 group-hover:text-amber-500 transition-colors" />
                              }
                            </button>
                            <button
                              type="button"
                              onClick={() => initiateRemoval(reply)}
                              disabled={deletingId === reply.id || reply.isRemoved}
                              title={reply.isRemoved ? "Already removed" : "Remove reply"}
                              className="p-1.5 rounded-lg hover:bg-amber-50 transition-colors group"
                            >
                              <MinusCircle size={12} className={`transition-colors ${
                                reply.isRemoved ? "text-amber-300" : "text-gray-300 group-hover:text-amber-500"
                              }`} />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Moderation History */}
      <div>
        <button
          type="button"
          onClick={() => setLogOpen(!logOpen)}
          className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors mb-3"
        >
          <ChevronDown size={14} className={`transition-transform ${logOpen ? "rotate-180" : ""}`} />
          Moderation History
          <span className="text-xs text-gray-400 font-normal">({moderationLog.length} actions)</span>
        </button>

        {logOpen && (
          <div className="space-y-3">
            <div className="flex gap-2">
              {([["activity", "Activity Log"], ["banned", `Banned Users (${banHistoryByUser.length})`]] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setHistoryView(value)}
                  className={`text-sm px-3 py-1.5 rounded-lg transition-colors ${
                    historyView === value
                      ? "bg-[#2C3E4C] text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {historyView === "activity" ? (
                moderationLog.length === 0 ? (
                  <p className="text-center text-gray-400 text-sm py-8">No moderation actions recorded yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {([["Action", "action"], ["Artist", "artist"], ["Note", null], ["When", "when"]] as const).map(([label, field]) => (
                          <th
                            key={label}
                            onClick={field ? () => toggleLogSort(field) : undefined}
                            className={`text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider ${field ? "cursor-pointer hover:text-gray-800 select-none" : ""}`}
                          >
                            {field ? (
                              <span className="inline-flex items-center gap-1">
                                {label}
                                {logSort.field === field
                                  ? logSort.dir === "asc"
                                    ? <ArrowUp className="h-3 w-3 text-[#4A90A4]" />
                                    : <ArrowDown className="h-3 w-3 text-[#4A90A4]" />
                                  : <ChevronsUpDown className="h-3 w-3 text-gray-300" />
                                }
                              </span>
                            ) : label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {sortedModerationLog.map((entry) => (
                        <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full ${
                              entry.action === "ban"
                                ? "bg-red-50 text-red-700"
                                : entry.action === "unban"
                                ? "bg-emerald-50 text-emerald-700"
                                : entry.action === "reply_removed"
                                ? "bg-amber-50 text-amber-700"
                                : entry.action === "post_deleted"
                                ? "bg-red-50 text-red-700"
                                : "bg-gray-100 text-gray-600"
                            }`}>
                              {ACTION_LABELS[entry.action] || entry.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-700">
                            {entry.targetUserName || "—"}
                            {entry.targetPostPreview && (
                              <p className="text-xs text-gray-400 truncate max-w-[200px] mt-0.5">
                                "{entry.targetPostPreview}"
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs max-w-[200px]">
                            {entry.note || <span className="text-gray-300 italic">No note</span>}
                          </td>
                          <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                            {new Date(entry.createdAt).toLocaleDateString("en-US", {
                              month: "short", day: "numeric",
                              hour: "numeric", minute: "2-digit",
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : banHistoryByUser.length === 0 ? (
                <p className="text-center text-gray-400 text-sm py-8">No artists have ever been banned.</p>
              ) : (
                <div className="divide-y divide-gray-50">
                  {banHistoryByUser.map((u) => {
                    const expanded = expandedUserId === u.userId;
                    return (
                      <div key={u.userId}>
                        <button
                          type="button"
                          onClick={() => setExpandedUserId(expanded ? null : u.userId)}
                          className="w-full flex items-center justify-between gap-4 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ChevronDown size={13} className={`text-gray-400 flex-shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
                            <span className="text-sm font-medium text-gray-800 truncate">{u.name || "Unknown artist"}</span>
                            <span className={`flex-shrink-0 inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full ${
                              u.currentlyBanned ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
                            }`}>
                              {u.currentlyBanned ? "Currently banned" : "Not banned"}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <span className="text-xs text-gray-500">
                              {u.banCount}× banned
                            </span>
                            {u.currentlyBanned && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  initiateBan(u.userId, u.name, false);
                                }}
                                className="text-xs text-[#4A90A4] hover:underline"
                              >
                                Restore access
                              </button>
                            )}
                          </div>
                        </button>

                        {expanded && (
                          <div className="px-4 pb-3 pl-9 space-y-2">
                            {u.events.map((entry) => (
                              <div key={entry.id} className="flex items-start gap-2 text-xs">
                                <span className={`flex-shrink-0 inline-flex items-center px-2 py-0.5 rounded-full font-medium ${
                                  entry.action === "ban" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
                                }`}>
                                  {ACTION_LABELS[entry.action]}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-gray-500">
                                    {new Date(entry.createdAt).toLocaleDateString("en-US", {
                                      month: "short", day: "numeric", year: "numeric",
                                      hour: "numeric", minute: "2-digit",
                                    })}
                                  </p>
                                  <p className="text-gray-600 mt-0.5">
                                    {entry.note || <span className="text-gray-300 italic">No note</span>}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Forum ban note modal */}
      {pendingBan && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-gray-800">
                {pendingBan.ban
                  ? `Ban ${pendingBan.authorName || "this artist"} from the forum`
                  : `Restore forum access for ${pendingBan.authorName || "this artist"}`
                }
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                {pendingBan.ban
                  ? "This artist will not be able to post or reply. Add an internal note explaining why."
                  : "This will allow the artist to post and reply again."
                }
              </p>
            </div>

            {pendingBan.ban && (
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">
                  Reason <span className="text-gray-400">(internal — never shown to artist)</span>
                </label>
                <textarea
                  value={banNote}
                  onChange={(e) => setBanNote(e.target.value)}
                  placeholder="e.g. Repeated self-promotion after warning. Third violation of community guidelines."
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
                  rows={3}
                  autoFocus
                />
              </div>
            )}

            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setPendingBan(null)}
                className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2 border border-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBan}
                disabled={!!banningId}
                className={`text-sm text-white px-4 py-2 rounded-lg disabled:opacity-50 ${
                  pendingBan.ban
                    ? "bg-amber-500 hover:bg-amber-600"
                    : "bg-emerald-500 hover:bg-emerald-600"
                }`}
              >
                {banningId
                  ? "Saving…"
                  : pendingBan.ban
                  ? "Ban from forum"
                  : "Restore access"
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reply removal note modal */}
      {pendingRemoval && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-gray-800">Remove this reply</h3>
              <p className="text-sm text-gray-500 mt-1 line-clamp-2 italic">
                "{pendingRemoval.post.content}"
              </p>
              <p className="text-xs text-gray-400 mt-2">
                The reply will be replaced with "Removed by Artyssn moderation." The thread structure stays intact.
              </p>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1.5">
                Reason <span className="text-gray-400">(internal — never shown to artists)</span>
              </label>
              <textarea
                value={removalNote}
                onChange={(e) => setRemovalNote(e.target.value)}
                placeholder="e.g. Contained off-platform solicitation. Warned author via message."
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
                rows={3}
                autoFocus
              />
            </div>

            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setPendingRemoval(null)}
                className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2 border border-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoval}
                disabled={!!deletingId}
                className="text-sm bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg disabled:opacity-50"
              >
                {deletingId ? "Removing…" : "Remove reply"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminForumTab;
