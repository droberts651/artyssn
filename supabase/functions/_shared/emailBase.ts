import { escapeHtml } from "./escapeHtml.ts";

// previewText/content are pre-built HTML by the caller (each template file),
// not raw user data — those files are responsible for escaping user-controlled
// fields themselves before they reach here. Escaping here too would
// double-encode content that's already been escaped upstream.
export function baseTemplate(content: string, previewText: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Artyssn</title>
</head>
<body style="margin:0;padding:0;background-color:#EEF5F8;font-family:Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;">${previewText}&nbsp;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;&#8204;</div>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF5F8;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#2C3E4C;padding:24px 32px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:700;letter-spacing:2px;">ARTYSSN</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              ${content}
            </td>
          </tr>
          <tr>
            <td style="background-color:#2C3E4C;padding:20px 32px;text-align:center;">
              <p style="margin:0;color:#EEF5F8;font-size:12px;">© ${new Date().getFullYear()} Artyssn. All rights reserved.</p>
              <p style="margin:8px 0 0;color:#4A90A4;font-size:12px;">artyssn.com</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function button(label: string, url: string): string {
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin:24px auto;">
  <tr>
    <td align="center" style="background-color:#4A90A4;border-radius:6px;">
      <a href="${url}" style="display:inline-block;padding:14px 32px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.5px;">${label}</a>
    </td>
  </tr>
</table>`;
}

export function divider(): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
  <tr>
    <td style="border-top:1px solid #EEF5F8;"></td>
  </tr>
</table>`;
}

export function sectionHeading(text: string): string {
  return `<p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#4A90A4;text-transform:uppercase;letter-spacing:1px;">${text}</p>`;
}

// label is always a static string from our own code; value is frequently a
// name/note/address pulled straight from a user's profile or order — escape it.
export function metaRow(label: string, value: string): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:8px;">
  <tr>
    <td style="font-size:13px;color:#666666;width:40%;">${label}</td>
    <td style="font-size:13px;color:#2C3E4C;font-weight:600;">${escapeHtml(value)}</td>
  </tr>
</table>`;
}

// name is an item title, set by the artist who listed it — escape it.
export function itemRow(name: string, qty: number, price: number): string {
  const formattedPrice = `$${(price / 100).toFixed(2)}`;
  const lineTotal = `$${((price * qty) / 100).toFixed(2)}`;
  return `<tr>
  <td style="padding:10px 0;border-bottom:1px solid #EEF5F8;font-size:14px;color:#2C3E4C;">${escapeHtml(name)}</td>
  <td style="padding:10px 0;border-bottom:1px solid #EEF5F8;font-size:14px;color:#666666;text-align:center;">&#215;${qty}</td>
  <td style="padding:10px 0;border-bottom:1px solid #EEF5F8;font-size:14px;color:#666666;text-align:right;">${formattedPrice}</td>
  <td style="padding:10px 0;border-bottom:1px solid #EEF5F8;font-size:14px;color:#2C3E4C;font-weight:600;text-align:right;">${lineTotal}</td>
</tr>`;
}

export function totalRow(label: string, value: string, bold = false): string {
  const weight = bold ? "700" : "400";
  const size = bold ? "16px" : "14px";
  const color = bold ? "#1A4A5C" : "#2C3E4C";
  return `<tr>
  <td colspan="3" style="padding:8px 0;font-size:${size};color:${color};font-weight:${weight};">${label}</td>
  <td style="padding:8px 0;font-size:${size};color:${color};font-weight:${weight};text-align:right;">${value}</td>
</tr>`;
}
