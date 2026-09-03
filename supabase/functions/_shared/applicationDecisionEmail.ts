import { baseTemplate, button, divider } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface ApplicationApprovedEmailData {
  applicantName: string;
  inviteCode: string;
  siteUrl: string;
}

export interface ApplicationDeclinedEmailData {
  applicantName: string;
}

export interface ApplicationInfoRequestEmailData {
  applicantName: string;
  question: string;
  replyUrl: string;
}

export function applicationApprovedEmail(data: ApplicationApprovedEmailData): string {
  const inviteUrl = `${data.siteUrl}/artist/invite?code=${encodeURIComponent(data.inviteCode)}`;

  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:#1A4A5C;">You're in, ${escapeHtml(data.applicantName)}!</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      We loved your application. Your work is exactly what Artyssn is about.
    </p>

    <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#4A90A4;text-transform:uppercase;letter-spacing:1px;text-align:center;">
      Your invite code
    </p>
    <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:4px;color:#2C3E4C;font-family:monospace;text-align:center;">
      ${escapeHtml(data.inviteCode)}
    </p>

    ${button("Use Your Invite Code", inviteUrl)}

    <p style="margin:24px 0 0;font-size:13px;color:#666666;text-align:center;">
      This code is valid for 30 days and can only be used once.
      Once you're in, you can set up your profile and start listing right away.
    </p>

    ${divider()}

    <p style="margin:0;font-size:14px;color:#2C3E4C;text-align:center;">
      Welcome to Artyssn.
    </p>
  `;

  return baseTemplate(content, `You're in — your Artyssn artist invite code: ${escapeHtml(data.inviteCode)}`);
}

export function applicationDeclinedEmail(data: ApplicationDeclinedEmailData): string {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:#1A4A5C;">Thank you for applying</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#666666;">
      Hi ${escapeHtml(data.applicantName)},
    </p>
    <p style="margin:0 0 16px;font-size:15px;color:#666666;">
      Thank you for taking the time to apply to sell on Artyssn. We review every application
      personally, and we genuinely appreciate you sharing your work with us.
    </p>
    <p style="margin:0 0 16px;font-size:15px;color:#666666;">
      After careful consideration, we're not able to offer you a spot at this time. This doesn't
      mean your work isn't wonderful — we have limited capacity as we grow and make difficult choices.
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      We hope you'll consider applying again in the future as Artyssn expands.
    </p>

    ${divider()}

    <p style="margin:0;font-size:14px;color:#2C3E4C;">
      Thank you again,<br/>The Artyssn Team
    </p>
  `;

  return baseTemplate(content, "An update on your Artyssn application");
}

export function applicationInfoRequestEmail(data: ApplicationInfoRequestEmailData): string {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:#1A4A5C;">
      A quick question about your application
    </h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">Hi ${escapeHtml(data.applicantName)},</p>
    <p style="margin:0 0 16px;font-size:15px;color:#666666;">
      Thank you for applying to sell on Artyssn. We're reviewing your application
      and had one question before we make a decision:
    </p>
    <div style="margin:0 0 24px;padding:16px 20px;background:#EEF5F8;border-left:3px solid #4A90A4;border-radius:4px;">
      <p style="margin:0;font-size:15px;color:#1A4A5C;font-style:italic;line-height:1.6;">
        "${escapeHtml(data.question)}"
      </p>
    </div>

    ${button("Answer This Question", data.replyUrl)}

    <p style="margin:16px 0 0;font-size:12px;color:#999999;text-align:center;word-break:break-all;">
      Button not working? Copy this link instead: ${data.replyUrl}
    </p>

    <p style="margin:24px 0 0;font-size:13px;color:#666666;text-align:center;">
      Or just reply to this email with your answer — either way it reaches us directly.
    </p>
    ${divider()}
    <p style="margin:0;font-size:14px;color:#2C3E4C;">The Artyssn Team</p>
  `;
  return baseTemplate(content, "A question about your Artyssn application");
}
