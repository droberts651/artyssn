// Generates public/sitemap.xml fresh on every build, from live Supabase data —
// this is a client-only SPA (no server-side rendering), so there's no other
// point in the pipeline that knows which product/artist/story pages currently
// exist. Runs as part of `npm run build`; regenerated file is gitignored since
// it's build output, not source.
//
// Best-effort: a Supabase failure here logs a warning and falls back to just
// the static routes rather than failing the whole production build — a stale
// or partial sitemap is a minor SEO issue, a broken deploy is not.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, "../public/sitemap.xml");
const SITE_URL = process.env.SITE_URL || "https://artyssn.com";

// Vercel injects configured env vars directly into process.env for the whole
// build command (including this script, run before `vite build`). Locally,
// outside Vite's own pipeline, fall back to a manual .env parse.
if (!process.env.VITE_SUPABASE_URL || !process.env.VITE_SUPABASE_ANON_KEY) {
  const envPath = resolve(__dirname, "../.env");
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, "utf-8").split("\n")) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  }
}

// Static, always-public routes. Priority is a relative hint, not a promise —
// kept rough (home highest, legal/support pages lowest).
const STATIC_ROUTES = [
  { path: "/", priority: "1.0" },
  { path: "/browse", priority: "0.9" },
  { path: "/new-arrivals", priority: "0.8" },
  { path: "/categories", priority: "0.7" },
  { path: "/artists", priority: "0.7" },
  { path: "/sold", priority: "0.4" },
  { path: "/artist/sell", priority: "0.6" },
  { path: "/artist/apply", priority: "0.5" },
  { path: "/about-us", priority: "0.5" },
  { path: "/faq", priority: "0.4" },
  { path: "/contact-us", priority: "0.4" },
  { path: "/shipping-policy", priority: "0.3" },
  { path: "/privacy-policy", priority: "0.3" },
  { path: "/returns-policy", priority: "0.3" },
  { path: "/terms-of-service", priority: "0.3" },
];

const xmlEscape = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const urlEntry = ({ path, lastmod, priority }) => {
  const loc = `${SITE_URL}${path.split("/").map(encodeURIComponent).join("/")}`;
  return [
    "  <url>",
    `    <loc>${xmlEscape(loc)}</loc>`,
    lastmod ? `    <lastmod>${lastmod.slice(0, 10)}</lastmod>` : null,
    priority ? `    <priority>${priority}</priority>` : null,
    "  </url>",
  ].filter(Boolean).join("\n");
};

async function fetchDynamicUrls() {
  const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });

  const urls = [];

  // Items: RLS permits SELECT on every row regardless of status, so the
  // "actually publicly browsable" filter (status='active', not an addon) is
  // applied here explicitly — the same predicate BrowsePage.tsx uses. Also
  // excludes items belonging to a shop that isn't published, is on break, or
  // is flagged exclude_from_discovery (e.g. the Playwright QA Test Shop) —
  // same predicate as src/lib/shopVisibility.ts's filterToPublishedShops.
  const { data: items, error: itemsError } = await supabase
    .from("items")
    .select("id, category, updated_at, artist_id")
    .eq("status", "active")
    .eq("is_addon", false);

  if (itemsError) {
    console.warn("[sitemap] items fetch failed, skipping product/category URLs:", itemsError.message);
  } else if (items.length > 0) {
    const artistIds = [...new Set(items.map((i) => i.artist_id))];
    const { data: accounts } = await supabase
      .from("artist_accounts")
      .select("user_id, is_shop_published, on_break, exclude_from_discovery")
      .in("user_id", artistIds);
    const visibleArtistIds = new Set(
      (accounts || [])
        .filter((a) => a.is_shop_published && !a.on_break && !a.exclude_from_discovery)
        .map((a) => a.user_id)
    );
    const visibleItems = items.filter((i) => visibleArtistIds.has(i.artist_id));

    for (const item of visibleItems) {
      urls.push({ path: `/product/${item.id}`, lastmod: item.updated_at, priority: "0.7" });
    }
    const categories = [...new Set(visibleItems.map((i) => i.category).filter(Boolean))];
    for (const category of categories) {
      urls.push({ path: `/categories/${category}`, priority: "0.6" });
    }
  }

  // Artists: same "is_shop_published, not excluded from discovery" predicate
  // as ArtistsPage.tsx — admin_suspended and account_deactivated_at both
  // force is_shop_published false already (see
  // 20260706000000_admin_shop_suspension.sql), so nothing else needs
  // checking here.
  const { data: artists, error: artistsError } = await supabase
    .from("profiles")
    .select("id, artist_accounts (is_shop_published, exclude_from_discovery, slug)")
    .eq("role", "artist");

  if (artistsError) {
    console.warn("[sitemap] artists fetch failed, skipping artist URLs:", artistsError.message);
  } else {
    for (const artist of artists) {
      const account = Array.isArray(artist.artist_accounts) ? artist.artist_accounts[0] : artist.artist_accounts;
      if (!account?.is_shop_published || account.exclude_from_discovery) continue;
      const handle = account.slug || artist.id;
      urls.push({ path: `/artists/${handle}`, priority: "0.6" });
      urls.push({ path: `/artists/${handle}/shop`, priority: "0.7" });
    }
  }

  // Stories: RLS permits SELECT on unpublished drafts too, so is_published is
  // applied explicitly, same as StoryPage.tsx's own render gate.
  const { data: stories, error: storiesError } = await supabase
    .from("artist_stories")
    .select("slug, updated_at")
    .eq("is_published", true)
    .not("slug", "is", null);

  if (storiesError) {
    console.warn("[sitemap] stories fetch failed, skipping story URLs:", storiesError.message);
  } else {
    for (const story of stories) {
      urls.push({ path: `/stories/${story.slug}`, lastmod: story.updated_at, priority: "0.5" });
    }
  }

  return urls;
}

async function main() {
  let dynamicUrls = [];
  try {
    dynamicUrls = await fetchDynamicUrls();
  } catch (err) {
    console.warn("[sitemap] dynamic URL generation failed entirely, writing static-only sitemap:", err.message);
  }

  const allUrls = [...STATIC_ROUTES, ...dynamicUrls];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...allUrls.map(urlEntry),
    "</urlset>",
    "",
  ].join("\n");

  writeFileSync(OUTPUT_PATH, xml, "utf-8");
  console.log(`[sitemap] wrote ${allUrls.length} URLs (${STATIC_ROUTES.length} static + ${dynamicUrls.length} dynamic) to ${OUTPUT_PATH}`);
}

main();
