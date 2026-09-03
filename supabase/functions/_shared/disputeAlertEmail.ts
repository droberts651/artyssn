import {
  baseTemplate,
  button,
  divider,
  sectionHeading,
  metaRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

function humanize(value: string): string {
  const spaced = value.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export interface DisputeAlertEmailData {
  disputeId: string;
  orderId: string | null;
  amountCents: number;
  reason: string;
  // Only set when status is "opened" — the deadline to submit evidence.
  evidenceDueBy: string | null;
  // Live link into Stripe's dashboard for this specific dispute — computed by
  // the caller (test vs. live mode depends on the webhook event's own
  // `livemode` flag, which the template has no independent way to know).
  dashboardUrl: string;
  status: "opened" | "closed";
  // Only set when status is "closed".
  outcome?: string | null;
}

export function disputeAlertEmail(data: DisputeAlertEmailData): string {
  const orderNumber = data.orderId ? data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase() : null;
  const amount = `$${(data.amountCents / 100).toFixed(2)}`;
  const isOpened = data.status === "opened";

  const alertBox = isOpened
    ? `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF8E1;border-left:4px solid #F59E0B;border-radius:0 6px 6px 0;margin-bottom:24px;">
        <tr>
          <td style="padding:14px 18px;">
            <p style="margin:0;font-size:14px;color:#92400E;font-weight:600;">
              A customer has disputed this charge directly with their bank. Evidence must be submitted in Stripe before the deadline below or the dispute is automatically lost.
            </p>
          </td>
        </tr>
      </table>`
    : `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${data.outcome === "won" ? "#ECFDF5" : "#FEF2F2"};border-left:4px solid ${data.outcome === "won" ? "#10B981" : "#EF4444"};border-radius:0 6px 6px 0;margin-bottom:24px;">
        <tr>
          <td style="padding:14px 18px;">
            <p style="margin:0;font-size:14px;color:${data.outcome === "won" ? "#065F46" : "#991B1B"};font-weight:600;">
              This dispute has been closed. Outcome: ${data.outcome ? escapeHtml(humanize(data.outcome)) : "unknown"}.
            </p>
          </td>
        </tr>
      </table>`;

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">${isOpened ? "New Chargeback Dispute" : "Dispute Closed"}</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      ${isOpened
        ? "A dispute was opened on a Stripe charge. This is visibility-only — no payout has been held or order status changed automatically."
        : "Closing the loop on a previously reported dispute."}
    </p>

    ${alertBox}

    ${metaRow("Order #", orderNumber ?? "No matching order found")}
    ${metaRow("Amount", amount)}
    ${metaRow("Reason", humanize(data.reason))}
    ${isOpened && data.evidenceDueBy ? metaRow("Evidence due by", new Date(data.evidenceDueBy).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })) : ""}
    ${!isOpened ? metaRow("Outcome", data.outcome ? humanize(data.outcome) : "Unknown") : ""}

    ${divider()}
    ${sectionHeading("Dispute ID")}
    <p style="margin:0 0 20px;font-size:13px;color:#666666;font-family:monospace;">${escapeHtml(data.disputeId)}</p>

    ${button("View in Stripe Dashboard", data.dashboardUrl)}
  `;

  return baseTemplate(
    content,
    isOpened
      ? `New dispute on ${amount} — evidence due ${data.evidenceDueBy ? new Date(data.evidenceDueBy).toLocaleDateString() : "soon"}.`
      : `Dispute closed — outcome: ${data.outcome ? escapeHtml(humanize(data.outcome)) : "unknown"}.`,
  );
}
