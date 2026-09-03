import {
  baseTemplate,
  button,
  divider,
  metaRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export function reviewRequestEmail(data: {
  customerName: string;
  artistName: string;
  storeName: string | null;
  itemName: string;
  artistId: string;
  orderId: string;
  siteUrl: string;
}): string {
  // Kept raw here — passed to metaRow() below (which escapes internally);
  // escapeHtml() is applied at each place it's interpolated directly instead.
  const shopName = data.storeName || data.artistName;
  const customerName = escapeHtml(data.customerName);

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">How was your order?</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      Hi ${customerName}, we hope you're enjoying your purchase from ${escapeHtml(shopName)}.
      Your feedback helps independent artists grow and guides other buyers.
    </p>
    ${metaRow("From", shopName)}
    ${metaRow("Item", data.itemName)}
    ${divider()}
    <p style="margin:0 0 20px;font-size:14px;color:#666666;line-height:1.6;">
      It only takes a moment — click below to leave your review.
    </p>
    ${button("Leave a Review", `${data.siteUrl}/account/orders`)}
    ${divider()}
    <p style="margin:0;font-size:12px;color:#999999;text-align:center;">
      You're receiving this because your order from ${escapeHtml(shopName)} was recently delivered.
    </p>
  `;

  return baseTemplate(
    content,
    `How was your order from ${escapeHtml(shopName)}? Share your experience.`,
  );
}
