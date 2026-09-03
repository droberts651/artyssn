import {
  baseTemplate,
  button,
  divider,
  metaRow,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface RefundEmailData {
  orderId: string;
  customerName: string;
  refundAmountCents: number;
}

export function refundEmail(data: RefundEmailData): string {
  const orderNumber = data.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const amount = `$${(data.refundAmountCents / 100).toFixed(2)}`;

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Your refund has been issued</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      Hi ${escapeHtml(data.customerName)}, a refund for order <strong>#${orderNumber}</strong> has been processed.
    </p>

    ${metaRow("Order #", orderNumber)}
    ${metaRow("Refund Amount", amount)}

    ${divider()}
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF5F8;border-radius:6px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0;font-size:14px;color:#1A4A5C;line-height:1.6;">
            <strong>${amount}</strong> has been refunded to your original payment method.
            Please allow 5&ndash;7 business days for it to appear on your statement.
          </p>
        </td>
      </tr>
    </table>

    ${divider()}
    ${button("View Your Orders", "https://artyssn.com/orders")}

    <p style="margin:24px 0 0;font-size:13px;color:#999999;text-align:center;">
      Questions about this refund? Contact <a href="mailto:support@artyssn.com" style="color:#4A90A4;">support@artyssn.com</a>.
    </p>
  `;

  return baseTemplate(
    content,
    `A refund of ${amount} has been issued for order #${orderNumber}.`,
  );
}
