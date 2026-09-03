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

export interface OrderItem {
  name: string;
  quantity: number;
  price: number;
}

export interface ShippingAddress {
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
}

export interface CustomerOrderEmailData {
  orderId: string;
  customerName: string;
  items: OrderItem[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shippingAddress: ShippingAddress;
  artistName: string;
  notes?: string;
  siteUrl: string;
}

export function customerOrderConfirmationEmail(data: CustomerOrderEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const itemRows = data.items.map((i) => itemRow(i.name, i.quantity, i.price)).join("");
  const customerName = escapeHtml(data.customerName);

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Order Confirmed!</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">Hi ${customerName}, thank you for your purchase. Your order is on its way to the artist.</p>

    ${metaRow("Order #", orderNumber)}
    ${metaRow("Artist", data.artistName)}

    ${divider()}
    ${sectionHeading("Order Summary")}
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
        ${totalRow("Shipping", `$${(data.shippingCents / 100).toFixed(2)}`)}
        ${totalRow("Total", `$${(data.totalCents / 100).toFixed(2)}`, true)}
      </tfoot>
    </table>

    ${divider()}
    ${sectionHeading("Shipping To")}
    <p style="margin:0;font-size:14px;color:#2C3E4C;line-height:1.6;">
      ${escapeHtml(data.shippingAddress.name)}<br />
      ${escapeHtml(data.shippingAddress.address)}<br />
      ${escapeHtml(data.shippingAddress.city)}, ${escapeHtml(data.shippingAddress.state)} ${escapeHtml(data.shippingAddress.zipCode)}
    </p>

    ${data.notes ? `${divider()}${sectionHeading("Your Note")}
    <p style="margin:0;font-size:14px;color:#2C3E4C;font-style:italic;">"${escapeHtml(data.notes)}"</p>` : ""}

    ${divider()}
    ${button("View Your Order", `${data.siteUrl}/account/orders`)}
  `;

  return baseTemplate(
    content,
    `Order #${orderNumber} confirmed — thank you for supporting independent artists!`,
  );
}
