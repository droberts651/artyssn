import {
  baseTemplate,
  button,
  divider,
  sectionHeading,
  metaRow,
  itemRow,
  totalRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";
import type { OrderItem, ShippingAddress } from "./customerOrderEmail.ts";

export type { OrderItem, ShippingAddress };

export interface ArtistOrderEmailData {
  orderId: string;
  artistName: string;
  customerName: string;
  items: OrderItem[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  artistEarningsCents: number;
  shippingAddress: ShippingAddress;
  notes?: string;
  siteUrl: string;
}

function getShipByDate(): string {
  const date = new Date();
  let businessDaysAdded = 0;
  while (businessDaysAdded < 3) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) {
      businessDaysAdded++;
    }
  }
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function artistNewOrderEmail(data: ArtistOrderEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const shipBy = getShipByDate();
  const earningsDisplay = `$${(data.artistEarningsCents / 100).toFixed(2)}`;
  const itemRows = data.items.map((i) => itemRow(i.name, i.quantity, i.price)).join("");
  const artistName = escapeHtml(data.artistName);

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">New Order!</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">Hi ${artistName}, you have a new order to fulfill.</p>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF5F8;border-radius:8px;margin-bottom:24px;">
      <tr>
        <td style="padding:20px;text-align:center;">
          <p style="margin:0 0 4px;font-size:13px;color:#4A90A4;text-transform:uppercase;letter-spacing:1px;font-weight:700;">Your Earnings</p>
          <p style="margin:0;font-size:36px;font-weight:700;color:#1A4A5C;">${earningsDisplay}</p>
          <p style="margin:4px 0 0;font-size:12px;color:#666666;">after 10% platform fee</p>
        </td>
      </tr>
    </table>

    ${metaRow("Order #", orderNumber)}
    ${metaRow("Customer", data.customerName)}
    ${metaRow("Ship by", shipBy)}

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
      <tbody>
        ${itemRows}
      </tbody>
      <tfoot>
        ${totalRow("Subtotal", `$${(data.subtotalCents / 100).toFixed(2)}`)}
        ${totalRow("Shipping (customer paid)", `$${(data.shippingCents / 100).toFixed(2)}`)}
        ${totalRow("Order Total", `$${(data.totalCents / 100).toFixed(2)}`)}
        ${totalRow("Your Earnings (85%)", earningsDisplay, true)}
      </tfoot>
    </table>

    ${divider()}
    ${sectionHeading("Ship To")}
    <p style="margin:0;font-size:14px;color:#2C3E4C;line-height:1.6;">
      ${escapeHtml(data.shippingAddress.name)}<br />
      ${escapeHtml(data.shippingAddress.address)}<br />
      ${escapeHtml(data.shippingAddress.city)}, ${escapeHtml(data.shippingAddress.state)} ${escapeHtml(data.shippingAddress.zipCode)}
    </p>

    ${data.notes ? `${divider()}${sectionHeading("Customer Note")}
    <p style="margin:0;font-size:14px;color:#2C3E4C;font-style:italic;">"${escapeHtml(data.notes)}"</p>` : ""}

    ${divider()}
    ${button("Go to Your Orders", `${data.siteUrl}/artist/orders`)}
  `;

  return baseTemplate(
    content,
    `New order #${orderNumber} — you earned ${earningsDisplay}!`,
  );
}
