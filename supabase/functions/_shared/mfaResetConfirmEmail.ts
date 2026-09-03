import {
  baseTemplate,
  button,
  divider,
} from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface MfaResetConfirmEmailData {
  customerName: string;
  confirmUrl: string;
}

export function mfaResetConfirmEmail(data: MfaResetConfirmEmailData): string {
  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">Confirm turning off two-factor authentication</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;line-height:1.6;">
      Hi ${escapeHtml(data.customerName)}, someone signed in to your Artyssn account with your correct password and asked to turn off two-factor authentication because they can't access your authenticator app.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF8E1;border-left:4px solid #F59E0B;border-radius:0 6px 6px 0;margin-bottom:24px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0;font-size:14px;color:#92400E;font-weight:600;">
            If this was you, click below to finish removing two-factor authentication. This link is only valid for 15 minutes and can only be used once.
          </p>
        </td>
      </tr>
    </table>

    ${divider()}
    ${button("Confirm & Turn Off Two-Factor Auth", data.confirmUrl)}

    <p style="margin:24px 0 0;font-size:13px;color:#999999;text-align:center;">
      Didn't request this? Someone has your password. Change it immediately and contact
      <a href="mailto:support@artyssn.com" style="color:#4A90A4;">support@artyssn.com</a> — you can safely ignore this email otherwise, nothing changes unless you click the button above.
    </p>
  `;

  return baseTemplate(
    content,
    "Confirm turning off two-factor authentication on your Artyssn account.",
  );
}
