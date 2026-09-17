// Pure logic behind middleware.ts (project root) — kept separate and
// dependency-free so it's testable under plain vitest, without needing the
// Vercel Edge Runtime.
//
// Deliberately an ALLOWLIST, not "every route": this project has many
// functional/private pages (checkout, cart, auth, admin, artist dashboard,
// order pages, ...) that never set a canonical of their own and are
// currently (accidentally) shielded from being indexed as their own page
// because every route's static HTML canonicalizes to the homepage. Fixing
// that blindly for every route would very likely make Google start trying
// to index those private pages too — a new problem, not a fix. Only the
// routes this project's own sitemap.xml already declares public are
// touched here; everything else keeps behaving exactly as it does today.
//
// Kept in sync with public/sitemap.xml's static entries and the dynamic
// route patterns in src/App.tsx (product/:productId, categories/:categoryName,
// artists/:id, artists/:id/shop, stories/:slug) — if a new public page is
// added to the sitemap, add it here too. The ":id" segment for artists is
// generic on purpose (matches [^/]+): it now normally holds a shop slug
// rather than a UUID (see 20260917000000_artist_shop_slug.sql), but the
// pattern doesn't need to change either way — see middleware.ts for the
// legacy-UUID-to-slug redirect.

const STATIC_PUBLIC_PATHS = new Set([
  "/",
  "/browse",
  "/new-arrivals",
  "/categories",
  "/artists",
  "/sold",
  "/artist/sell",
  "/artist/apply",
  "/about-us",
  "/faq",
  "/contact-us",
  "/shipping-policy",
  "/privacy-policy",
  "/returns-policy",
  "/terms-of-service",
]);

const DYNAMIC_PUBLIC_PATTERNS = [
  /^\/product\/[^/]+$/,
  /^\/categories\/[^/]+$/,
  /^\/artists\/[^/]+\/shop$/,
  /^\/artists\/[^/]+$/,
  /^\/stories\/[^/]+$/,
];

// React Router treats "/browse" and "/browse/" the same way — normalize so
// the allowlist does too.
function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

export function isPubliclyIndexablePath(pathname: string): boolean {
  const normalized = normalizePath(pathname);
  if (STATIC_PUBLIC_PATHS.has(normalized)) return true;
  return DYNAMIC_PUBLIC_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function canonicalUrlFor(pathname: string): string {
  return `https://artyssn.com${normalizePath(pathname)}`;
}

// index.html has exactly one <link rel="canonical" ...> tag (see the "SEO"
// comment block there) — replace its href with the route-specific URL.
// Returns the input unchanged if the tag isn't found, rather than throwing,
// so a future edit to index.html's markup degrades to "no rewrite happened"
// instead of a hard failure.
const CANONICAL_TAG_PATTERN = /<link rel="canonical" href="[^"]*"\s*\/>/;

export function patchCanonicalTag(html: string, canonicalUrl: string): string {
  if (!CANONICAL_TAG_PATTERN.test(html)) return html;
  return html.replace(CANONICAL_TAG_PATTERN, `<link rel="canonical" href="${canonicalUrl}" />`);
}
