import { useState } from "react";
import { AlertCircle, CheckCircle, XCircle } from "lucide-react";
import { formatDate } from "@/lib/dateUtils";
import { ReturnRecord, STATUS_BADGE, fmt } from "@/hooks/useAdminData";

type Props = {
  returns: ReturnRecord[];
  onViewOrder: () => void;
  onApproveClaim: (returnId: string, claimedAmountCents: number) => Promise<void>;
  onDenyClaim: (returnId: string) => Promise<void>;
};

const AdminReturnsTab = ({ returns, onViewOrder, onApproveClaim, onDenyClaim }: Props) => {
  const [processingId, setProcessingId] = useState<string | null>(null);

  const handleApprove = async (r: ReturnRecord) => {
    setProcessingId(r.id);
    await onApproveClaim(r.id, r.claimed_refund_amount_cents ?? 0);
    setProcessingId(null);
  };

  const handleDeny = async (r: ReturnRecord) => {
    setProcessingId(r.id);
    await onDenyClaim(r.id);
    setProcessingId(null);
  };

  const pendingReviewCount = returns.filter((r) => r.status === "pending_review").length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Total Returns",   value: returns.length,                                       color: "text-gray-800" },
          { label: "Pending Review",  value: pendingReviewCount,                                   color: "text-orange-600" },
          { label: "Disputed",        value: returns.filter((r) => r.dispute_flagged).length,      color: "text-red-600" },
          { label: "Carrier Claims",  value: returns.filter((r) => r.carrier_claim_needed).length, color: "text-amber-600" },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
            <p className="text-xs text-gray-600 mb-1">{label}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {returns.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 py-16 text-center text-gray-600 text-sm">No returns yet.</div>
      ) : (
        <div className="space-y-3">
          {returns.map((r) => {
            const isPendingReview = r.status === "pending_review";
            const isProcessing = processingId === r.id;

            return (
              <div key={r.id} className={`bg-white rounded-xl border overflow-hidden ${r.dispute_flagged ? "border-red-200" : isPendingReview ? "border-orange-200" : r.carrier_claim_needed ? "border-amber-200" : "border-gray-100"}`}>
                <div className="px-5 py-4 flex items-start gap-4">
                  <div className="flex flex-col gap-1.5 min-w-[120px]">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE[r.status] ?? STATUS_BADGE.pending}`}>
                      {r.status.replace(/_/g, " ")}
                    </span>
                    {r.dispute_flagged && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        <AlertCircle className="h-3 w-3" /> Disputed
                      </span>
                    )}
                    {r.carrier_claim_needed && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        <AlertCircle className="h-3 w-3" /> Carrier claim
                      </span>
                    )}
                    {r.is_full_refund && !isPendingReview && (
                      <span className="text-xs text-emerald-600 font-medium">Full refund</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-1">
                      <p className="text-sm font-medium text-gray-800">{r.customer_name || "Unknown customer"}</p>
                      <span className="text-xs text-gray-600 whitespace-nowrap">{formatDate(r.created_at)}</span>
                    </div>
                    <p className="text-sm text-gray-600 mb-1">{r.reason}</p>
                    <div className="flex gap-4 text-xs text-gray-500">
                      <span>Label: {fmt(r.label_cost_cents)}</span>
                      {isPendingReview ? (
                        <span className="text-orange-600 font-medium">
                          Claimed: {r.claimed_refund_amount_cents !== null ? fmt(r.claimed_refund_amount_cents) : "—"}
                        </span>
                      ) : (
                        <span>Refund: {r.refund_amount_cents !== null ? fmt(r.refund_amount_cents) : "—"}</span>
                      )}
                    </div>
                    {r.artist_condition && (
                      <p className="text-xs text-gray-600 mt-1">
                        Artist report: <span className="text-gray-700">{r.artist_condition.replace(/_/g, " ")}</span>
                      </p>
                    )}

                    {isPendingReview && (
                      <div className="flex gap-2 mt-3">
                        <button
                          onClick={() => handleApprove(r)}
                          disabled={isProcessing}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors disabled:opacity-50"
                        >
                          <CheckCircle className="h-3.5 w-3.5" />
                          {isProcessing ? "Processing refund…" : `Refund ${r.claimed_refund_amount_cents !== null ? fmt(r.claimed_refund_amount_cents) : ""}`}
                        </button>
                        <button
                          onClick={() => handleDeny(r)}
                          disabled={isProcessing}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {isProcessing ? "Processing…" : "Deny"}
                        </button>
                      </div>
                    )}
                    {r.status === "refunded" && r.stripe_refund_id && (
                      <p className="text-xs text-gray-400 mt-1 font-mono">
                        Stripe refund: {r.stripe_refund_id}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 flex-shrink-0">
                    {r.customer_photo_url && (
                      <a href={r.customer_photo_url} target="_blank" rel="noopener noreferrer">
                        <img src={r.customer_photo_url} alt="Customer photo" loading="lazy" className="w-14 h-14 rounded-lg object-cover border border-gray-200 hover:opacity-80 transition-opacity" />
                      </a>
                    )}
                    {r.artist_condition_photo_url && (
                      <a href={r.artist_condition_photo_url} target="_blank" rel="noopener noreferrer">
                        <img src={r.artist_condition_photo_url} alt="Artist photo" loading="lazy" className="w-14 h-14 rounded-lg object-cover border border-gray-200 hover:opacity-80 transition-opacity" />
                      </a>
                    )}
                  </div>

                  <div className="flex-shrink-0 self-center">
                    <button onClick={onViewOrder} className="text-xs text-[#4A90A4] hover:underline">
                      View order →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminReturnsTab;
