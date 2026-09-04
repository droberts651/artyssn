import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
// Pinned to 1.3.0, not the 1.4.0 latest — 1.4.0's bundled WASM fails to
// instantiate on the Deno runtime version this project currently uses
// ("Import 'env' not a dependency"); verified 1.3.0 works end-to-end
// against a real stored image before picking this version.
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
import { captureException } from "../_shared/sentry.ts";
import { verifyCronBearer } from "../_shared/cronAuth.ts";

// ─── Tunables ────────────────────────────────────────────────────────────────
const BUCKET = "item-media";
const RETURN_WINDOW_DAYS = 14; // must match ReturnsExchangesPage.tsx's stated policy
const MAX_WIDTH = 800;         // half the 1600px working resolution used at upload time
const JPEG_QUALITY = 75;
const BATCH_LIMIT = 20;        // keep each run bounded; the daily cron just picks up more next time

// Return statuses that mean the return is actually settled (no refund risk left).
// Anything else (including status strings we don't recognize) is treated as
// still-open, per the "when in doubt, leave it alone" guardrail.
const RETURN_RESOLVED_STATUSES = ["denied", "refunded"];

type CandidateItem = {
  id: string;
  artist_id: string;
  image_url: string | null;
  video_url: string | null;
};

type EligibilityResult = { eligible: true } | { eligible: false; reason: string };

function storagePathFromUrl(url: string): string | null {
  const marker = `/object/public/${BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

// Recompresses a single image already in storage to a smaller max width/quality,
// uploading the result to a NEW path. Returns null on any failure — callers must
// not touch the DB or delete the original unless this succeeds.
async function recompressImage(
  supabase: SupabaseClient,
  artistId: string,
  originalUrl: string,
): Promise<{ newUrl: string; oldPath: string } | null> {
  const oldPath = storagePathFromUrl(originalUrl);
  if (!oldPath) {
    console.error(`Could not parse storage path from URL: ${originalUrl}`);
    return null;
  }

  const { data: blob, error: downloadError } = await supabase.storage.from(BUCKET).download(oldPath);
  if (downloadError || !blob) {
    console.error(`Download failed for ${oldPath}:`, downloadError?.message);
    return null;
  }

  let image: Image;
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    image = await Image.decode(bytes);
  } catch (err) {
    console.error(`Decode failed for ${oldPath}:`, err instanceof Error ? err.message : err);
    return null;
  }

  if (image.width > MAX_WIDTH) {
    image.resize(MAX_WIDTH, Image.RESIZE_AUTO);
  }

  let encoded: Uint8Array;
  try {
    encoded = await image.encodeJPEG(JPEG_QUALITY);
  } catch (err) {
    console.error(`Encode failed for ${oldPath}:`, err instanceof Error ? err.message : err);
    return null;
  }

  const newPath = `images/${artistId}/${Date.now()}-${Math.random().toString(36).slice(2)}-archived.jpg`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(newPath, encoded, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
    upsert: false,
  });
  if (uploadError) {
    console.error(`Upload failed for ${newPath}:`, uploadError.message);
    return null;
  }

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(newPath);
  return { newUrl: pub.publicUrl, oldPath };
}

// All of these must hold before an item's media is touched. Any ambiguity
// resolves to "not eligible, skip" rather than guessing.
async function checkEligibility(supabase: SupabaseClient, item: CandidateItem): Promise<EligibilityResult> {
  const { data: orderItemRows, error: orderItemsError } = await supabase
    .from("order_items")
    .select("order_id, orders(id, status, delivered_at)")
    .eq("product_id", item.id);

  if (orderItemsError) {
    return { eligible: false, reason: `order lookup failed: ${orderItemsError.message}` };
  }

  if (!orderItemRows || orderItemRows.length === 0) {
    return { eligible: false, reason: "no order history found for this item" };
  }

  type Row = { order_id: string; orders: { id: string; status: string; delivered_at: string | null } | null };
  const rows = orderItemRows as unknown as Row[];

  const delivered = rows
    .filter((r) => r.orders?.delivered_at)
    .map((r) => ({ orderId: r.order_id, deliveredAt: new Date(r.orders!.delivered_at!) }));

  if (delivered.length === 0) {
    return { eligible: false, reason: "no delivered order found yet" };
  }

  delivered.sort((a, b) => b.deliveredAt.getTime() - a.deliveredAt.getTime());
  const mostRecent = delivered[0];

  const daysSinceDelivery = (Date.now() - mostRecent.deliveredAt.getTime()) / (24 * 60 * 60 * 1000);
  if (daysSinceDelivery < RETURN_WINDOW_DAYS) {
    return {
      eligible: false,
      reason: `within ${RETURN_WINDOW_DAYS}-day return window (delivered ${mostRecent.deliveredAt.toISOString()})`,
    };
  }

  // Multi-artist orders share a single orders row for tracking/delivered_at even
  // though each artist ships their own package separately — that delivered_at
  // can't be reliably attributed to this specific item's parcel in that case.
  const { data: sameOrderItems, error: sameOrderError } = await supabase
    .from("order_items")
    .select("artist_id")
    .eq("order_id", mostRecent.orderId);

  if (sameOrderError) {
    return { eligible: false, reason: `order composition lookup failed: ${sameOrderError.message}` };
  }

  const distinctArtists = new Set((sameOrderItems ?? []).map((r: { artist_id: string | null }) => r.artist_id));
  if (distinctArtists.size > 1) {
    return {
      eligible: false,
      reason: "most recent delivery is on a multi-artist order — delivery date not reliably attributable to this item",
    };
  }

  // No open return anywhere across this item's order history — a return_requests
  // row only references order_id (not a specific item), so any unresolved return
  // on any order that ever contained this item is treated as blocking.
  const orderIds = [...new Set(rows.map((r) => r.order_id))];
  const { data: returnRows, error: returnsError } = await supabase
    .from("return_requests")
    .select("id, status")
    .in("order_id", orderIds);

  if (returnsError) {
    return { eligible: false, reason: `return lookup failed: ${returnsError.message}` };
  }
  const hasOpenReturn = (returnRows ?? []).some(
    (r: { status: string }) => !RETURN_RESOLVED_STATUSES.includes(r.status)
  );
  if (hasOpenReturn) {
    return { eligible: false, reason: "open return request exists for this item's order history" };
  }

  return { eligible: true };
}

async function processItem(supabase: SupabaseClient, item: CandidateItem): Promise<void> {
  const { data: galleryRows, error: imagesError } = await supabase
    .from("item_images")
    .select("id, url, is_cover")
    .eq("item_id", item.id);

  if (imagesError) throw new Error(`Failed to load item_images: ${imagesError.message}`);

  const rows = galleryRows ?? [];
  const recompressedOldPaths: string[] = [];
  const rowUpdates: { id: string; newUrl: string }[] = [];
  let newCoverUrl: string | null = null;

  for (const row of rows) {
    const result = await recompressImage(supabase, item.artist_id, row.url);
    if (!result) throw new Error(`Failed to recompress item_images row ${row.id}`);
    recompressedOldPaths.push(result.oldPath);
    rowUpdates.push({ id: row.id, newUrl: result.newUrl });
    if (row.is_cover || row.url === item.image_url) newCoverUrl = result.newUrl;
  }

  // Legacy items predating item_images (cover stored only on items.image_url).
  if (rows.length === 0 && item.image_url) {
    const result = await recompressImage(supabase, item.artist_id, item.image_url);
    if (!result) throw new Error("Failed to recompress standalone cover image_url");
    recompressedOldPaths.push(result.oldPath);
    newCoverUrl = result.newUrl;
  }

  // Commit the items row first — this is the single source of truth for the
  // cover image, video, and archive flag. Nothing is deleted until this succeeds.
  const itemUpdate: Record<string, unknown> = { media_archived_at: new Date().toISOString() };
  if (newCoverUrl) itemUpdate.image_url = newCoverUrl;
  if (item.video_url) itemUpdate.video_url = null;

  const { error: itemUpdateError } = await supabase.from("items").update(itemUpdate).eq("id", item.id);
  if (itemUpdateError) throw new Error(`Failed to update items row: ${itemUpdateError.message}`);

  // Gallery rows are secondary — log and continue rather than fail the whole
  // item if one row's update fails; items.image_url is already correct.
  for (const u of rowUpdates) {
    const { error } = await supabase.from("item_images").update({ url: u.newUrl }).eq("id", u.id);
    if (error) console.error(`Failed to update item_images row ${u.id}:`, error.message);
  }

  // Only now that no DB row references them can the old originals be removed.
  if (recompressedOldPaths.length > 0) {
    const { error } = await supabase.storage.from(BUCKET).remove(recompressedOldPaths);
    if (error) console.error(`Failed to delete old image originals for item ${item.id}:`, error.message);
  }

  // video_url is already null in the DB at this point — if the storage delete
  // fails, the reference is still consistent (no video), just an orphaned file
  // to clean up later, which is the safe failure direction.
  if (item.video_url) {
    const videoPath = storagePathFromUrl(item.video_url);
    if (videoPath) {
      const { error } = await supabase.storage.from(BUCKET).remove([videoPath]);
      if (error) console.warn(`Failed to delete video for item ${item.id} (now orphaned):`, error.message);
    }
  }
}

serve(async (req) => {
  // Fails closed: a missing CRON_SECRET rejects every request rather than
  // leaving this open — this endpoint deletes media, so an unauthenticated
  // instance is destructive, not just inconvenient.
  if (!(await verifyCronBearer(req))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // No is_addon filter here on purpose — add-ons are just items rows, and a
  // sold-out add-on is exactly as eligible as a sold-out regular listing.
  const { data: candidates, error: candidatesError } = await supabase
    .from("items")
    .select("id, artist_id, image_url, video_url")
    .eq("quantity", 0)
    .eq("status", "sold_out")
    .eq("keep_full_quality", false)
    .is("media_archived_at", null)
    .order("created_at", { ascending: true })
    .limit(BATCH_LIMIT);

  if (candidatesError) {
    await captureException(candidatesError, { function: "archive-sold-out-media" });
    console.error("Failed to fetch candidate items:", candidatesError.message);
    return new Response(JSON.stringify({ error: candidatesError.message }), { status: 500 });
  }

  if (!candidates || candidates.length === 0) {
    console.log("No candidate items for media cleanup");
    return new Response(JSON.stringify({ processed: [], skipped: [], failed: [] }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  }

  const results: {
    processed: string[];
    skipped: { id: string; reason: string }[];
    failed: { id: string; error: string }[];
  } = { processed: [], skipped: [], failed: [] };

  for (const item of candidates as CandidateItem[]) {
    try {
      const eligibility = await checkEligibility(supabase, item);
      if (!eligibility.eligible) {
        results.skipped.push({ id: item.id, reason: eligibility.reason });
        continue;
      }

      await processItem(supabase, item);
      results.processed.push(item.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await captureException(err, { function: "archive-sold-out-media", itemId: item.id });
      console.error(`Media cleanup failed for item ${item.id}:`, message);
      results.failed.push({ id: item.id, error: message });
    }
  }

  console.log("Sold-out media cleanup run complete:", JSON.stringify(results));

  return new Response(JSON.stringify(results), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
});
