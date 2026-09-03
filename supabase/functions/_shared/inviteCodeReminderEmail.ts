import { baseTemplate, button, divider } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface InviteCodeReminderEmailData {
  applicantName: string;
  inviteCode: string;
  daysLeft: number;
  siteUrl: string;
}

export function inviteCodeReminderEmail(data: InviteCodeReminderEmailData): string {
  const inviteUrl = `${data.siteUrl}/artist/invite?code=${encodeURIComponent(data.inviteCode)}`;
  const dayWord = data.daysLeft === 1 ? "day" : "days";

  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:#1A4A5C;">Your invite code expires soon</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      Hi ${escapeHtml(data.applicantName)}, just a reminder — your Artyssn artist invite code expires in
      <strong>${data.daysLeft} ${dayWord}</strong>. Use it now to set up your shop before it goes inactive.
    </p>

    <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#4A90A4;text-transform:uppercase;letter-spacing:1px;text-align:center;">
      Your invite code
    </p>
    <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:4px;color:#2C3E4C;font-family:monospace;text-align:center;">
      ${escapeHtml(data.inviteCode)}
    </p>

    ${button("Use Your Invite Code", inviteUrl)}

    <p style="margin:24px 0 0;font-size:13px;color:#666666;text-align:center;">
      Once it expires, reach out to us at support@artyssn.com and we'll issue you a new one.
    </p>

    ${divider()}

    <p style="margin:0;font-size:14px;color:#2C3E4C;text-align:center;">
      We'd love to have you on Artyssn.
    </p>
  `;

  return baseTemplate(content, `Your Artyssn invite code expires in ${data.daysLeft} ${dayWord}`);
}
