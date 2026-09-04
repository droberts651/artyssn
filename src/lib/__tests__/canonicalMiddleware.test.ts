import { describe, it, expect } from "vitest";
import { isPubliclyIndexablePath, canonicalUrlFor, patchCanonicalTag } from "../canonicalMiddleware";

describe("isPubliclyIndexablePath", () => {
  it("allows every static path the sitemap declares public", () => {
    const staticPaths = [
      "/", "/browse", "/new-arrivals", "/categories", "/artists", "/sold",
      "/artist/sell", "/artist/apply", "/about-us", "/faq", "/contact-us",
      "/shipping-policy", "/privacy-policy", "/returns-policy", "/terms-of-service",
    ];
    for (const path of staticPaths) {
      expect(isPubliclyIndexablePath(path), path).toBe(true);
    }
  });

  it("allows dynamic content routes", () => {
    expect(isPubliclyIndexablePath("/product/00339436-c3c3-4f88-8a4d-813f40c3010b")).toBe(true);
    expect(isPubliclyIndexablePath("/categories/Woodworking")).toBe(true);
    expect(isPubliclyIndexablePath("/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9")).toBe(true);
    expect(isPubliclyIndexablePath("/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9/shop")).toBe(true);
    expect(isPubliclyIndexablePath("/stories/about-walnut-oil-finish")).toBe(true);
  });

  it("normalizes a trailing slash the same way React Router does", () => {
    expect(isPubliclyIndexablePath("/browse/")).toBe(true);
    expect(isPubliclyIndexablePath("/product/abc123/")).toBe(true);
  });

  // The whole point of the allowlist: these must stay false, or the fix
  // would make Google start trying to index private/functional pages that
  // are currently (accidentally) shielded by the very bug being fixed.
  it("rejects private/functional pages not declared in the sitemap", () => {
    const privatePaths = [
      "/checkout", "/cart", "/auth", "/admin/dashboard", "/artist/dashboard",
      "/artist/orders", "/orders", "/artist/apply/reply", "/artists/abc/reviews",
      "/mfa-reset/confirm",
    ];
    for (const path of privatePaths) {
      expect(isPubliclyIndexablePath(path), path).toBe(false);
    }
  });

  it("doesn't let a private path pattern-match by accident (e.g. a near-miss segment)", () => {
    expect(isPubliclyIndexablePath("/products/abc")).toBe(false); // plural, not a real route
    expect(isPubliclyIndexablePath("/artist/sell/edit")).toBe(false);
  });
});

describe("canonicalUrlFor", () => {
  it("builds the canonical URL for the homepage", () => {
    expect(canonicalUrlFor("/")).toBe("https://artyssn.com/");
  });

  it("builds the canonical URL for a static page", () => {
    expect(canonicalUrlFor("/browse")).toBe("https://artyssn.com/browse");
  });

  it("builds the canonical URL for a dynamic page, matching what useDocumentMeta already sets client-side", () => {
    expect(canonicalUrlFor("/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9/shop"))
      .toBe("https://artyssn.com/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9/shop");
  });

  it("normalizes a trailing slash", () => {
    expect(canonicalUrlFor("/browse/")).toBe("https://artyssn.com/browse");
  });
});

describe("patchCanonicalTag", () => {
  it("replaces the canonical tag's href with the given URL", () => {
    const html = `<head><link rel="canonical" href="https://artyssn.com/" /></head>`;
    const patched = patchCanonicalTag(html, "https://artyssn.com/browse");
    expect(patched).toBe(`<head><link rel="canonical" href="https://artyssn.com/browse" /></head>`);
  });

  it("only touches the canonical tag, leaving the rest of the document untouched", () => {
    const html = `<title>Artyssn</title><link rel="canonical" href="https://artyssn.com/" /><meta name="description" content="x" />`;
    const patched = patchCanonicalTag(html, "https://artyssn.com/faq");
    expect(patched).toContain("<title>Artyssn</title>");
    expect(patched).toContain(`<meta name="description" content="x" />`);
    expect(patched).toContain(`href="https://artyssn.com/faq"`);
  });

  it("returns the input unchanged if no canonical tag is present", () => {
    const html = `<head><title>No canonical here</title></head>`;
    expect(patchCanonicalTag(html, "https://artyssn.com/browse")).toBe(html);
  });
});
