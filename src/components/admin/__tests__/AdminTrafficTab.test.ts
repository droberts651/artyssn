// @vitest-environment jsdom
// (environmentMatchGlobs didn't reliably apply per-file in this vitest
// version — this docblock directive is vitest's documented, guaranteed
// per-file override. Needed because importing AdminTrafficTab.tsx
// transitively imports supabaseClient.ts, which reads localStorage at
// module load time.)
import { describe, it, expect } from "vitest";
import { fetchAllPageViews, resolvePageLabel, filterRowsSince, PAGE_SIZE, type PageViewRow, type PageViewsClient } from "../AdminTrafficTab";

function makeRow(daysAgo: number, path = "/"): PageViewRow {
  const created = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  return { path, referrer: null, visitor_id: `visitor-${daysAgo}`, created_at: created };
}

// A mock client whose .range() serves rows out of a fixed array, paginated
// exactly like PostgREST would — this is what proves the fetch actually
// pages through everything instead of trusting one request.
function makeMockClient(allRows: PageViewRow[], errorOnPage?: number) {
  let callCount = 0;
  const client: PageViewsClient = {
    from: (_table: string) => ({
      select: (_cols: string) => {
        const query = {
          gte: (_col: string, _value: string) => query,
          order: (_col: string, _opts: { ascending: boolean }) => query,
          range: (from: number, to: number) => {
            callCount++;
            if (errorOnPage !== undefined && callCount === errorOnPage) {
              return Promise.resolve({ data: null, error: { message: "simulated DB error" } });
            }
            return Promise.resolve({ data: allRows.slice(from, to + 1), error: null });
          },
        };
        return query;
      },
    }),
  };
  return { client, getCallCount: () => callCount };
}

describe("fetchAllPageViews", () => {
  it("returns every row without pagination when under one page", async () => {
    const rows = [makeRow(2), makeRow(1), makeRow(0)];
    const { client } = makeMockClient(rows);
    const result = await fetchAllPageViews(client, new Date(0).toISOString());
    expect(result.error).toBeNull();
    expect(result.rows).toHaveLength(3);
  });

  it("pages through and returns recent rows that a single unpaginated request would have missed", async () => {
    // This is the actual bug: a full page of old rows plus 3 recent ones,
    // ordered ascending — a single unpaginated request (PostgREST's row
    // cap) would return only the first page and never reach the recent
    // ones. fetchAllPageViews must not stop there. Sized off the real
    // PAGE_SIZE rather than a hardcoded number so this stays correct if
    // that constant ever changes.
    const oldRows = Array.from({ length: PAGE_SIZE }, (_, i) => makeRow(30 - i / (PAGE_SIZE / 30))); // spread across the range, oldest first
    const recentRows = [makeRow(2, "/checkout"), makeRow(1, "/checkout"), makeRow(0, "/checkout")];
    const allRows = [...oldRows, ...recentRows];

    const { client, getCallCount } = makeMockClient(allRows);
    const result = await fetchAllPageViews(client, new Date(0).toISOString());

    expect(result.error).toBeNull();
    expect(result.rows).toHaveLength(PAGE_SIZE + 3);
    expect(getCallCount()).toBe(2); // one full page + one partial page (3)

    const paths = result.rows.map((r) => r.path);
    expect(paths.filter((p) => p === "/checkout")).toHaveLength(3);
  });

  it("stops immediately and returns nothing collected so far when a page errors", async () => {
    const rows = Array.from({ length: PAGE_SIZE }, (_, i) => makeRow(30 - i / (PAGE_SIZE / 30)));
    const { client } = makeMockClient(rows, 1); // error on the very first page
    const result = await fetchAllPageViews(client, new Date(0).toISOString());
    expect(result.error).toBe("simulated DB error");
    expect(result.rows).toHaveLength(0);
  });

  it("returns an empty result with no error when there's no data in range", async () => {
    const { client } = makeMockClient([]);
    const result = await fetchAllPageViews(client, new Date(0).toISOString());
    expect(result.error).toBeNull();
    expect(result.rows).toEqual([]);
  });
});

describe("resolvePageLabel", () => {
  const names = new Map([
    ["d937a7fb-7486-4d86-bdfa-d3a6713b88c9", "Jane Smith"],
  ]);
  const titles = new Map([
    ["00339436-c3c3-4f88-8a4d-813f40c3010b", "Hand-thrown Ceramic Bowl"],
  ]);
  const noTitles = new Map<string, string>();

  it("swaps a known artist id for their name on the bio page", () => {
    expect(resolvePageLabel("/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9", names, noTitles)).toBe("/artists/Jane Smith");
  });

  it("swaps a known artist id for their name on the shop page, keeping the /shop suffix", () => {
    expect(resolvePageLabel("/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9/shop", names, noTitles)).toBe("/artists/Jane Smith/shop");
  });

  it("swaps a known artist id for their name on the reviews page too", () => {
    expect(resolvePageLabel("/artists/d937a7fb-7486-4d86-bdfa-d3a6713b88c9/reviews", names, noTitles)).toBe("/artists/Jane Smith/reviews");
  });

  it("leaves an unknown artist id as-is rather than guessing", () => {
    expect(resolvePageLabel("/artists/00000000-0000-0000-0000-000000000000", names, noTitles)).toBe("/artists/00000000-0000-0000-0000-000000000000");
  });

  it("swaps a known product id for its title", () => {
    expect(resolvePageLabel("/product/00339436-c3c3-4f88-8a4d-813f40c3010b", names, titles)).toBe("/product/Hand-thrown Ceramic Bowl");
  });

  it("leaves an unknown product id as-is rather than guessing", () => {
    expect(resolvePageLabel("/product/00000000-0000-0000-0000-000000000000", names, titles)).toBe("/product/00000000-0000-0000-0000-000000000000");
  });

  it("leaves non-artist, non-product paths completely untouched", () => {
    expect(resolvePageLabel("/browse", names, titles)).toBe("/browse");
    expect(resolvePageLabel("/artists", names, titles)).toBe("/artists");
    expect(resolvePageLabel("/product/00339436-c3c3-4f88-8a4d-813f40c3010b/extra", names, titles))
      .toBe("/product/00339436-c3c3-4f88-8a4d-813f40c3010b/extra");
  });
});

describe("filterRowsSince", () => {
  const rows = [makeRow(29), makeRow(10), makeRow(6), makeRow(0.5), makeRow(0.1)];

  it("keeps only rows within the given number of days", () => {
    const result = filterRowsSince(rows, 7);
    expect(result).toHaveLength(3);
    expect(result.every((r) => new Date(r.created_at).getTime() >= Date.now() - 7 * 24 * 60 * 60 * 1000)).toBe(true);
  });

  it("narrows further for a 1-day window", () => {
    const result = filterRowsSince(rows, 1);
    expect(result).toHaveLength(2);
  });

  it("returns everything when the window covers all rows", () => {
    expect(filterRowsSince(rows, 30)).toHaveLength(rows.length);
  });

  it("returns nothing when no rows fall in the window", () => {
    expect(filterRowsSince([], 7)).toEqual([]);
  });
});
