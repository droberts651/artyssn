import {
  baseTemplate,
  button,
  divider,
  sectionHeading,
  metaRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface DisputeArtistNoticeEmailItem {
  name: string;
  quantity: number;
}

export interface DisputeArtistNoticeEmailData {
  artistName: string;
  orderId: string;
  items: DisputeArtistNoticeEmailItem[];
  siteUrl: string;
}

export function disputeArtistNoticeEmail(data: DisputeArtistNoticeEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const itemList = data.items
    .map((i) => `<tr>
      <td style="padding:8px 0;border-bottom:1px solid #EEF5F8;font-size:14px;color:#2C3E4C;">
        ${escapeHtml(i.name)}${i.quantity > 1 ? ` <span style="color:#666666;">&#215;${i.quantity}</span>` : ""}
      </td>
    </tr>`)
    .join("");
  const artistName = escapeHtml(data.artistName);

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">A customer has disputed an order</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;line-height:1.6;">
      Hi ${artistName}, a customer has disputed the charge for order <strong>#${orderNumber}</strong> directly with their bank, rather than through Artyssn's returns process. We're letting you know so we can respond with the strongest possible case.
    </p>

    ${metaRow("Order #", orderNumber)}

    ${divider()}
    ${sectionHeading("Items on this order")}
    <table width="100%" cellpadding="0" cellspacing="0" border="0">
      <tbody>${itemList}</tbody>
    </table>

    ${divider()}
    <p style="margin:0 0 16px;font-size:14px;color:#2C3E4C;line-height:1.6;">
      If you have proof of shipment, tracking or delivery confirmation, or any relevant communication with the buyer, please reply to this email — we'll include it in our response to the dispute. There's nothing else you need to do, and this is informational: no action has been taken on your payout for this order.
    </p>

    ${divider()}
    ${button("View Order", `${data.siteUrl}/artist/orders`)}

    <p style="margin:24px 0 0;font-size:13px;color:#999999;text-align:center;">
      Questions? Just reply to this email — it goes straight to our support team.
    </p>
  `;

  return baseTemplate(
    content,
    `A customer disputed order #${orderNumber} — we may need your help responding.`,
  );
}
