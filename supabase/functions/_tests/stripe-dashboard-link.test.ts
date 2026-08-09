import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { setLoginLinkError, setLoginLinkUrl, stripeRecorder } from "./mocks/stripe.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("STRIPE_SECRET_KEY", "sk_test_xxx");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

await import("../stripe-dashboard-link/index.ts");
const handler = getHandler();

const USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const CONNECT_ACCT_ID = "acct_test_dashboard789";

function makeRequest(authToken?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken !== undefined) headers["Authorization"] = `Bearer ${authToken}`;
  return new Request("https://example.com/stripe-dashboard-link", {
    method: "POST",
    headers,
    body: "{}",
  });
}

// DB call order inside the handler:
//   1. supabaseClient.auth.getUser(token)
//   2. supabaseAdmin.rpc("check_rate_limit", ...)
//   3. supabaseAdmin.from("artist_accounts").select("stripe_connect_id").single()
//   4. stripe.accounts.createLoginLink(accountId) — stripe mock, not queued

Deno.test("stripe-dashboard-link — missing Authorization header returns 400", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "Missing authorization header");
  assertEquals(stripeRecorder.createLoginLinkCalls.length, 0);

  supabaseMock.reset();
  stripeRecorder.reset();
});

Deno.test("stripe-dashboard-link — invalid/unauthorized token returns 400", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();

  supabaseMock.queue({ user: null }, { message: "invalid token" }); // auth.getUser fails

  const res = await handler(makeRequest("bad-token"));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "Unauthorized");
  assertEquals(stripeRecorder.createLoginLinkCalls.length, 0);

  supabaseMock.reset();
  stripeRecorder.reset();
});

Deno.test("stripe-dashboard-link — rate limited returns 429", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();

  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(false); // check_rate_limit — over quota

  const res = await handler(makeRequest("valid-token"));
  const json = await res.json();

  assertEquals(res.status, 429);
  assertStringIncludes(json.error, "limit");
  assertEquals(stripeRecorder.createLoginLinkCalls.length, 0);

  supabaseMock.reset();
  stripeRecorder.reset();
});

Deno.test("stripe-dashboard-link — no connected Stripe account returns a clear 400 error", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();

  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(true); // check_rate_limit — allowed
  supabaseMock.queue(null); // artist_accounts select — no row / no stripe_connect_id

  const res = await handler(makeRequest("valid-token"));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "connect Stripe");
  assertEquals(stripeRecorder.createLoginLinkCalls.length, 0);

  supabaseMock.reset();
  stripeRecorder.reset();
});

Deno.test("stripe-dashboard-link — happy path returns a fresh login link URL", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  setLoginLinkUrl("https://connect.stripe.com/express/acct_test_dashboard789/abc123");

  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(true); // check_rate_limit — allowed
  supabaseMock.queue({ stripe_connect_id: CONNECT_ACCT_ID }); // artist_accounts select

  const res = await handler(makeRequest("valid-token"));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.url, "https://connect.stripe.com/express/acct_test_dashboard789/abc123");
  assertEquals(stripeRecorder.createLoginLinkCalls.length, 1);
  assertEquals(stripeRecorder.createLoginLinkCalls[0], CONNECT_ACCT_ID);

  supabaseMock.reset();
  stripeRecorder.reset();
});

Deno.test("stripe-dashboard-link — Stripe API error is surfaced, not swallowed", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  setLoginLinkError(new Error("Stripe account not found"));

  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(true); // check_rate_limit — allowed
  supabaseMock.queue({ stripe_connect_id: CONNECT_ACCT_ID }); // artist_accounts select

  const res = await handler(makeRequest("valid-token"));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "Stripe account not found");

  supabaseMock.reset();
  stripeRecorder.reset();
});
