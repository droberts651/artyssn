import { baseTemplate, button, divider, metaRow } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface FeeExpirationReminder2DayEmailData {
  artistName: string;
  storeName: string | null;
  customFeePercent: number;
  standardFeePercent: number;
  expiresAt: string;
  siteUrl: string;
}

export function feeExpirationReminder2DayEmail(data: FeeExpirationReminder2DayEmailData): string {
  const artistName = escapeHtml(data.artistName);
  const expiresDate = new Date(data.expiresAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Your custom rate ends in 2 days</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;line-height:1.6;">
      Hi ${artistName}, quick reminder — your special ${data.customFeePercent}% platform fee
      rate ends on <strong>${expiresDate}</strong>, just two days from now. After that, your
      account automatically goes back to our standard ${data.standardFeePercent}% rate. No
      action is needed on your part.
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
    `Your ${data.customFeePercent}% rate reverts to ${data.standardFeePercent}% in 2 days, on ${expiresDate}.`,
  );
}
