import { baseTemplate, button, divider, metaRow } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface FeeExpirationReminder7DayEmailData {
  artistName: string;
  storeName: string | null;
  customFeePercent: number;
  standardFeePercent: number;
  expiresAt: string;
  siteUrl: string;
}

export function feeExpirationReminder7DayEmail(data: FeeExpirationReminder7DayEmailData): string {
  const artistName = escapeHtml(data.artistName);
  const expiresDate = new Date(data.expiresAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Your custom rate is ending soon</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;line-height:1.6;">
      Hi ${artistName}, just a heads-up — in a week, on <strong>${expiresDate}</strong>, your
      special ${data.customFeePercent}% platform fee rate wraps up and your account goes back
      to our standard ${data.standardFeePercent}% rate. No action is needed on your part —
      this happens automatically.
    </p>

    ${metaRow("Current rate", `${data.customFeePercent}%`)}
    ${metaRow("Standard rate", `${data.standardFeePercent}%`)}
    ${metaRow("Reverts on", expiresDate)}

    ${divider()}
    <p style="margin:0 0 20px;font-size:14px;color:#666666;line-height:1.6;">
      Questions about your rate? Just reply to this email — we're happy to help.
    </p>
    ${button("View Your Dashboard", `${data.siteUrl}/artist/dashboard`)}
  `;

  return baseTemplate(
    content,
    `Heads up — your ${data.customFeePercent}% rate reverts to ${data.standardFeePercent}% on ${expiresDate}.`,
  );
}
