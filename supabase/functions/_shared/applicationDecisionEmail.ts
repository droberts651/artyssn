import { baseTemplate, button, divider } from "./emailBase.ts";

export interface ApplicationApprovedEmailData {
  applicantName: string;
  inviteCode: string;
}

export interface ApplicationDeclinedEmailData {
  applicantName: string;
}

export function applicationApprovedEmail(data: ApplicationApprovedEmailData): string {
  const inviteUrl = "https://artyssn.com/artist/invite";

  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:#1A4A5C;">You're in, ${data.applicantName}!</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      We loved your application. Your work is exactly what Artyssn is about.
    </p>

    <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#4A90A4;text-transform:uppercase;letter-spacing:1px;text-align:center;">
      Your invite code
    </p>
    <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:4px;color:#2C3E4C;font-family:monospace;text-align:center;">
      ${data.inviteCode}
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

  return baseTemplate(content, `You're in — your Artyssn artist invite code: ${data.inviteCode}`);
}

export function applicationDeclinedEmail(data: ApplicationDeclinedEmailData): string {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:#1A4A5C;">Thank you for applying</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#666666;">
      Hi ${data.applicantName},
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
