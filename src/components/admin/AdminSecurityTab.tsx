import { useEffect, useRef, useState } from "react";
import { Search, ShieldCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabaseClient";
import AdminMfaResetDialog from "@/components/admin/AdminMfaResetDialog";

type DirectoryUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
};

const AdminSecurityTab = () => {
  const [email, setEmail] = useState("");
  const [lookupEmail, setLookupEmail] = useState<string | null>(null);
  const [directory, setDirectory] = useState<DirectoryUser[] | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("admin-list-users", {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      if (!error && !data?.error) setDirectory(data.users as DirectoryUser[]);
    })();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const query = email.trim().toLowerCase();
  const matches = query.length > 0 && directory
    ? directory.filter((u) =>
        u.email.toLowerCase().includes(query) || u.fullName?.toLowerCase().includes(query)
      ).slice(0, 8)
    : [];

  const handleLookup = (targetEmail?: string) => {
    const trimmed = (targetEmail ?? email).trim();
    if (!trimmed) return;
    setEmail(trimmed);
    setLookupEmail(trimmed);
    setShowSuggestions(false);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6 max-w-lg">
      <h2 className="text-base font-semibold text-gray-800 flex items-center gap-1.5">
        <ShieldCheck className="h-4 w-4 text-[#4A90A4]" /> Account security lookup
      </h2>
      <p className="text-sm text-gray-500 mt-1 mb-4">
        Look up any account by email to check its two-factor authentication status,
        and reset it if the user can't reach the self-service recovery flow (e.g. they've
        also lost access to their password).
      </p>

      <div ref={containerRef} className="relative flex gap-2">
        <div className="flex-1 relative">
          <Input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setShowSuggestions(true); }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={(e) => { if (e.key === "Enter") handleLookup(); }}
            placeholder="user@example.com"
          />
          {showSuggestions && matches.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white rounded-lg border border-gray-200 shadow-lg overflow-hidden">
              {matches.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleLookup(u.email)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
                >
                  <User className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm text-gray-800 truncate">{u.email}</p>
                    <p className="text-xs text-gray-400 truncate">
                      {u.fullName || "—"} · {u.role}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        <Button onClick={() => handleLookup()} disabled={!email.trim()}>
          <Search className="h-4 w-4 mr-1.5" /> Look up
        </Button>
      </div>

      {lookupEmail && (
        <AdminMfaResetDialog
          email={lookupEmail}
          onClose={() => setLookupEmail(null)}
          onSuccess={() => setLookupEmail(null)}
        />
      )}
    </div>
  );
};

export default AdminSecurityTab;
