import { useEffect, useState } from "react";
import { Mail, AlertTriangle, ExternalLink, Circle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { formatDate } from "@/lib/dateUtils";

type InboxEntry = {
  id: string;
  type: "contact_form" | "dispute";
  subject: string;
  from_name: string | null;
  from_email: string | null;
  body: string | null;
  metadata: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
};

const TYPE_LABELS: Record<InboxEntry["type"], { label: string; cls: string; icon: typeof Mail }> = {
  contact_form: { label: "Contact Form", cls: "bg-[#EEF5F8] text-[#4A90A4] border-[#C2E0EA]", icon: Mail },
  dispute:      { label: "Dispute",      cls: "bg-red-50 text-red-700 border-red-200",       icon: AlertTriangle },
};

const AdminInboxTab = () => {
  const [entries, setEntries] = useState<InboxEntry[] | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | InboxEntry["type"]>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchEntries = async () => {
    const { data, error } = await supabase
      .from("admin_inbox")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) console.error("fetchEntries error:", error);
    setEntries((data as InboxEntry[]) ?? []);
  };

  useEffect(() => { fetchEntries(); }, []);

  const handleExpand = async (entry: InboxEntry) => {
    const opening = expandedId !== entry.id;
    setExpandedId(opening ? entry.id : null);
    if (opening && !entry.is_read) {
      const { error } = await supabase.from("admin_inbox").update({ is_read: true }).eq("id", entry.id);
      if (!error) setEntries((prev) => prev?.map((e) => (e.id === entry.id ? { ...e, is_read: true } : e)) ?? null);
    }
  };

  const displayed = (entries ?? []).filter((e) => typeFilter === "all" || e.type === typeFilter);
  const unreadCount = (entries ?? []).filter((e) => !e.is_read).length;

  if (entries === null) {
    return <p className="text-center text-gray-500 text-sm py-16">Loading…</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {([
          ["all", `All (${entries.length})`],
          ["contact_form", "Contact Form"],
          ["dispute", "Dispute"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTypeFilter(value)}
            className={`text-sm px-3 py-1.5 rounded-lg transition-colors ${
              typeFilter === value ? "bg-[#2C3E4C] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {label}
          </button>
        ))}
        {unreadCount > 0 && (
          <span className="text-xs text-gray-500 ml-1">{unreadCount} unread</span>
        )}
      </div>

      {displayed.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-gray-100">
          <p className="text-sm text-gray-500">Nothing here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {displayed.map((entry) => {
            const { label, cls, icon: Icon } = TYPE_LABELS[entry.type];
            const expanded = expandedId === entry.id;
            const dashboardUrl = entry.metadata?.dashboardUrl as string | undefined;
            return (
              <div key={entry.id} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleExpand(entry)}
                  className="w-full flex items-start gap-3 p-4 hover:bg-gray-50 transition-colors text-left"
                >
                  {!entry.is_read && <Circle className="h-2 w-2 mt-1.5 fill-[#4A90A4] text-[#4A90A4] flex-shrink-0" />}
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium flex-shrink-0 mt-0.5 ${cls}`}>
                    <Icon className="h-3 w-3" /> {label}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm truncate ${entry.is_read ? "text-gray-600" : "font-semibold text-gray-800"}`}>
                      {entry.subject}
                    </p>
                    {entry.from_name && (
                      <p className="text-xs text-gray-400 mt-0.5">
                        {entry.from_name}{entry.from_email ? ` · ${entry.from_email}` : ""}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-gray-400 flex-shrink-0">{formatDate(entry.created_at)}</span>
                </button>

                {expanded && (
                  <div className="border-t border-gray-100 bg-gray-50 p-4 space-y-2">
                    {entry.body && (
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">{entry.body}</p>
                    )}
                    {dashboardUrl && (
                      <a
                        href={dashboardUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#4A90A4] hover:underline"
                      >
                        View in Stripe Dashboard <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminInboxTab;
