import {
  baseTemplate,
  button,
  divider,
  sectionHeading,
  metaRow,
  itemRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface OrderCancellationEmailItem {
  name: string;
  quantity: number;
  price: number; // cents, per unit
}

export interface OrderCancellationEmailData {
  orderId: string;
  customerName: string;
  // Items cancelled by this specific action — not necessarily the full order
  // (per-item cancellation only reports the item(s) just removed).
  items: OrderCancellationEmailItem[];
  // Whether the order as a whole is now cancelled, either because this action
  // cancelled it directly or because it was the last remaining active item.
  fullOrderCancelled: boolean;
  // Whether a Stripe refund was actually issued for this action. False when
  // the order hadn't been charged yet (e.g. still pending), in which case
  // there's nothing to refund.
  refundIssued: boolean;
  refundAmountCents: number;
}

export function orderCancellationEmail(data: OrderCancellationEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const itemRows = data.items.map((i) => itemRow(i.name, i.quantity, i.price)).join("");
  const multipleItems = data.items.length > 1;
  const customerName = escapeHtml(data.customerName);

  const introText = data.fullOrderCancelled
    ? `Hi ${customerName}, your order <strong>#${orderNumber}</strong> has been cancelled.`
    : `Hi ${customerName}, the item${multipleItems ? "s" : ""} below ${multipleItems ? "have" : "has"} been cancelled from order <strong>#${orderNumber}</strong>. The rest of your order is still being prepared as normal.`;

  const refundNote = data.refundIssued
    ? `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF5F8;border-radius:6px;">
        <tr>
          <td style="padding:14px 18px;">
            <p style="margin:0;font-size:14px;color:#1A4A5C;line-height:1.6;">
              A refund of <strong>$${(data.refundAmountCents / 100).toFixed(2)}</strong> has been issued to your original payment method.
              Please allow 5&ndash;7 business days for it to appear on your statement.
            </p>
          </td>
        </tr>
      </table>`
    : `<p style="margin:0;font-size:14px;color:#666666;line-height:1.6;">This order hadn't been charged yet, so there's nothing to refund.</p>`;

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">${data.fullOrderCancelled ? "Your order has been cancelled" : "An item was cancelled from your order"}</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      ${introText}
    </p>

    ${metaRow("Order #", orderNumber)}

    ${divider()}
    ${sectionHeading("Cancelled")}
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
    ${sectionHeading("What happens next")}
    ${refundNote}

    ${divider()}
    ${button("View Your Orders", "https://artyssn.com/orders")}

    <p style="margin:24px 0 0;font-size:13px;color:#999999;text-align:center;">
      Questions about this cancellation? Contact <a href="mailto:support@artyssn.com" style="color:#4A90A4;">support@artyssn.com</a>.
    </p>
  `;

  return baseTemplate(
    content,
    data.fullOrderCancelled
      ? `Order #${orderNumber} has been cancelled.`
      : `An item from order #${orderNumber} has been cancelled.`,
  );
}
