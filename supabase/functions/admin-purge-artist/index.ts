import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { decodeAal } from "../_shared/decodeAal.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// deno-lint-ignore no-explicit-any
type SupabaseAdmin = any; // createClient()'s inferred type varies per call site enough that
// a ReturnType<typeof createClient> alias doesn't structurally match it here.

// Lists every file directly under folderPath, paginating in case a single
// artist somehow has more than one page of uploads — list() doesn't warn you
// if it silently truncated, so this keeps requesting pages until one comes
// back short. Folder structure here is flat (verified against the actual
// upload paths in CreateItemForm.tsx / EditItemForm.tsx / AddonItemForm.tsx /
// ArtistDashboard.tsx — no per-item subfolder nesting), but pseudo-folder
// entries (id === null) are skipped defensively anyway rather than assumed
// away.
async function listAllFiles(supabaseAdmin: SupabaseAdmin, bucket: string, folderPath: string): Promise<string[]> {
  const paths: string[] = [];
  const limit = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await supabaseAdmin.storage.from(bucket).list(folderPath, { limit, offset });
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const entry of data) {
      if (entry.id === null) continue; // pseudo-folder entry, not a real file
      paths.push(`${folderPath}/${entry.name}`);
    }
    if (data.length < limit) break;
    offset += limit;
  }
  return paths;
}

// Removes every file under this artist's folder(s) in one bucket.
// item-media splits into several folder-type/{artistId} prefixes (the type
// prefix comes before the artist id, not after — see ITEM_MEDIA_FOLDER_TYPES
// below), so it takes a list of prefixes to check rather than a single one;
// artist-banners passes just [artistId] since its files sit directly at
// {artistId}/filename.
async function purgeArtistFiles(
  supabaseAdmin: SupabaseAdmin,
  bucket: string,
  folderPaths: string[],
  artistId: string,
): Promise<{ bucket: string; removed: number; error: string | null }> {
  try {
    const allPaths: string[] = [];
    for (const folderPath of folderPaths) {
      allPaths.push(...(await listAllFiles(supabaseAdmin, bucket, folderPath)));
    }
    if (allPaths.length === 0) return { bucket, removed: 0, error: null };

    // Chunk the remove() calls too — same "don't assume one call gets
    // everything" caution as the listing side.
    const chunkSize = 1000;
    let removed = 0;
    for (let i = 0; i < allPaths.length; i += chunkSize) {
      const chunk = allPaths.slice(i, i + chunkSize);
      const { data, error } = await supabaseAdmin.storage.from(bucket).remove(chunk);
      if (error) throw error;
      removed += data?.length ?? chunk.length;
    }
    return { bucket, removed, error: null };
  } catch (err) {
    await captureException(err, { function: "admin-purge-artist", context: `storage cleanup (${bucket})`, artistId });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return { bucket, removed: 0, error: message };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    // Auth — admin only
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role !== "admin") throw new Error("Admin access required");

    // Password-only (aal1) isn't enough here even for a real admin — that's
    // exactly the threat MFA exists to cover. See _shared/decodeAal.ts.
    if (decodeAal(token) !== "aal2") {
      throw new Error("This action requires two-factor authentication. Please sign in again with your authenticator code.");
    }

    const { artistId, confirmName, reason } = await req.json();
    if (!artistId) throw new Error("Missing artistId");

    // Type-to-confirm check happens here too, not just in the UI — a raw API call
    // without the UI's confirmation step must not be able to skip it.
    const { data: artistProfile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", artistId)
      .single();
    const expectedName = (artistProfile?.full_name || "").trim().toLowerCase();
    if (!confirmName || confirmName.trim().toLowerCase() !== expectedName) {
      throw new Error("Confirmation text didn't match the artist's name — nothing was deleted.");
    }

    // Snapshot identity before any rows are deleted — profile and auth row both
    // disappear during the purge, so we must capture them now.
    let snapshotEmail: string | null = null;
    try {
      const { data: authData } = await supabaseAdmin.auth.admin.getUserById(artistId);
      snapshotEmail = (authData as { user?: { email?: string } } | null)?.user?.email ?? null;
    } catch { /* non-fatal — snapshot best-effort */ }
    const snapshotName = (artistProfile?.full_name || "").trim() || null;

    // Runs the whole cascade (items, orders that turn out to be entirely theirs,
    // reviews, messages, forum activity, etc.) as one transaction — see the
    // admin_purge_artist migration for exactly what it touches.
    const { error: purgeError } = await supabaseAdmin.rpc("admin_purge_artist", {
      p_artist_id: artistId,
    });
    if (purgeError) throw purgeError;

    // Database rows are gone, but nothing above touches Supabase Storage —
    // both buckets key every upload by this artist's own id, so clearing
    // their folder(s) doesn't need per-item path mapping. Best-effort: a
    // storage failure here must not undo (or block reporting) the database
    // purge, which already succeeded and is the more consequential part.
    // Every top-level folder-type prefix item-media is ever uploaded under —
    // verified against each actual upload call site (CreateItemForm.tsx,
    // EditItemForm.tsx, AddonItemForm.tsx: images/videos; ArtistStoriesPage.tsx:
    // stories; StoryBlockEditor.tsx: story-images/story-videos). Missing one
    // here means files silently orphaned again, same bug this fix exists for.
    const ITEM_MEDIA_FOLDER_TYPES = ["images", "videos", "stories", "story-images", "story-videos"];
    const storageResults = await Promise.all([
      purgeArtistFiles(
        supabaseAdmin,
        "item-media",
        ITEM_MEDIA_FOLDER_TYPES.map((folder) => `${folder}/${artistId}`),
        artistId,
      ),
      purgeArtistFiles(supabaseAdmin, "artist-banners", [artistId], artistId),
    ]);
    const storageSummary = storageResults
      .map((r) => `${r.bucket}: ${r.removed} file${r.removed === 1 ? "" : "s"} removed`)
      .join(", ");
    const storageErrors = storageResults.filter((r) => r.error);

    // Log before deleting the auth row so the UUID is still a valid FK at insert
    // time. The ON DELETE SET NULL on the log table will null it out afterward,
    // but the snapshot fields (name, email) survive the hard delete.
    try {
      await supabaseAdmin.from("account_deletion_log").insert({
        action: "hard_delete",
        target_user_id: artistId,
        admin_id: user.id,
        reason: reason?.trim() || null,
        target_user_name:  snapshotName,
        target_user_email: snapshotEmail,
      });
    } catch (logErr) {
      await captureException(logErr, { function: "admin-purge-artist", context: "audit log insert" });
    }

    // The profile row is gone at this point; the actual login has to be removed
    // separately since that lives outside the public schema.
    const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(artistId);
    if (authDeleteError) throw authDeleteError;

    return new Response(JSON.stringify({
      success: true,
      storageCleanup: storageSummary,
      storageCleanupWarning: storageErrors.length > 0
        ? `Storage cleanup had errors — check the ${storageErrors.map((r) => r.bucket).join(" and ")} bucket(s) manually: ${storageErrors.map((r) => `${r.bucket}: ${r.error}`).join("; ")}`
        : undefined,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "admin-purge-artist" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
