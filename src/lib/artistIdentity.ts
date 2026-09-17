import { supabase } from "@/lib/supabaseClient";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

// /artists/:id accepts either the artist's shop slug (artist_accounts.slug,
// the normal case going forward) or their raw user id (legacy links from
// before shop slugs existed, or an artist who hasn't set up a shop yet).
// Resolves either form to the actual user id so callers can query
// profiles/items/etc. by id exactly as before.
export async function resolveArtistUserId(param: string): Promise<string | null> {
  if (isUuid(param)) return param;

  const { data } = await supabase
    .from("artist_accounts")
    .select("user_id")
    .eq("slug", param)
    .maybeSingle();

  return data?.user_id ?? null;
}
