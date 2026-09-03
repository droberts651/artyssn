import {
  baseTemplate,
  button,
  divider,
  sectionHeading,
  metaRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface DeliveryEmailData {
  orderId: string;
  customerName: string;
  artistName: string;
  storeName: string | null;
  items: { name: string; quantity: number }[];
  siteUrl: string;
}

export function customerDeliveryEmail(data: DeliveryEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  // storeName/artistName is set by the artist — kept raw here since it's
  // passed to metaRow() below (which escapes internally); escapeHtml() is
  // applied at each place it's interpolated directly instead.
  const shopName = data.storeName || data.artistName;
  const customerName = escapeHtml(data.customerName);

  const itemList = data.items
    .map(
      (i) =>
        `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #EEF5F8;font-size:14px;color:#2C3E4C;">
            ${escapeHtml(i.name)}${i.quantity > 1 ? ` <span style="color:#666666;">&#215;${i.quantity}</span>` : ""}
          </td>
        </tr>`,
    )
    .join("");

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Your order has arrived!</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      Hi ${customerName}, your order from ${escapeHtml(shopName)} has been delivered.
      We hope you love it.
    </p>

    ${metaRow("Order #", orderNumber)}
    ${metaRow("From", shopName)}

    ${divider()}
    ${sectionHeading("What you ordered")}
    <table width="100%" cellpadding="0" cellspacing="0" border="0">
      <tbody>${itemList}</tbody>
    </table>

    ${divider()}
    <h3 style="margin:0 0 8px;font-size:16px;color:#1A4A5C;">Enjoyed your purchase?</h3>
    <p style="margin:0 0 20px;font-size:14px;color:#666666;line-height:1.6;">
      Reviews help independent artists grow their shops and guide other buyers.
      It only takes a moment.
    </p>
    ${button("Leave a Review", `${data.siteUrl}/account/orders`)}

    ${divider()}
    <p style="margin:0;font-size:13px;color:#999999;text-align:center;">
      If anything isn't right with your order, you can open a return request from your
      <a href="${data.siteUrl}/account/orders" style="color:#4A90A4;">orders page</a>.
    </p>
  `;

  return baseTemplate(
    content,
    `Your order from ${escapeHtml(shopName)} has been delivered — share your thoughts!`,
  );
}
