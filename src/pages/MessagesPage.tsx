import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { Loader2, Send, MessageCircle } from "lucide-react";

type Conversation = {
  id: string;
  artist_id: string;
  last_message: string | null;
  last_message_at: string;
  artist: {
    full_name: string | null;
    avatar_url: string | null;
    artist_accounts: { store_name: string | null }[] | null;
  } | null;
};

type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

const MessagesPage = () => {
  const { user } = useAuthStore();
  const [searchParams] = useSearchParams();
  const toArtistId = searchParams.get("to");

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoadingConvs, setIsLoadingConvs] = useState(true);
  const [isLoadingMsgs, setIsLoadingMsgs] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchConversations = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("conversations")
      .select(`id, artist_id, last_message, last_message_at, artist:artist_id (full_name, avatar_url, artist_accounts(store_name))`)
      .eq("customer_id", user.id)
      .order("last_message_at", { ascending: false });
    setConversations((data as any) || []);
    setIsLoadingConvs(false);
  };

  const openOrCreate = async (artistId: string) => {
    if (!user) return;
    const { data: existing } = await supabase
      .from("conversations")
      .select("id")
      .eq("customer_id", user.id)
      .eq("artist_id", artistId)
      .maybeSingle();

    if (existing) {
      setActiveConvId(existing.id);
    } else {
      const { data: created, error } = await supabase
        .from("conversations")
        .insert({ customer_id: user.id, artist_id: artistId })
        .select()
        .single();
      if (error) {
        toast({ title: "Couldn't start conversation", description: error.message, variant: "destructive" });
        return;
      }
      await fetchConversations();
      setActiveConvId(created.id);
    }
  };

  useEffect(() => { fetchConversations(); }, [user]);

  useEffect(() => {
    if (toArtistId && !isLoadingConvs) openOrCreate(toArtistId);
  }, [toArtistId, isLoadingConvs]);

  const fetchMessages = async (convId: string) => {
    setIsLoadingMsgs(true);
    const { data } = await supabase
      .from("messages")
      .select("id, sender_id, body, created_at")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true });
    setMessages((data as Message[]) || []);
    setIsLoadingMsgs(false);
    await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("conversation_id", convId)
      .neq("sender_id", user!.id)
      .is("read_at", null);
  };

  useEffect(() => {
    if (!activeConvId) return;
    fetchMessages(activeConvId);
    const channel = supabase
      .channel(`messages:${activeConvId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${activeConvId}` },
        (payload) => setMessages((prev) => [...prev, payload.new as Message])
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!newMessage.trim() || !activeConvId || !user) return;
    setIsSending(true);
    const body = newMessage.trim();
    setNewMessage("");
    const { error } = await supabase.from("messages").insert({ conversation_id: activeConvId, sender_id: user.id, body });
    if (error) {
      toast({ title: "Failed to send", variant: "destructive" });
      setNewMessage(body);
    } else {
      await supabase.from("conversations").update({ last_message: body, last_message_at: new Date().toISOString() }).eq("id", activeConvId);
      fetchConversations();
    }
    setIsSending(false);
  };

  const getInitials = (name: string | null) => {
    if (!name) return "A";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    if (date.toDateString() === now.toDateString())
      return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const activeConv = conversations.find((c) => c.id === activeConvId);
  const artistName = activeConv?.artist
    ? (activeConv.artist.artist_accounts?.[0]?.store_name || activeConv.artist.full_name || "Artist")
    : "Artist";

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-8">
        <div className="container-custom max-w-5xl">
          <h1 className="text-2xl font-bold text-[#4A90A4] mb-6">Messages</h1>

          <div className="bg-white rounded-lg shadow-sm overflow-hidden flex" style={{ height: "600px" }}>

            {/* Conversation list */}
            <div className="w-72 border-r border-gray-100 flex flex-col flex-shrink-0">
              <div className="p-4 border-b border-gray-100">
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Conversations</p>
              </div>
              <div className="flex-1 overflow-y-auto">
                {isLoadingConvs ? (
                  <div className="flex justify-center py-8"><Loader2 size={24} className="animate-spin text-[#4A90A4]" /></div>
                ) : conversations.length === 0 ? (
                  <div className="p-6 text-center text-gray-400 text-sm">
                    <MessageCircle size={32} className="mx-auto mb-2 text-gray-300" />
                    No conversations yet
                  </div>
                ) : conversations.map((conv) => {
                  const name = (conv.artist?.artist_accounts as any)?.[0]?.store_name || conv.artist?.full_name || "Artist";
                  const isActive = conv.id === activeConvId;
                  return (
                    <button key={conv.id} onClick={() => setActiveConvId(conv.id)}
                      className={`w-full text-left p-4 flex items-start gap-3 border-b border-gray-50 hover:bg-gray-50 transition-colors ${isActive ? "bg-[#EEF5F8]" : ""}`}
                    >
                      <div className="w-10 h-10 rounded-full bg-[#4A90A4] flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {conv.artist?.avatar_url
                          ? <img src={conv.artist.avatar_url} alt={name} className="w-full h-full object-cover" />
                          : <span className="text-white text-sm font-medium">{getInitials(name)}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{name}</p>
                        {conv.last_message && <p className="text-xs text-gray-400 truncate mt-0.5">{conv.last_message}</p>}
                        <p className="text-xs text-gray-300 mt-0.5">{formatTime(conv.last_message_at)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Thread panel */}
            {activeConvId ? (
              <div className="flex-1 flex flex-col min-w-0">
                <div className="p-4 border-b border-gray-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#4A90A4] flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {activeConv?.artist?.avatar_url
                      ? <img src={activeConv.artist.avatar_url} className="w-full h-full object-cover" />
                      : <span className="text-white text-sm font-medium">{getInitials(artistName)}</span>}
                  </div>
                  <p className="font-semibold text-gray-800">{artistName}</p>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {isLoadingMsgs ? (
                    <div className="flex justify-center py-8"><Loader2 size={24} className="animate-spin text-[#4A90A4]" /></div>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-gray-400 text-sm py-8">No messages yet. Say hello!</p>
                  ) : messages.map((msg) => {
                    const isOwn = msg.sender_id === user?.id;
                    return (
                      <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl text-sm ${isOwn ? "bg-[#4A90A4] text-white rounded-br-sm" : "bg-gray-100 text-gray-800 rounded-bl-sm"}`}>
                          <p className="whitespace-pre-wrap">{msg.body}</p>
                          <p className={`text-xs mt-1 ${isOwn ? "text-white/60" : "text-gray-400"}`}>{formatTime(msg.created_at)}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                <div className="p-4 border-t border-gray-100 flex gap-2 items-end">
                  <Textarea
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 min-h-[60px] max-h-32 resize-none"
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                  />
                  <Button onClick={handleSend} disabled={!newMessage.trim() || isSending} className="bg-[#4A90A4] hover:bg-[#62A8BC] h-10 px-3">
                    {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center text-gray-400">
                  <MessageCircle size={48} className="mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">Select a conversation to start messaging</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default MessagesPage;
