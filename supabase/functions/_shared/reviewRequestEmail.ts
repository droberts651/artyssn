import {
  baseTemplate,
  button,
  divider,
  metaRow,
} from "./emailBase.ts";

export function reviewRequestEmail(data: {
  customerName: string;
  artistName: string;
  storeName: string | null;
  itemName: string;
  artistId: string;
  orderId: string;
  siteUrl: string;
}): string {
  const shopName = data.storeName || data.artistName;

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">How was your order?</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      Hi ${data.customerName}, we hope you're enjoying your purchase from ${shopName}.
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
      You're receiving this because your order from ${shopName} was recently delivered.
    </p>
  `;

  return baseTemplate(
    content,
    `How was your order from ${shopName}? Share your experience.`,
  );
}
