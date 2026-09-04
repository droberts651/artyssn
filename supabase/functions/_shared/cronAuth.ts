// Shared authentication for edge functions that should only ever be called
// by pg_cron or a DB trigger (net.http_post) — never by a real user request.
//
// Two header conventions exist across these callers for historical reasons:
//   - Authorization: Bearer <CRON_SECRET>  (pg_cron-scheduled functions)
//   - x-cron-secret: <CRON_SECRET>         (DB-trigger-invoked functions,
//     and a couple of pg_cron-scheduled ones that predate the other style)
// Both are centralised here so every caller gets the same guarantees
// regardless of which header it happens to use.
//
// Fails closed: if CRON_SECRET isn't configured (new project, a staging
// clone, a typo during rotation), every request is rejected rather than
// left open. Several of these callers are destructive (archive-sold-out-media
// deletes media) or send real email — an unauthenticated instance is never
// an acceptable default, so the absence of a secret must never be read as
// "auth disabled."
//
// Comparisons are constant-time. crypto.subtle.verify is timing-safe by the
// Web Crypto spec (the same primitive easypost-webhook's signature check
// relies on) — HMAC-ing both sides with a fresh random key and verifying
// one against the other gets us that guarantee without ever running a
// short-circuiting `===`/`!==` over the raw secret.
async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const macA = await crypto.subtle.sign("HMAC", key, encoder.encode(a));
  return await crypto.subtle.verify("HMAC", key, macA, encoder.encode(b));
}

export async function verifyCronBearer(req: Request): Promise<boolean> {
  const expected = Deno.env.get("CRON_SECRET");
  if (!expected) return false;

  const auth = req.headers.get("Authorization");
  const prefix = "Bearer ";
  if (!auth || !auth.startsWith(prefix)) return false;

  return await timingSafeEqual(auth.slice(prefix.length), expected);
}

export async function verifyCronHeader(req: Request): Promise<boolean> {
  const expected = Deno.env.get("CRON_SECRET");
  if (!expected) return false;

  const provided = req.headers.get("x-cron-secret");
  if (!provided) return false;

  return await timingSafeEqual(provided, expected);
}
