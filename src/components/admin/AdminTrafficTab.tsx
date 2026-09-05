import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

const RANGE_DAYS = 30;
// Supabase's PostgREST layer caps how many rows a single request can
// return — 1000 by default, and this project has no override in
// supabase/config.toml, so that default almost certainly applies (couldn't
// get a live HTTP confirmation of the exact number — the service-role key
// here is Supabase's newer non-JWT format, which doesn't work as a Bearer
// token for a direct REST probe). Rather than bet the fix on that number
// being exactly right, PAGE_SIZE stays well under it: as long as this is
// <= the server's real cap, .range(from, from+PAGE_SIZE-1) always returns
// exactly what's asked for except on the genuinely last page, so
// "data.length < PAGE_SIZE" is a reliable stop signal regardless of what
// the true cap actually is. This is what actually broke the chart before:
// a single unpaginated, ascending-order request silently truncated to the
// OLDEST rows in range and never reached anything recent.
export const PAGE_SIZE = 500;

export type PageViewRow = { path: string; referrer: string | null; visitor_id: string; created_at: string };
type DailyPoint = { day: string; label: string; pageviews: number; visitors: number };
type CountEntry = { key: string; count: number };

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

const buildDailySeries = (rows: PageViewRow[]): DailyPoint[] => {
  const byDay = new Map<string, { pageviews: number; visitors: Set<string> }>();
  for (const row of rows) {
    const key = dayKey(new Date(row.created_at));
    if (!byDay.has(key)) byDay.set(key, { pageviews: 0, visitors: new Set() });
    const entry = byDay.get(key)!;
    entry.pageviews++;
    entry.visitors.add(row.visitor_id);
  }

  const points: DailyPoint[] = [];
  const today = new Date();
  for (let i = RANGE_DAYS - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    const entry = byDay.get(key);
    points.push({
      day: key,
      label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      pageviews: entry?.pageviews ?? 0,
      visitors: entry ? entry.visitors.size : 0,
    });
  }
  return points;
};

const topCounts = (values: (string | null)[], limit: number): CountEntry[] => {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
};

const isExternalReferrer = (referrer: string) => {
  try {
    return new URL(referrer).host !== window.location.host;
  } catch {
    return false;
  }
};

const ARTIST_PATH_PATTERN = /^\/artists\/([^/]+)(\/.*)?$/;
const PRODUCT_PATH_PATTERN = /^\/product\/([^/]+)$/;

// page_views.path is the raw route, so an artist's bio/shop/reviews page or
// a product page shows up as a bare uuid (/artists/<uuid>, /product/<uuid>,
// ...) — not useful to a human glancing at this tab. Swaps the id segment
// for the artist's name or the item's title wherever it's known, leaving
// the path untouched (including for any other route shape) when it isn't.
export const resolvePageLabel = (
  path: string,
  artistNames: Map<string, string>,
  itemTitles: Map<string, string>,
): string => {
  const artistMatch = path.match(ARTIST_PATH_PATTERN);
  if (artistMatch) {
    const [, id, rest] = artistMatch;
    const name = artistNames.get(id);
    return name ? `/artists/${name}${rest ?? ""}` : path;
  }

  const productMatch = path.match(PRODUCT_PATH_PATTERN);
  if (productMatch) {
    const [, id] = productMatch;
    const title = itemTitles.get(id);
    return title ? `/product/${title}` : path;
  }

  return path;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Minimal shape of the chained supabase query builder this needs — just
// enough to mock in a test without pulling in the real client.
export interface PageViewsQuery {
  gte(col: string, value: string): PageViewsQuery;
  order(col: string, opts: { ascending: boolean }): PageViewsQuery;
  range(from: number, to: number): PromiseLike<{ data: PageViewRow[] | null; error: { message: string } | null }>;
}
export interface PageViewsClient {
  from(table: string): { select(cols: string): PageViewsQuery };
}

// Pages through every row in [since, now] via .range() rather than trusting
// a single request to return everything — Supabase's PostgREST layer caps a
// single request at PAGE_SIZE rows by default, and with ascending order that
// silently truncates to the OLDEST rows in range, never reaching anything
// recent. This is what actually broke the chart: it didn't error, it just
// quietly returned a stale-looking subset.
export async function fetchAllPageViews(
  client: PageViewsClient,
  since: string,
): Promise<{ rows: PageViewRow[]; error: string | null }> {
  const allRows: PageViewRow[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await client
      .from("page_views")
      .select("path, referrer, visitor_id, created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) return { rows: allRows, error: error.message };
    if (!data || data.length === 0) break;

    allRows.push(...data);
    if (data.length < PAGE_SIZE) break; // last page
    from += PAGE_SIZE;
  }
  return { rows: allRows, error: null };
}

const AdminTrafficTab = () => {
  const [rows, setRows] = useState<PageViewRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  // Empty (not null) by default so resolvePageLabel just falls back to the
  // raw path until these load, instead of needing their own loading gate.
  const [artistNames, setArtistNames] = useState<Map<string, string>>(new Map());
  const [itemTitles, setItemTitles] = useState<Map<string, string>>(new Map());

  const fetchTraffic = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    const since = new Date(Date.now() - RANGE_DAYS * 24 * 60 * 60 * 1000).toISOString();

    const { rows: fetchedRows, error } = await fetchAllPageViews(supabase, since);
    setRows(fetchedRows);
    setFetchError(error);
    setLoading(false);
  }, []);

  useEffect(() => { if (!rows) fetchTraffic(); }, [rows, fetchTraffic]);

  useEffect(() => {
    // Same admin_profiles_directory() RPC the rest of the admin dashboard
    // already uses for this — one call gets every artist's name, no new
    // grants/RLS needed. Best-effort: if it fails, paths just show raw ids,
    // same as before this feature existed.
    supabase.rpc("admin_profiles_directory").then(({ data, error }) => {
      if (error || !data) return;
      const names = new Map<string, string>();
      for (const artist of data as { id: string; full_name: string | null; store_name: string | null }[]) {
        const label = artist.full_name || artist.store_name;
        if (label) names.set(artist.id, label);
      }
      setArtistNames(names);
    });

    // items is publicly readable (the whole catalog is browsable
    // unauthenticated) — no RPC needed, and deliberately not scoped to
    // status = 'active' since traffic history can include items that have
    // since sold out or been taken down.
    supabase.from("items").select("id, title").then(({ data, error }) => {
      if (error || !data) return;
      const titles = new Map<string, string>();
      for (const item of data as { id: string; title: string | null }[]) {
        if (item.title) titles.set(item.id, item.title);
      }
      setItemTitles(titles);
    });
  }, []);

  if (loading || !rows) {
    return <p className="text-sm text-gray-600 text-center py-16">Loading traffic data…</p>;
  }

  if (fetchError) {
    return <p className="text-sm text-red-600 text-center py-16">Couldn't load traffic data: {fetchError}</p>;
  }

  const daily = buildDailySeries(rows);
  const totalPageviews = rows.length;
  const uniqueVisitors = new Set(rows.map((r) => r.visitor_id)).size;
  const avgPerVisitor = uniqueVisitors > 0 ? (totalPageviews / uniqueVisitors).toFixed(1) : "0";
  const topPages = topCounts(rows.map((r) => resolvePageLabel(r.path, artistNames, itemTitles)), 10);
  const topReferrers = topCounts(
    rows.map((r) => r.referrer).filter((r): r is string => !!r && isExternalReferrer(r)),
    10
  );

  const since24h = Date.now() - DAY_MS;
  const last24hRows = rows.filter((r) => new Date(r.created_at).getTime() >= since24h);
  const last24hPageviews = last24hRows.length;
  const last24hVisitors = new Set(last24hRows.map((r) => r.visitor_id)).size;
  const last24hTopPages = topCounts(last24hRows.map((r) => resolvePageLabel(r.path, artistNames, itemTitles)), 10);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Pageviews", note: `last ${RANGE_DAYS} days`, value: totalPageviews.toLocaleString() },
          { label: "Unique Visitors", note: `last ${RANGE_DAYS} days`, value: uniqueVisitors.toLocaleString() },
          { label: "Pages / Visitor", note: "average", value: avgPerVisitor },
        ].map(({ label, note, value }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
            <p className="text-xs text-gray-600 mb-1">{label}</p>
            <p className="text-2xl font-bold text-gray-800">{value}</p>
            <p className="text-xs text-gray-500 mt-0.5">{note}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Traffic over time</h2>
        {totalPageviews === 0 ? (
          <p className="text-sm text-gray-600 text-center py-16">No traffic recorded yet.</p>
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="pageviews" stroke="#4A90A4" name="Pageviews" activeDot={{ r: 6 }} />
                <Line type="monotone" dataKey="visitors" stroke="#A9D6E5" name="Unique Visitors" activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-6">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-800">Last 24 Hours</h2>
          <p className="text-xs text-gray-500">
            {last24hPageviews.toLocaleString()} pageviews · {last24hVisitors.toLocaleString()} unique visitors
          </p>
        </div>
        {last24hTopPages.length === 0 ? (
          <p className="text-sm text-gray-600 text-center py-8">No traffic in the last 24 hours.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-100">
                <th className="text-left pb-2 font-medium">Path</th>
                <th className="text-right pb-2 font-medium">Views</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {last24hTopPages.map((p) => (
                <tr key={p.key} className="hover:bg-gray-50/50">
                  <td className="py-2 pr-4 text-gray-700 truncate max-w-[220px]">{p.key}</td>
                  <td className="py-2 text-right text-gray-600">{p.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-100 p-6">
          <h2 className="text-base font-semibold text-gray-800 mb-4">Top Pages</h2>
          {topPages.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-8">No page data yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-100">
                  <th className="text-left pb-2 font-medium">Path</th>
                  <th className="text-right pb-2 font-medium">Views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {topPages.map((p) => (
                  <tr key={p.key} className="hover:bg-gray-50/50">
                    <td className="py-2 pr-4 text-gray-700 truncate max-w-[220px]">{p.key}</td>
                    <td className="py-2 text-right text-gray-600">{p.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-6">
          <h2 className="text-base font-semibold text-gray-800 mb-4">Top Referrers</h2>
          {topReferrers.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-8">No external referrers yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-100">
                  <th className="text-left pb-2 font-medium">Referrer</th>
                  <th className="text-right pb-2 font-medium">Visits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {topReferrers.map((r) => (
                  <tr key={r.key} className="hover:bg-gray-50/50">
                    <td className="py-2 pr-4 text-gray-700 truncate max-w-[220px]">
                      {(() => { try { return new URL(r.key).host; } catch { return r.key; } })()}
                    </td>
                    <td className="py-2 text-right text-gray-600">{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminTrafficTab;
