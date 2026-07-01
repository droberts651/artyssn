import { supabase } from "./supabaseClient";

// items.artist_id and artist_accounts.user_id both reference profiles.id independently —
// there's no FK between items and artist_accounts, so this can't be a single embedded
// select. Filters out items belonging to artists whose shop isn't published yet.
export async function filterToPublishedShops<T extends { artist_id: string }>(items: T[]): Promise<T[]> {
  if (items.length === 0) return items;

  const artistIds = [...new Set(items.map((i) => i.artist_id))];
  const { data } = await supabase
    .from("artist_accounts")
    .select("user_id, is_shop_published")
    .in("user_id", artistIds);

  const published = new Set(
    (data || []).filter((a) => a.is_shop_published).map((a) => a.user_id)
  );

  return items.filter((i) => published.has(i.artist_id));
}
