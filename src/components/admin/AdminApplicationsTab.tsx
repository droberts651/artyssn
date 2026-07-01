import { useState, useEffect } from "react";
import { ArtistApplication } from "@/hooks/useAdminData";
import { Button } from "@/components/ui/button";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Loader2 } from "lucide-react";

const STATUS_BADGE: Record<ArtistApplication["status"], string> = {
  pending:  "bg-amber-50 text-amber-700",
  approved: "bg-emerald-50 text-emerald-700",
  declined: "bg-red-50 text-red-600",
};

const formatDate = (iso: string) => new Date(iso).toLocaleDateString();

const instagramHref = (value: string) =>
  value.startsWith("http") ? value : `https://instagram.com/${value.replace(/^@/, "")}`;

type Props = {
  applications: ArtistApplication[];
  loading: boolean;
  processingId: string | null;
  fetchApplications: () => void;
  onApprove: (id: string, notes: string) => Promise<void>;
  onDecline: (id: string, notes: string) => Promise<void>;
};

const AdminApplicationsTab = ({ applications, loading, processingId, fetchApplications, onApprove, onDecline }: Props) => {
  const [showAll, setShowAll] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (applications.length === 0) fetchApplications();
  }, []);

  const pending = applications.filter((a) => a.status === "pending");
  const visible = showAll ? applications : pending;

  const handleDecline = (app: ArtistApplication) => {
    if (!confirm(`Decline ${app.fullName}'s application? This will send them a decline email.`)) return;
    onDecline(app.id, notes[app.id] || "");
  };

  if (loading && applications.length === 0) {
    return (
      <div className="flex justify-center items-center py-24">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Artist Applications</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {pending.length} pending review{pending.length === 1 ? "" : "s"}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowAll((s) => !s)}
        >
          {showAll ? "Show pending only" : "Show all applications"}
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="text-center py-16 text-gray-400 bg-white rounded-xl border border-gray-100">
          <p className="text-sm">{showAll ? "No applications yet" : "No pending applications"}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((app) => (
            <div key={app.id} className="bg-white rounded-xl border border-gray-100 p-5 space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-gray-800">{app.fullName}</p>
                  <p className="text-sm text-gray-500">{app.email}</p>
                  {app.location && <p className="text-xs text-gray-400">{app.location}</p>}
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-400">{formatDate(app.createdAt)}</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_BADGE[app.status]}`}>
                    {app.status}
                  </span>
                </div>
              </div>

              {/* Craft */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Craft</p>
                  <p className="text-sm text-gray-700">{app.craftType}</p>
                </div>
                {app.websiteUrl && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Website</p>
                    <a href={app.websiteUrl} target="_blank" rel="noopener noreferrer"
                      className="text-sm text-[#4A90A4] hover:underline truncate block">
                      {app.websiteUrl.replace(/^https?:\/\//, "")}
                    </a>
                  </div>
                )}
              </div>

              {/* Summaries */}
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">What they make</p>
                <p className="text-sm text-gray-700 leading-relaxed">{app.craftSummary}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Their process</p>
                <p className="text-sm text-gray-700 leading-relaxed">{app.processDescription}</p>
              </div>

              {/* Photos */}
              {app.photoUrls.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Work photos</p>
                  <div className="flex gap-2 flex-wrap">
                    {app.photoUrls.map((url, i) => (
                      <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                        <img src={url} alt={`Work ${i + 1}`}
                          className="w-20 h-20 object-cover rounded-lg border border-gray-100 hover:opacity-80 transition-opacity" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Social links */}
              {(app.instagramUrl || app.otherUrl) && (
                <div className="flex gap-4 text-sm">
                  {app.instagramUrl && (
                    <a href={instagramHref(app.instagramUrl)}
                      target="_blank" rel="noopener noreferrer"
                      className="text-[#4A90A4] hover:underline flex items-center gap-1">
                      Instagram ↗
                    </a>
                  )}
                  {app.otherUrl && (
                    <a href={app.otherUrl} target="_blank" rel="noopener noreferrer"
                      className="text-[#4A90A4] hover:underline flex items-center gap-1">
                      Portfolio/Other ↗
                    </a>
                  )}
                </div>
              )}

              {app.status === "pending" ? (
                <>
                  <textarea
                    value={notes[app.id] || ""}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [app.id]: e.target.value }))}
                    placeholder="Internal notes (never shown to applicant)..."
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-700 placeholder:text-gray-300 resize-none"
                    rows={2}
                  />

                  <div className="flex gap-2 pt-1">
                    <Button
                      type="button"
                      onClick={() => onApprove(app.id, notes[app.id] || "")}
                      disabled={processingId === app.id}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white"
                    >
                      {processingId === app.id ? <Loader2 size={14} className="animate-spin" /> : "✓ Approve & Send Invite"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleDecline(app)}
                      disabled={processingId === app.id}
                      className="flex-1 border-red-200 text-red-600 hover:bg-red-50"
                    >
                      Decline
                    </Button>
                  </div>
                </>
              ) : app.adminNotes ? (
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Internal notes</p>
                  <p className="text-sm text-gray-500">{app.adminNotes}</p>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminApplicationsTab;
