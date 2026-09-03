import { captureException } from "./sentry.ts";

// Verifies a Cloudflare Turnstile token server-side. Inert (always passes)
// until TURNSTILE_SECRET_KEY is actually configured — see ContactUsPage.tsx's
// matching "no site key configured, don't render the widget" behavior, so
// the two halves of this feature turn on together, not one before the other.
//
// Fails open only on a genuine infra hiccup reaching Cloudflare's own verify
// endpoint (matches checkRateLimit's established stance in this codebase —
// a third-party outage shouldn't be able to take the contact form down).
// A missing or actually-invalid token still fails closed; that's a real
// verification failure, not an infra issue.
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string,
): Promise<boolean> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!secret) return true; // Not configured yet — feature is off.

  if (!token) return false;

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: remoteIp }),
    });

    if (!res.ok) {
      await captureException(new Error(`Turnstile siteverify HTTP ${res.status}`), { function: "verifyTurnstileToken" });
      return true; // Fail open on a Cloudflare-side hiccup, not a real rejection.
    }

    const data = await res.json();
    return data.success === true;
  } catch (err) {
    await captureException(err, { function: "verifyTurnstileToken" });
    return true; // Fail open — network error reaching Cloudflare, not a real rejection.
  }
}
