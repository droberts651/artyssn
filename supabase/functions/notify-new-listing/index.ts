import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendEmail } from "../_shared/resend.ts";
import { newListingEmail } from "../_shared/newListingEmail.ts";

serve(async (req) => {
  try {
    const payload = await req.json();
    const item = payload.record;
    const oldItem = payload.old_record ?? null;

    // Only notify when an item transitions to active
    if (item?.status !== "active") return new Response("Not active", { status: 200 });
    if (oldItem?.status === "active") return new Response("Already was active", { status: 200 });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const { data: artist } = await supabase
      .from("profiles")
      .select("full_name, username")
      .eq("id", item.artist_id)
      .single();

    if (!artist) return new Response("Artist not found", { status: 200 });

    const { data: follows } = await supabase
      .from("artist_follows")
      .select("follower_id")
      .eq("artist_id", item.artist_id);

    if (!follows || follows.length === 0) {
      return new Response(JSON.stringify({ sent: 0 }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const artistName = artist.full_name || artist.username || "Artist";
    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";

    const emailPromises = follows.map(async ({ follower_id }: { follower_id: string }) => {
      const { data: { user } } = await supabase.auth.admin.getUserById(follower_id);
      if (!user?.email) return;

      return sendEmail({
        to: user.email,
        subject: `New listing from ${artistName}`,
        html: newListingEmail({
          artistName,
          artistId: item.artist_id,
          itemId: item.id,
          itemTitle: item.title,
          itemPrice: item.price,
          itemImageUrl: item.image_url ?? null,
          siteUrl,
        }),
      });
    });

    await Promise.allSettled(emailPromises);

    console.log(`Notified ${follows.length} follower(s) about item ${item.id}`);
    return new Response(JSON.stringify({ sent: follows.length }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err: any) {
    await captureException(err, { function: "notify-new-listing" });
    console.error("notify-new-listing error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
});
