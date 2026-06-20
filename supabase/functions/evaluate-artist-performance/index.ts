import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { performanceFlagEmail } from "../_shared/performanceFlagEmail.ts";

// ─── Thresholds (must match ArtistAgreementPage.tsx copy) ──────────────────
const RATING_MIN        = 3.5;   // flag when avg_rating < this
const RESPONSE_HOURS_MAX = 72;   // flag when avg_response_hours > this
const DISPUTE_RATE_MAX  = 0.05;  // flag when dispute_rate > this (5%)
const WINDOW_DAYS       = 90;

const DASHBOARD_URL =
  `${Deno.env.get("VITE_APP_URL") || "https://artyssn.com"}/admin/dashboard`;

serve(async (req: Request): Promise<Response> => {
  // ── Auth: only the cron job may call this ──────────────────────────────────
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret !== Deno.env.get("CRON_SECRET")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const since = new Date(
    Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  // ── 1. Compute metrics for all artists via the SQL function ────────────────
  const { data: metrics, error: metricsErr } = await supabase
    .rpc("evaluate_artist_performance_metrics", { p_since: since });

  if (metricsErr) {
    await captureException(metricsErr, { function: "evaluate-artist-performance" });
    console.error("Failed to compute metrics:", metricsErr.message);
    return new Response(JSON.stringify({ error: metricsErr.message }), { status: 500 });
  }

  if (!metrics || metrics.length === 0) {
    return new Response(JSON.stringify({ message: "No artists found", flagged: 0 }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  }

  // ── 2. Fetch existing open flags so we can detect newly created ones ───────
  const { data: existingFlags } = await supabase
    .from("artist_performance_flags")
    .select("artist_id, flag_type")
    .eq("status", "open");

  const existingSet = new Set<string>(
    (existingFlags ?? []).map(
      (f: { artist_id: string; flag_type: string }) => `${f.artist_id}:${f.flag_type}`
    )
  );

  // ── 3. Determine which flags to create / refresh ───────────────────────────
  type FlagType = "low_rating" | "slow_response" | "high_dispute_rate";

  interface FlagRow {
    artist_id: string;
    flag_type: FlagType;
    metric_value: number;
    threshold_value: number;
    status: "open";
  }

  // Tracks newly-opened flags by artist so we can send one email per artist
  const newFlagsByArtist = new Map<
    string,
    { type: FlagType; metricValue: number; thresholdValue: number }[]
  >();
  const flagsToUpsert: FlagRow[] = [];

  for (const m of metrics as {
    artist_id: string;
    avg_rating: number | null;
    avg_response_hours: number | null;
    dispute_rate: number | null;
  }[]) {
    const checks: {
      type: FlagType;
      value: number | null;
      threshold: number;
      breached: boolean;
    }[] = [
      {
        type: "low_rating",
        value: m.avg_rating,
        threshold: RATING_MIN,
        breached: m.avg_rating !== null && m.avg_rating < RATING_MIN,
      },
      {
        type: "slow_response",
        value: m.avg_response_hours,
        threshold: RESPONSE_HOURS_MAX,
        breached:
          m.avg_response_hours !== null &&
          m.avg_response_hours > RESPONSE_HOURS_MAX,
      },
      {
        type: "high_dispute_rate",
        value: m.dispute_rate,
        threshold: DISPUTE_RATE_MAX,
        breached:
          m.dispute_rate !== null && m.dispute_rate > DISPUTE_RATE_MAX,
      },
    ];

    for (const check of checks) {
      if (!check.breached || check.value === null) continue;

      const key = `${m.artist_id}:${check.type}`;
      const isNew = !existingSet.has(key);

      flagsToUpsert.push({
        artist_id:       m.artist_id,
        flag_type:       check.type,
        metric_value:    check.value,
        threshold_value: check.threshold,
        status:          "open",
      });

      if (isNew) {
        if (!newFlagsByArtist.has(m.artist_id)) {
          newFlagsByArtist.set(m.artist_id, []);
        }
        newFlagsByArtist.get(m.artist_id)!.push({
          type:           check.type,
          metricValue:    check.value,
          thresholdValue: check.threshold,
        });
      }
    }
  }

  // ── 4. Upsert flags (refresh metric_value on existing, create new ones) ────
  let upsertError: Error | null = null;
  if (flagsToUpsert.length > 0) {
    const { error } = await supabase
      .from("artist_performance_flags")
      .upsert(flagsToUpsert, {
        onConflict: "artist_id,flag_type,status",
        ignoreDuplicates: false, // update metric_value on existing open flags
      });
    if (error) {
      upsertError = error;
      await captureException(error, { function: "evaluate-artist-performance" });
      console.error("Failed to upsert flags:", error.message);
    }
  }

  // ── 5. Email admins for each artist with newly opened flags ───────────────
  if (newFlagsByArtist.size > 0) {
    // Fetch artist names for the new-flag emails
    const artistIds = [...newFlagsByArtist.keys()];
    const { data: artistProfiles } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", artistIds);

    const artistNameMap = new Map<string, string>(
      (artistProfiles ?? []).map((p: { id: string; full_name: string | null }) => [
        p.id,
        p.full_name ?? "Unknown Artist",
      ])
    );

    // Fetch all admin emails
    const { data: adminProfiles } = await supabase
      .from("profiles")
      .select("username")
      .eq("role", "admin");

    const adminEmails: string[] = (adminProfiles ?? [])
      .map((p: { username: string | null }) => p.username)
      .filter(Boolean) as string[];

    if (adminEmails.length > 0) {
      const emailPromises: Promise<void>[] = [];

      for (const [artistId, flags] of newFlagsByArtist.entries()) {
        const artistName = artistNameMap.get(artistId) ?? "Unknown Artist";
        const html = performanceFlagEmail({
          artistName,
          artistId,
          flags,
          dashboardUrl: DASHBOARD_URL,
        });

        for (const adminEmail of adminEmails) {
          emailPromises.push(
            sendEmail({
              to: adminEmail,
              subject: `Performance flag${flags.length > 1 ? "s" : ""} opened — ${artistName}`,
              html,
            })
          );
        }
      }

      await Promise.allSettled(emailPromises);
    }
  }

  const summary = {
    artists_evaluated: (metrics as unknown[]).length,
    flags_upserted:    flagsToUpsert.length,
    new_flags:         [...newFlagsByArtist.values()].reduce((s, v) => s + v.length, 0),
    emails_sent:       newFlagsByArtist.size,
    error:             upsertError?.message ?? null,
  };

  console.log("Performance evaluation complete:", JSON.stringify(summary));

  return new Response(JSON.stringify(summary), {
    headers: { "Content-Type": "application/json" },
    status: upsertError ? 500 : 200,
  });
});
