// Validates a free-text, user/artist-supplied URL before it's ever used as
// an href — applicant "portfolio" links, artist social links, and similar
// fields are plain strings the person typed in, and React does not
// sanitize href values on its own. Without this, a submitted
// "javascript:..." value would render exactly as typed.
//
// The site's CSP (script-src with no 'unsafe-inline') already blocks
// javascript: URI execution today, but that's a property of the current
// CSP config, not of this component — this check is what actually stands
// between a submitted string and XSS if that CSP is ever relaxed for an
// unrelated reason.

/**
 * Returns `value` unchanged (normalized via URL parsing) if it's a valid
 * absolute http/https URL, or `null` otherwise — including for anything
 * using a different scheme (javascript:, data:, mailto:, ...), a relative
 * path, or a string that isn't a URL at all.
 */
export function safeExternalUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.href;
  } catch {
    return null;
  }
}
