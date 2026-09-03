import { baseTemplate, button, divider, sectionHeading, metaRow } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface NewApplicationEmailData {
  fullName: string;
  email: string;
  location: string | null;
  craftType: string | null;
  craftSummary: string | null;
  adminUrl: string;
}

// Every field here comes straight from the public, unauthenticated "Apply to
// sell" form — escape everything before it reaches an admin's inbox.
export function newApplicationEmail(data: NewApplicationEmailData): string {
  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">New Artist Application</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">
      Someone applied to sell on Artyssn — review it when you get a chance so it doesn't sit unnoticed.
    </p>

    ${metaRow("Name", data.fullName)}
    ${metaRow("Email", data.email)}
    ${data.location ? metaRow("Location", data.location) : ""}
    ${data.craftType ? metaRow("Craft type", data.craftType) : ""}

    ${data.craftSummary ? `
      ${divider()}
      ${sectionHeading("Craft summary")}
      <p style="margin:0 0 20px;font-size:14px;color:#2C3E4C;line-height:1.6;">${escapeHtml(data.craftSummary)}</p>
    ` : ""}

    ${button("Review Application", data.adminUrl)}
  `;

  return baseTemplate(content, `New artist application from ${escapeHtml(data.fullName)}.`);
}
