import { useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AdminMfaResetDialog from "@/components/admin/AdminMfaResetDialog";

const AdminSecurityTab = () => {
  const [email, setEmail] = useState("");
  const [lookupEmail, setLookupEmail] = useState<string | null>(null);

  const handleLookup = () => {
    const trimmed = email.trim();
    if (!trimmed) return;
    setLookupEmail(trimmed);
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

      <div className="flex gap-2">
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleLookup(); }}
          placeholder="user@example.com"
          className="flex-1"
        />
        <Button onClick={handleLookup} disabled={!email.trim()}>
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
