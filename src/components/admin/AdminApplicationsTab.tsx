import { useState, useEffect } from "react";
import { ArtistApplication } from "@/hooks/useAdminData";
import { Button } from "@/components/ui/button";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Loader2, MessageCircle } from "lucide-react";
import { safeExternalUrl } from "@/lib/safeUrl";

const STATUS_BADGE: Record<ArtistApplication["status"], string> = {
  pending:        "bg-amber-50 text-amber-700",
  info_requested: "bg-blue-50 text-blue-700",
  approved:       "bg-emerald-50 text-emerald-700",
  declined:       "bg-red-50 text-red-600",
};

const STATUS_LABEL: Record<ArtistApplication["status"], string> = {
  pending:        "pending",
  info_requested: "info requested",
  approved:       "approved",
  declined:       "declined",
};

const formatDate = (iso: string) => new Date(iso).toLocaleDateString();

// Both branches here are applicant-supplied — validated (http/https only)
// through safeExternalUrl before ever being used as an href, same as
// otherUrl below.
const instagramHref = (value: string) =>
  safeExternalUrl(value.startsWith("http") ? value : `https://instagram.com/${value.replace(/^@/, "")}`);

type Props = {
  applications: ArtistApplication[];
  loading: boolean;
  processingId: string | null;
  fetchApplications: () => void;
  onApprove: (id: string, notes: string) => Promise<void>;
  onDecline: (id: string, notes: string) => Promise<void>;
  onRequestInfo: (id: string, question: string, notes: string) => Promise<void>;
};

const AdminApplicationsTab = ({ applications, loading, processingId, fetchApplications, onApprove, onDecline, onRequestInfo }: Props) => {
  const [showAll, setShowAll] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [infoRequestId, setInfoRequestId] = useState<string | null>(null);
  const [infoRequestQuestion, setInfoRequestQuestion] = useState("");

  useEffect(() => {
    if (applications.length === 0) fetchApplications();
  }, []);

  const pending = applications.filter(
    (a) => a.status === "pending" || a.status === "info_requested"
  );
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
                    {STATUS_LABEL[app.status]}
                  </span>
                </div>
              </div>

              {/* Craft */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Craft</p>
                  <p className="text-sm text-gray-700">{app.craftType}</p>
                </div>
                {safeExternalUrl(app.websiteUrl) && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Website</p>
                    <a href={safeExternalUrl(app.websiteUrl)!} target="_blank" rel="noopener noreferrer"
                      className="text-sm text-[#4A90A4] hover:underline truncate block">
                      {app.websiteUrl!.replace(/^https?:\/\//, "")}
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

              {/* Social links — javascript:/data:/etc URLs never render here,
                  even if the applicant submitted one; see safeExternalUrl. */}
              {(() => {
                const instagramSafeHref = app.instagramUrl ? instagramHref(app.instagramUrl) : null;
                const otherSafeHref = safeExternalUrl(app.otherUrl);
                if (!instagramSafeHref && !otherSafeHref) return null;
                return (
                  <div className="flex gap-4 text-sm">
                    {instagramSafeHref && (
                      <a href={instagramSafeHref}
                        target="_blank" rel="noopener noreferrer"
                        className="text-[#4A90A4] hover:underline flex items-center gap-1">
                        Instagram ↗
                      </a>
                    )}
                    {otherSafeHref && (
                      <a href={otherSafeHref} target="_blank" rel="noopener noreferrer"
                        className="text-[#4A90A4] hover:underline flex items-center gap-1">
                        Portfolio/Other ↗
                      </a>
                    )}
                  </div>
                );
              })()}

              {(app.infoRequestHistory.length > 0 || app.infoRequestQuestion) && (
                <div className="space-y-2">
                  {app.infoRequestHistory.length > 0 && (
                    <details className="group">
                      <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-700 select-none">
                        {app.infoRequestHistory.length} earlier question{app.infoRequestHistory.length !== 1 ? "s" : ""} — click to expand
                      </summary>
                      <div className="space-y-2 mt-2">
                        {app.infoRequestHistory.map((round, i) => (
                          <div key={i} className="pl-3 border-l-2 border-gray-200 space-y-1.5">
                            <div>
                              <p className="text-xs font-semibold text-gray-600">Q: {round.question}</p>
                              {round.askedAt && (
                                <p className="text-xs text-gray-400">Sent {formatDate(round.askedAt)}</p>
                              )}
                            </div>
                            {round.reply ? (
                              <div>
                                <p className="text-xs text-gray-600 whitespace-pre-wrap">A: {round.reply}</p>
                                {round.repliedAt && (
                                  <p className="text-xs text-gray-400">Replied {formatDate(round.repliedAt)}</p>
                                )}
                              </div>
                            ) : (
                              <p className="text-xs text-gray-400 italic">Never answered</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}

                  {app.infoRequestQuestion && (
                    <div className="flex items-start gap-2.5 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <MessageCircle size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-blue-800 mb-0.5">More information requested</p>
                        <p className="text-xs text-blue-700 leading-relaxed">"{app.infoRequestQuestion}"</p>
                        {app.infoRequestedAt && (
                          <p className="text-xs text-blue-400 mt-1">
                            Sent {formatDate(app.infoRequestedAt)}
                            {!app.applicantReply && " — awaiting their reply"}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {app.applicantReply && (
                    <div className="flex items-start gap-2.5 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <MessageCircle size={14} className="text-emerald-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-emerald-800 mb-0.5">Their reply</p>
                        <p className="text-xs text-emerald-700 leading-relaxed whitespace-pre-wrap">{app.applicantReply}</p>
                        {app.applicantRepliedAt && (
                          <p className="text-xs text-emerald-400 mt-1">
                            Replied {formatDate(app.applicantRepliedAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {app.status === "pending" || app.status === "info_requested" ? (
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
                      onClick={() => { setInfoRequestId(app.id); setInfoRequestQuestion(""); }}
                      disabled={processingId === app.id}
                      className="flex-1 border-blue-200 text-blue-600 hover:bg-blue-50"
                    >
                      {app.status === "info_requested" ? "Ask another question" : "Ask a question"}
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

      {infoRequestId && (() => {
        const app = applications.find(a => a.id === infoRequestId);
        if (!app) return null;
        return (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-gray-800">
                  {app.infoRequestQuestion ? "Ask another question" : "Request more information"}
                </h3>
                <p className="text-xs text-gray-500 mt-1">from {app.fullName} ({app.email})</p>
              </div>
              {app.infoRequestQuestion && !app.applicantReply && (
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  They haven't answered the current question yet. Sending a new one moves it to "earlier questions" and replaces the active one.
                </p>
              )}
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Your question</label>
                <textarea
                  value={infoRequestQuestion}
                  onChange={e => setInfoRequestQuestion(e.target.value)}
                  placeholder="e.g. Could you share a few more photos of your finished pieces?"
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
                  rows={4}
                  autoFocus
                />
                <p className="text-xs text-gray-400 mt-1">
                  Sent by email with a reply link — their answer appears here automatically.
                </p>
              </div>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setInfoRequestId(null)}
                  className="text-sm text-gray-500 px-4 py-2 border border-gray-200 rounded-lg">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!infoRequestQuestion.trim() || processingId === infoRequestId}
                  onClick={async () => {
                    if (!infoRequestQuestion.trim()) return;
                    await onRequestInfo(infoRequestId, infoRequestQuestion, notes[infoRequestId] || "");
                    setInfoRequestId(null);
                    setInfoRequestQuestion("");
                  }}
                  className="text-sm bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  {processingId === infoRequestId ? "Sending…" : "Send question"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default AdminApplicationsTab;
