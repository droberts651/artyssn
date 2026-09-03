// Escapes a value for safe interpolation into HTML text content or a quoted
// attribute (href="...", src="..."). None of the email templates in this
// codebase use a templating engine that auto-escapes, so anything derived
// from user-controlled data (a listing title, a message body, a shipping
// address) needs this before going into an email's HTML.
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
