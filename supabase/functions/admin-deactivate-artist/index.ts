import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { decodeAal } from "../_shared/decodeAal.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Effectively permanent — GoTrue's ban_duration wants a duration string, not "forever".
const PERMANENT_BAN = "876000h"; // ~100 years

async function snapshotArtist(supabaseAdmin: ReturnType<typeof createClient>, artistId: string) {
  try {
    const [{ data: artistProfile }, { data: authData }] = await Promise.all([
      supabaseAdmin.from("profiles").select("full_name").eq("id", artistId).single(),
      supabaseAdmin.auth.admin.getUserById(artistId),
    ]);
    return {
      target_user_name:  (artistProfile as { full_name: string | null } | null)?.full_name ?? null,
      target_user_email: (authData as { user?: { email?: string } } | null)?.user?.email ?? null,
    };
  } catch {
    return { target_user_name: null, target_user_email: null };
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

    const { artistId, action, reason } = await req.json();
    if (!artistId || !action) throw new Error("Missing artistId or action");

    if (action === "deactivate") {
      if (!reason || !reason.trim()) {
        throw new Error("A reason is required to deactivate an artist");
      }

      const snapshot = await snapshotArtist(supabaseAdmin, artistId);

      // Suspend the shop (also forces is_shop_published false — the artist's own
      // RLS policy blocks them from setting it back to true while admin_suspended).
      const { error: acctError } = await supabaseAdmin
        .from("artist_accounts")
        .update({
          admin_suspended: true,
          is_shop_published: false,
          admin_suspended_reason: reason.trim(),
          admin_suspended_at: new Date().toISOString(),
          admin_suspended_by: user.id,
          account_deactivated_at: new Date().toISOString(),
          account_deactivated_by: user.id,
        })
        .eq("user_id", artistId);
      if (acctError) throw acctError;

      // Soft-delete their active listings — reuses the status column every public
      // query already gates on, so nothing else needs to change to hide them.
      // Historical order_items rows still resolve correctly since the item row itself
      // is untouched, just no longer publicly visible.
      const { error: itemsError } = await supabaseAdmin
        .from("items")
        .update({ status: "removed_by_admin" })
        .eq("artist_id", artistId)
        .eq("status", "active");
      if (itemsError) throw itemsError;

      // Lock them out of login entirely.
      const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(artistId, {
        ban_duration: PERMANENT_BAN,
      });
      if (banError) throw banError;

      const logPayload = {
        action: "soft_delete",
        target_user_id: artistId,
        admin_id: user.id,
        reason: reason.trim(),
        ...snapshot,
      };
      const { error: logError } = await supabaseAdmin.from("account_deletion_log").insert(logPayload);
      if (logError) {
        console.error("account_deletion_log insert failed:", logError);
        await captureException(logError, { function: "admin-deactivate-artist", step: "log_insert_soft_delete" });
      }

      return new Response(JSON.stringify({
        success: true,
        logWarning: logError ? "Deactivation succeeded but the audit log entry failed to save." : undefined,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else if (action === "reactivate") {
      const snapshot = await snapshotArtist(supabaseAdmin, artistId);

      const { error: acctError } = await supabaseAdmin
        .from("artist_accounts")
        .update({
          admin_suspended: false,
          admin_suspended_reason: null,
          admin_suspended_at: null,
          admin_suspended_by: null,
          account_deactivated_at: null,
          account_deactivated_by: null,
        })
        .eq("user_id", artistId);
      if (acctError) throw acctError;

      const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(artistId, {
        ban_duration: "none",
      });
      if (banError) throw banError;

      // Deliberately does NOT restore is_shop_published or item status — the artist
      // (or admin) reviews and re-publishes/relists manually rather than everything
      // silently reappearing the moment the ban is lifted.

      const { error: logError } = await supabaseAdmin.from("account_deletion_log").insert({
        action: "reactivate",
        target_user_id: artistId,
        admin_id: user.id,
        reason: null,
        ...snapshot,
      });
      if (logError) {
        console.error("account_deletion_log insert failed:", logError);
        await captureException(logError, { function: "admin-deactivate-artist", step: "log_insert_reactivate" });
      }

      return new Response(JSON.stringify({
        success: true,
        logWarning: logError ? "Reactivation succeeded but the audit log entry failed to save." : undefined,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else {
      throw new Error(`Unknown action: ${action}`);
    }
  } catch (err: unknown) {
    await captureException(err, { function: "admin-deactivate-artist" });
    const message = err instanceof Error
      ? err.message
      : (typeof err === "object" && err !== null && "message" in err)
      ? String((err as { message: unknown }).message)
      : JSON.stringify(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
