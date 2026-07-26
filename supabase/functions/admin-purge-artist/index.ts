import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

    return new Response(JSON.stringify({ success: true }), {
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
