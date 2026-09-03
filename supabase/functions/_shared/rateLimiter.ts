// Shared rate limiter for Supabase Edge Functions.
// Uses a Postgres-backed sliding window — no external service required.
//
// Limits per function:
//   ai-story-writer          10 / hour  (Anthropic API cost)
//   ai-listing-assistant     10 / hour  (Anthropic API cost)
//   ai-suggest-tags          20 / hour  (Anthropic API cost — text-only, cheaper than image calls)
//   process-payment          10 / hour  (fraud prevention)
//   calculate-shipping       30 / hour  (EasyPost cost)
//   get-shipping-rates       20 / hour  (EasyPost cost)
//   buy-shipping-label       20 / hour  (EasyPost cost)
//   create-return-label      10 / hour  (EasyPost cost — shipment create + label buy per call)
//   artist-estimate-shipping         20 / hour  (EasyPost cost, authenticated artist tool)
//   artist-estimate-shipping-average 10 / hour  (EasyPost cost, does 5 lookups per call)
//   self-attest-delivery             10 / hour  (prevents rapid-fire abuse of validation checks)
//   estimate-shipping       120 / hour  (weight-tier lookup, keyed by IP, no EasyPost)
//   send-contact-form         3 / hour  (keyed by IP, no auth — Resend quota + inbox flooding)
//   translate-post            20 / hour  (Google Translate quota, authenticated user)
//   get-application-reply-context 30 / hour (keyed by IP, no auth — read-only token lookup)
//   submit-application-reply  10 / hour  (keyed by IP, no auth — writes to the application row)
//   stripe-dashboard-link     10 / hour  (occasional use — artist checking their own account)

/**
 * Best-effort client IP for the handful of public, unauthenticated endpoints
 * that rate-limit by IP instead of by user id. Verified live (a throwaway
 * diagnostic function, since deleted) against this project's actual deployed
 * edge runtime:
 *   - cf-connecting-ip: Supabase's edge is fronted by Cloudflare, which sets
 *     this itself and outright 403s a request where the client tries to set
 *     it directly — reliable.
 *   - x-forwarded-for: fully overwritten with the real hop chain before the
 *     function ever sees it, NOT appended to whatever the client sent — a
 *     forged value never survives. Its *first* entry is the real client IP
 *     here (duplicated from Cloudflare + Supabase's own gateway hop); the
 *     *last* entry is Supabase's own rotating internal load-balancer IP, not
 *     the client's — using "last entry" (a common recommendation for a
 *     standard reverse-proxy chain) would be wrong on this specific platform.
 *   - sb-forwarded-for: Supabase's own single-value header carrying just the
 *     real client IP — the cleanest signal, used first when present.
 * None of this is documented by Supabase, so treat it as "verified today,"
 * not a permanent contract — which is exactly why this is centralized in one
 * place instead of copy-pasted per function.
 */
export function getClientIp(req: Request): string {
  return (
    req.headers.get("sb-forwarded-for") ||
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "unknown"
  );
}

export type RateLimitConfig = { maxRequests: number; windowSeconds: number };

export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  "ai-story-writer":           { maxRequests: 10,  windowSeconds: 3600 },
  "ai-listing-assistant":      { maxRequests: 10,  windowSeconds: 3600 },
  "ai-suggest-tags":           { maxRequests: 20,  windowSeconds: 3600 },
  "process-payment":           { maxRequests: 10,  windowSeconds: 3600 },
  "calculate-shipping":        { maxRequests: 30,  windowSeconds: 3600 },
  "get-shipping-rates":        { maxRequests: 20,  windowSeconds: 3600 },
  "buy-shipping-label":        { maxRequests: 20,  windowSeconds: 3600 },
  "create-return-label":       { maxRequests: 10,  windowSeconds: 3600 }, // EasyPost cost (shipment create + label buy per call)
  "artist-estimate-shipping":          { maxRequests: 20, windowSeconds: 3600 },
  "artist-estimate-shipping-average":  { maxRequests: 10, windowSeconds: 3600 }, // EasyPost cost, does 5 lookups per call
  "self-attest-delivery":              { maxRequests: 10, windowSeconds: 3600 }, // prevents rapid-fire abuse of validation checks
  "estimate-shipping":         { maxRequests: 120, windowSeconds: 3600 }, // keyed by IP, no auth
  "send-contact-form":         { maxRequests: 3,   windowSeconds: 3600 }, // keyed by IP, no auth
  "translate-post":            { maxRequests: 20,  windowSeconds: 3600 },
  "get-application-reply-context": { maxRequests: 30, windowSeconds: 3600 }, // keyed by IP, no auth
  "submit-application-reply":  { maxRequests: 10,  windowSeconds: 3600 }, // keyed by IP, no auth
  "stripe-dashboard-link":     { maxRequests: 10,  windowSeconds: 3600 }, // occasional use — artist checking their own account
};

/**
 * Check and record a rate-limited request.
 * Returns true if the request is allowed, false if the limit is exceeded.
 * Fails open on DB error (logs the error but allows the request through)
 * so a rate-limit table issue never breaks checkout or AI features.
 */
export async function checkRateLimit(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  userId: string,
  endpoint: string,
): Promise<boolean> {
  const config = RATE_LIMITS[endpoint];
  if (!config) return true; // No limit configured for this endpoint

  try {
    const { data, error } = await supabaseAdmin.rpc("check_rate_limit", {
      p_identifier: userId,
      p_endpoint: endpoint,
      p_max_requests: config.maxRequests,
      p_window_seconds: config.windowSeconds,
    });

    if (error) {
      console.error(`[rate-limit] DB error for ${endpoint}:`, error.message);
      return true; // Fail open
    }

    return data === true;
  } catch (err) {
    console.error(`[rate-limit] Unexpected error for ${endpoint}:`, err);
    return true; // Fail open
  }
}

/**
 * Read-only check — does NOT record a request. Use as an early gate before
 * doing any real work, for endpoints that only want to charge quota once
 * that work actually succeeds (see recordRateLimitUsage). Fails open on DB
 * error, same as checkRateLimit.
 */
export async function peekRateLimit(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  userId: string,
  endpoint: string,
): Promise<boolean> {
  const config = RATE_LIMITS[endpoint];
  if (!config) return true;

  try {
    const { data, error } = await supabaseAdmin.rpc("peek_rate_limit", {
      p_identifier: userId,
      p_endpoint: endpoint,
      p_max_requests: config.maxRequests,
      p_window_seconds: config.windowSeconds,
    });

    if (error) {
      console.error(`[rate-limit] DB error (peek) for ${endpoint}:`, error.message);
      return true; // Fail open
    }

    return data === true;
  } catch (err) {
    console.error(`[rate-limit] Unexpected error (peek) for ${endpoint}:`, err);
    return true; // Fail open
  }
}

/**
 * Records a request against the quota without re-checking the limit. Pair
 * with peekRateLimit: peek before doing the work, record only once it
 * actually succeeds — so failed/rejected attempts never cost quota.
 */
export async function recordRateLimitUsage(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  userId: string,
  endpoint: string,
): Promise<void> {
  const config = RATE_LIMITS[endpoint];
  if (!config) return;

  try {
    const { error } = await supabaseAdmin.rpc("record_rate_limit_usage", {
      p_identifier: userId,
      p_endpoint: endpoint,
      p_window_seconds: config.windowSeconds,
    });

    if (error) console.error(`[rate-limit] DB error (record) for ${endpoint}:`, error.message);
  } catch (err) {
    console.error(`[rate-limit] Unexpected error (record) for ${endpoint}:`, err);
  }
}

export function rateLimitResponse(corsHeaders: Record<string, string>): Response {
  return new Response(
    JSON.stringify({ error: "You've reached the limit for this action. Please try again in a little while." }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 429 },
  );
}
