import { useEffect } from "react";

// The site-wide defaults baked into index.html — mirrored here so a page
// leaving the document on unmount restores exactly what a fresh load would
// show, not some arbitrary fallback that could drift out of sync with the
// real <head>.
const DEFAULTS = {
  title: "Artyssn",
  description:
    "Artyssn is a marketplace for handcrafted goods made by independent artists. Discover one-of-a-kind ceramics, textiles, jewelry, and more.",
  canonical: "https://artyssn.com/",
  robots: "index, follow",
  ogTitle: "Artyssn — Handcrafted Goods from Independent Artists",
  ogDescription: "Shop unique handcrafted pieces directly from the artists who make them. Ceramics, textiles, jewelry, and more.",
};

interface DocumentMetaOptions {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: string;
}

// Finds an existing tag by selector, or creates + appends one to <head> —
// same find-or-create shape whether the tag already lives in index.html
// (description, canonical, robots) or this is the first page that needs it.
const upsertTag = (selector: string, build: () => HTMLElement): HTMLElement => {
  const existing = document.head.querySelector(selector) as HTMLElement | null;
  if (existing) return existing;
  const created = build();
  document.head.appendChild(created);
  return created;
};

// Sets document.title and upserts the description/canonical/robots/OG tags
// for the current page, restoring the site-wide defaults on unmount — so
// navigating away (or a re-render with different route params) never leaves
// a stale per-page value sitting in <head>. Any option left unset falls back
// to the default rather than being left as whatever the previous page set.
//
// Pass the specific values you need, not a fresh object recreated every
// render — the effect keys off title/description/canonical/robots directly,
// so it only re-runs when one of those actually changes.
export const useDocumentMeta = (options: DocumentMetaOptions) => {
  const { title, description, canonical, robots } = options;

  useEffect(() => {
    document.title = title ?? DEFAULTS.title;

    const descriptionTag = upsertTag('meta[name="description"]', () => {
      const el = document.createElement("meta");
      el.setAttribute("name", "description");
      return el;
    });
    descriptionTag.setAttribute("content", description ?? DEFAULTS.description);

    const canonicalTag = upsertTag('link[rel="canonical"]', () => {
      const el = document.createElement("link");
      el.setAttribute("rel", "canonical");
      return el;
    });
    canonicalTag.setAttribute("href", canonical ?? DEFAULTS.canonical);

    const robotsTag = upsertTag('meta[name="robots"]', () => {
      const el = document.createElement("meta");
      el.setAttribute("name", "robots");
      return el;
    });
    robotsTag.setAttribute("content", robots ?? DEFAULTS.robots);

    const ogTitleTag = upsertTag('meta[property="og:title"]', () => {
      const el = document.createElement("meta");
      el.setAttribute("property", "og:title");
      return el;
    });
    ogTitleTag.setAttribute("content", title ?? DEFAULTS.ogTitle);

    const ogDescriptionTag = upsertTag('meta[property="og:description"]', () => {
      const el = document.createElement("meta");
      el.setAttribute("property", "og:description");
      return el;
    });
    ogDescriptionTag.setAttribute("content", description ?? DEFAULTS.ogDescription);

    return () => {
      document.title = DEFAULTS.title;
      descriptionTag.setAttribute("content", DEFAULTS.description);
      canonicalTag.setAttribute("href", DEFAULTS.canonical);
      robotsTag.setAttribute("content", DEFAULTS.robots);
      ogTitleTag.setAttribute("content", DEFAULTS.ogTitle);
      ogDescriptionTag.setAttribute("content", DEFAULTS.ogDescription);
    };
  }, [title, description, canonical, robots]);
};
