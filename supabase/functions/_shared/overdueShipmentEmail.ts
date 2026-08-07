import {
  baseTemplate,
  button,
  divider,
  sectionHeading,
  metaRow,
  itemRow,
} from "./emailBase.ts";
import type { OrderItem, ShippingAddress } from "./customerOrderEmail.ts";

export interface OverdueShipmentEmailData {
  orderId: string;
  artistName: string;
  items: OrderItem[];
  shippingAddress: ShippingAddress;
  siteUrl: string;
}

export function overdueShipmentEmail(data: OverdueShipmentEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const itemRows = data.items.map((i) => itemRow(i.name, i.quantity, i.price)).join("");

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Action Required: Ship Your Order</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">Hi ${data.artistName}, order <strong>#${orderNumber}</strong> has been waiting more than 3 business days for a tracking number. Please ship it as soon as possible.</p>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF8E1;border-left:4px solid #F59E0B;border-radius:0 6px 6px 0;margin-bottom:24px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0;font-size:14px;color:#92400E;font-weight:600;">Our policy requires orders to ship within 3 business days. Repeated delays may result in order cancellations.</p>
        </td>
      </tr>
    </table>

    ${metaRow("Order #", orderNumber)}

    ${divider()}
    ${sectionHeading("Items to Ship")}
    <table width="100%" cellpadding="0" cellspacing="0" border="0">
      <thead>
        <tr>
          <th style="padding:8px 0;font-size:12px;color:#4A90A4;text-align:left;text-transform:uppercase;letter-spacing:1px;">Item</th>
          <th style="padding:8px 0;font-size:12px;color:#4A90A4;text-align:center;text-transform:uppercase;letter-spacing:1px;">Qty</th>
          <th style="padding:8px 0;font-size:12px;color:#4A90A4;text-align:right;text-transform:uppercase;letter-spacing:1px;">Price</th>
          <th style="padding:8px 0;font-size:12px;color:#4A90A4;text-align:right;text-transform:uppercase;letter-spacing:1px;">Total</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>

    ${divider()}
    ${sectionHeading("Ship To")}
    <p style="margin:0;font-size:14px;color:#2C3E4C;line-height:1.6;">
      ${data.shippingAddress.name}<br />
      ${data.shippingAddress.address}<br />
      ${data.shippingAddress.city}, ${data.shippingAddress.state} ${data.shippingAddress.zipCode}
    </p>

    ${divider()}
    ${button("Go to Your Orders", `${data.siteUrl}/artist/orders`)}
  `;

  return baseTemplate(
    content,
    `Order #${orderNumber} needs to ship — please take action today.`,
  );
}
