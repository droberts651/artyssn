import { baseTemplate, button, divider, metaRow } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface FeeExpirationReminderExpiredEmailData {
  artistName: string;
  storeName: string | null;
  previousFeePercent: number;
  standardFeePercent: number;
  expiredAt: string;
  siteUrl: string;
}

export function feeExpirationReminderExpiredEmail(data: FeeExpirationReminderExpiredEmailData): string {
  const artistName = escapeHtml(data.artistName);
  const expiredDate = new Date(data.expiredAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Your rate is back to standard</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;line-height:1.6;">
      Hi ${artistName}, as mentioned, your special ${data.previousFeePercent}% platform fee
      rate has ended — your account is now back to our standard
      ${data.standardFeePercent}% rate as of today, ${expiredDate}. Thanks for being one of
      our founding artists; we appreciate you.
    </p>

    ${metaRow("Previous rate", `${data.previousFeePercent}%`)}
    ${metaRow("Current rate", `${data.standardFeePercent}%`)}
    ${metaRow("Effective", expiredDate)}

    ${divider()}
    <p style="margin:0 0 20px;font-size:14px;color:#666666;line-height:1.6;">
      Questions about your rate? Just reply to this email — we're happy to help.
    </p>
    ${button("View Your Dashboard", `${data.siteUrl}/artist/dashboard`)}
  `;

  return baseTemplate(
    content,
    `Your rate is now back to the standard ${data.standardFeePercent}% as of ${expiredDate}.`,
  );
}
