// Vercel Edge Middleware — injects the correct per-route canonical tag into
// the raw HTML before it reaches the browser (or a crawler), for a specific
// allowlist of public pages.
//
// Every route on this site serves the same static index.html (see
// vercel.json's SPA catch-all rewrite), which hardcodes
// <link rel="canonical" href="https://artyssn.com/">. Google's first
// (non-JS) crawl pass sees that literal tag for every single URL, which
// told it every page on the site is a duplicate of the homepage — the
// client-side override in src/hooks/useDocumentMeta.ts runs too late
// (after React mounts) to matter for that signal, since it never touches
// what's actually sent over the wire. See project memory
// (feedback_admin_traffic_pagination / the canonical-tag SEO finding) for
// the full diagnosis — this file is the fix for it.
//
// Deliberately scoped to the ALLOWLIST in src/lib/canonicalMiddleware.ts,
// not every route — see that file's comment for why blindly fixing every
// route would risk making Google start indexing private/functional pages
// (checkout, admin, artist dashboard, ...) that are currently (accidentally)
// shielded by this same bug.
//
// Title/description stay client-side (useDocumentMeta) for now — see
// project memory for why that's a deliberately separate, larger piece of
// work (the dynamic pages' correct title/description depend on live
// Supabase data, which this middleware would have to fetch itself).

import { isPubliclyIndexablePath, canonicalUrlFor, patchCanonicalTag } from "./src/lib/canonicalMiddleware";

export const config = {
  // Runs on everything except API routes, static assets, and files with an
  // extension (favicon, sitemap.xml, robots.txt, images, ...) — the
  // isPubliclyIndexablePath() check inside the handler is what actually
  // decides whether a given path gets rewritten, so this only needs to be
  // broad enough to reach every candidate route, not perfectly precise.
  matcher: "/((?!api/|assets/|.*\\.[\\w]+$).*)",
};

export default async function middleware(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);

    if (!isPubliclyIndexablePath(url.pathname)) {
      return fetch(request);
    }

    const originResponse = await fetch(new URL("/index.html", url));
    if (!originResponse.ok) return originResponse;

    const html = await originResponse.text();
    const patched = patchCanonicalTag(html, canonicalUrlFor(url.pathname));

    // originResponse.text() already decoded any compressed body, and the
    // patched HTML is a different length than the original — both headers
    // would otherwise describe bytes that no longer match what's actually
    // being sent (a mismatched Content-Length in particular can make a
    // browser/crawler hang waiting for bytes that never arrive).
    const headers = new Headers(originResponse.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");

    return new Response(patched, { status: originResponse.status, headers });
  } catch {
    // Fail open — never let a middleware bug take down page serving.
    return fetch(request);
  }
}
