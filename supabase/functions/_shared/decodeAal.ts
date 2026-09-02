// Decodes the aal (authenticator assurance level) claim directly from a
// Supabase access token's payload. getUser(token) validates the token's
// authenticity (signature, expiry) but doesn't expose this claim in its
// return value — reading it requires decoding the JWT payload itself, which
// is safe to do AFTER getUser has already confirmed the token isn't forged
// or expired (this function doesn't re-verify anything, it just reads a
// claim out of a token the caller has already validated).
//
// "aal2" means the session completed a second factor (TOTP), not just a
// password. Every admin-* function should require this — profiles.role
// alone can't tell a real admin's password-only session from an attacker
// who obtained that same password, which is exactly the threat MFA exists
// to cover.
export function decodeAal(token: string): string | null {
  try {
    const payloadB64Url = token.split(".")[1];
    if (!payloadB64Url) return null;
    const b64 = payloadB64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}
