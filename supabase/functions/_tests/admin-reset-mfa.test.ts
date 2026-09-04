// Regression coverage for the report: admin-reset-mfa used .ilike("username",
// email) with maybeSingle() — % and _ are ilike pattern characters, so a
// typo (e.g. a stray "_" in place of ".") could silently match the wrong
// (or an unintended) real account instead of failing to find one. Live SQL
// against the real profiles table confirmed the exact scenario: searching
// ilike 'qa-test-artist@artyssn_internal' (typo'd "." -> "_") matched the
// real qa-test-artist@artyssn.internal row; the same input against the new
// exact-match query correctly finds nothing. This suite covers the
// surrounding function logic; the query-semantics change itself is proven
// live, not just by these mocked tests (a mock can't distinguish which
// Postgres operator was used).
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

await import("../admin-reset-mfa/index.ts");
const handler = getHandler();

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const TARGET_ID = "22222222-2222-2222-2222-222222222222";
const TARGET_EMAIL = "someone@example.com";

// aal claim is read directly off the token payload (decodeAal), not
// verified — a well-formed-but-unsigned JWT-shaped string is enough here.
function makeToken(aal: string | null): string {
  const b64url = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const payload = aal === null ? {} : { aal };
  return `${b64url({ alg: "none" })}.${b64url(payload)}.sig`;
}
const AAL2_TOKEN = makeToken("aal2");
const AAL1_TOKEN = makeToken("aal1");

function makeRequest(body: unknown, token: string | null = AAL2_TOKEN): Request {
  return new Request("https://example.com/admin-reset-mfa", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = { email: TARGET_EMAIL, confirmEmail: TARGET_EMAIL, reason: "confirmed via order #1234" };

Deno.test("admin-reset-mfa — rejects a request with no Authorization header", async () => {
  supabaseMock.reset();
  const req = new Request("https://example.com/admin-reset-mfa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(VALID_BODY),
  });
  const res = await handler(req);
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "Missing authorization header");
});

Deno.test("admin-reset-mfa — rejects a caller who isn't an admin", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: ADMIN_ID } });      // auth.getUser
  supabaseMock.queue({ role: "customer" });             // profiles role check

  const res = await handler(makeRequest(VALID_BODY));
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "Admin access required");
});

Deno.test("admin-reset-mfa — rejects an admin session that hasn't completed a second factor (aal1)", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: ADMIN_ID } });
  supabaseMock.queue({ role: "admin" });

  const res = await handler(makeRequest(VALID_BODY, AAL1_TOKEN));
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "This action requires two-factor authentication. Please sign in again with your authenticator code.");
});

Deno.test("admin-reset-mfa — a lookup that finds no exact match is rejected cleanly, not left to a partial match", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: ADMIN_ID } });
  supabaseMock.queue({ role: "admin" });
  supabaseMock.queue(null);                              // profiles lookup — no exact match

  // A typo (. -> _) or a deliberate %/_ pattern — either way, the fix means
  // this must come back as "not found," never a fuzzy match.
  const res = await handler(makeRequest({
    email: "qa-test-artist@artyssn_internal",
    confirmEmail: "qa-test-artist@artyssn_internal",
    reason: "test",
  }));
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "No account found for that email.");
});

Deno.test("admin-reset-mfa — rejects when the typed confirmation doesn't match the fetched account's real email", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: ADMIN_ID } });
  supabaseMock.queue({ role: "admin" });
  supabaseMock.queue({ id: TARGET_ID, full_name: "Someone", username: TARGET_EMAIL });

  const res = await handler(makeRequest({
    email: TARGET_EMAIL,
    confirmEmail: "wrong-person@example.com",
    reason: "test",
  }));
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "Confirmation email didn't match — nothing was reset.");
});

Deno.test("admin-reset-mfa — a case/whitespace-varied but exact match still succeeds end-to-end", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: ADMIN_ID } });
  supabaseMock.queue({ role: "admin" });
  supabaseMock.queue({ id: TARGET_ID, full_name: "Someone", username: TARGET_EMAIL });
  supabaseMock.queue({ factors: [{ id: "factor-1", status: "verified" }] }); // listFactors
  supabaseMock.queue(null);                                                  // deleteFactor
  supabaseMock.queue(null);                                                  // admin_security_actions insert

  const res = await handler(makeRequest({
    email: "  Someone@Example.com  ",
    confirmEmail: " SOMEONE@EXAMPLE.COM ",
    reason: "confirmed via order #1234",
  }));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.success, true);
  assertEquals(json.fullName, "Someone");

  const insertLog = supabaseMock.insertLog.find((i) => i.table === "admin_security_actions");
  assertEquals((insertLog?.data as { action?: string })?.action, "mfa_reset");
});

Deno.test("admin-reset-mfa — an account with no verified MFA factors is rejected without deleting anything", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: ADMIN_ID } });
  supabaseMock.queue({ role: "admin" });
  supabaseMock.queue({ id: TARGET_ID, full_name: "Someone", username: TARGET_EMAIL });
  supabaseMock.queue({ factors: [] }); // listFactors — nothing enrolled

  const res = await handler(makeRequest(VALID_BODY));
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "This account doesn't have two-factor authentication enabled — nothing to reset.");
});
