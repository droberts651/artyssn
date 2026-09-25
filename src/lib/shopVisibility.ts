import { supabase } from "./supabaseClient";

// items.artist_id and artist_accounts.user_id both reference profiles.id independently —
// there's no FK between items and artist_accounts, so this can't be a single embedded
// select. Filters out items belonging to artists whose shop isn't published, whose
// shop is currently on a break, or that are flagged exclude_from_discovery (e.g. the
// Playwright QA Test Shop — published so its direct shop URL works, but never surfaced
// to real customers).
export async function filterToPublishedShops<T extends { artist_id: string }>(items: T[]): Promise<T[]> {
  if (items.length === 0) return items;

  const artistIds = [...new Set(items.map((i) => i.artist_id))];
  const { data } = await supabase
    .from("artist_accounts")
    .select("user_id, is_shop_published, on_break, exclude_from_discovery")
    .in("user_id", artistIds);

  const visible = new Set(
    (data || [])
      .filter((a) => a.is_shop_published && !a.on_break && !a.exclude_from_discovery)
      .map((a) => a.user_id)
  );

  return items.filter((i) => visible.has(i.artist_id));
}
