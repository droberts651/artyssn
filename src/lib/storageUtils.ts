// Mirrors the storagePathFromUrl() helper in
// supabase/functions/archive-sold-out-media/index.ts — keep the parsing
// logic identical if either changes. Not directly imported by the edge
// function since Deno and the frontend build don't share a module
// resolution path here, so it's deliberately duplicated rather than fought.

/**
 * Parses a public Supabase Storage URL back into a bucket-relative path,
 * suitable for supabase.storage.from(bucket).remove([path]).
 *
 * Returns null if the URL doesn't contain the expected public-object marker
 * for the given bucket (e.g. it's already a bare path, or belongs to a
 * different bucket) — callers should skip deletion rather than guess.
 */
export function storagePathFromUrl(url: string, bucket: string): string | null {
  const marker = `/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}
