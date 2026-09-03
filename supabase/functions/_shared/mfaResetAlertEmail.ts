import {
  baseTemplate,
  button,
  divider,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface MfaResetAlertEmailData {
  customerName: string;
  siteUrl: string;
}

export function mfaResetAlertEmail(data: MfaResetAlertEmailData): string {
  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Two-factor authentication was turned off</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;line-height:1.6;">
      Hi ${escapeHtml(data.customerName)}, two-factor authentication on your Artyssn account was just turned off using the "lost your authenticator" option during sign-in.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF8E1;border-left:4px solid #F59E0B;border-radius:0 6px 6px 0;margin-bottom:24px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0;font-size:14px;color:#92400E;font-weight:600;">
            If this was you, no action is needed. If you did NOT do this, your password may be compromised — someone would need your correct password to reach this option. Change your password immediately and contact support.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 24px;font-size:14px;color:#2C3E4C;line-height:1.6;">
      You can set two-factor authentication back up anytime from Account &rarr; Security.
    </p>

    ${divider()}
    ${button("Review Account Security", `${data.siteUrl}/account/security`)}

    <p style="margin:24px 0 0;font-size:13px;color:#999999;text-align:center;">
      Didn't do this? Contact <a href="mailto:support@artyssn.com" style="color:#4A90A4;">support@artyssn.com</a> right away.
    </p>
  `;

  return baseTemplate(
    content,
    "Two-factor authentication was turned off on your Artyssn account.",
  );
}
