import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

await import("../self-attest-delivery/index.ts");
const handler = getHandler();

const USER_ID   = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ORDER_ID  = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const TRACKING  = "9400111899223456789012"; // valid USPS (22 digits)

const SHIPPED_25H_AGO = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
const SHIPPED_23H_AGO = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString();

function makeRequest(body: unknown): Request {
  return new Request("https://example.com/self-attest-delivery", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer valid-token" },
    body: JSON.stringify(body),
  });
}

// Queue the 3 DB calls that precede any validation:
//   1. supabaseClient.auth.getUser(token)
//   2. supabaseAdmin.rpc("check_rate_limit", ...)
//   3. supabaseAdmin.from("order_fulfillments").select(...).single()
function queueAuth() {
  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(true);                       // rate limit check
}

// ── happy path ─────────────────────────────────────────────────────────────────

Deno.test("self-attest-delivery — happy path: sets status=completed and payout_eligible_at", async () => {
  supabaseMock.reset();
  queueAuth();
  supabaseMock.queue({ status: "shipped", shipped_at: SHIPPED_25H_AGO }); // fulfillment row
  supabaseMock.queue(null);                                                // update success

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.status, "ok");

  // payout_eligible_at should be ~7 days from now
  const eligible = new Date(json.payout_eligible_at).getTime();
  const expectedMin = Date.now() + 6 * 24 * 60 * 60 * 1000; // at least 6 days out
  const expectedMax = Date.now() + 8 * 24 * 60 * 60 * 1000; // at most 8 days out
  assertEquals(eligible >= expectedMin && eligible <= expectedMax, true,
    `payout_eligible_at ${json.payout_eligible_at} should be ~7 days from now`);

  // Confirm the update was written with the correct fields
  const updateLog = supabaseMock.updateLog;
  assertEquals(updateLog.length, 1);
  assertEquals((updateLog[0].data as Record<string, unknown>).status, "completed");
  assertEquals((updateLog[0].data as Record<string, unknown>).self_attested_tracking, TRACKING);

  supabaseMock.reset();
});

// ── shipped_at validations ─────────────────────────────────────────────────────

Deno.test("self-attest-delivery — rejects when shipped_at is null", async () => {
  supabaseMock.reset();
  queueAuth();
  supabaseMock.queue({ status: "shipped", shipped_at: null });

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  const json = await res.json();

  assertEquals(res.status, 422);
  assertStringIncludes(json.error, "no ship date recorded");
  supabaseMock.reset();
});

Deno.test("self-attest-delivery — rejects when < 24 hours since shipped_at", async () => {
  supabaseMock.reset();
  queueAuth();
  supabaseMock.queue({ status: "shipped", shipped_at: SHIPPED_23H_AGO });

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  const json = await res.json();

  assertEquals(res.status, 422);
  assertStringIncludes(json.error, "24 hours");
  supabaseMock.reset();
});

// ── tracking validation ────────────────────────────────────────────────────────

Deno.test("self-attest-delivery — rejects invalid tracking format", async () => {
  supabaseMock.reset();
  queueAuth();
  supabaseMock.queue({ status: "shipped", shipped_at: SHIPPED_25H_AGO });

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: "BADFORMAT" }));
  const json = await res.json();

  assertEquals(res.status, 422);
  assertStringIncludes(json.error.toLowerCase(), "tracking");
  supabaseMock.reset();
});

// ── idempotency ────────────────────────────────────────────────────────────────

Deno.test("self-attest-delivery — rejects if already completed (idempotency)", async () => {
  supabaseMock.reset();
  queueAuth();
  supabaseMock.queue({ status: "completed", shipped_at: SHIPPED_25H_AGO });

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  const json = await res.json();

  assertEquals(res.status, 409);
  assertStringIncludes(json.error, "already been confirmed");
  supabaseMock.reset();
});

Deno.test("self-attest-delivery — rejects if already delivered (idempotency)", async () => {
  supabaseMock.reset();
  queueAuth();
  supabaseMock.queue({ status: "delivered", shipped_at: SHIPPED_25H_AGO });

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  const json = await res.json();

  assertEquals(res.status, 409);
  supabaseMock.reset();
});

// ── ownership ─────────────────────────────────────────────────────────────────

Deno.test("self-attest-delivery — 403 when fulfillment row not found for this artist", async () => {
  supabaseMock.reset();
  queueAuth();
  // DB returns error (PGRST116 — no rows) when the (order_id, artist_id) pair doesn't match
  supabaseMock.queue(null, { code: "PGRST116", message: "no rows returned" });

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  const json = await res.json();

  assertEquals(res.status, 403);
  assertStringIncludes(json.error, "access denied");
  supabaseMock.reset();
});

// ── auth & rate limit ─────────────────────────────────────────────────────────

Deno.test("self-attest-delivery — missing auth header returns 500", async () => {
  const req = new Request("https://example.com/self-attest-delivery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order_id: ORDER_ID, tracking_number: TRACKING }),
  });
  const res = await handler(req);
  assertEquals(res.status, 500);
  supabaseMock.reset();
});

Deno.test("self-attest-delivery — rate limit exceeded returns 429", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(false);                      // rate limit → exceeded

  const res = await handler(makeRequest({ order_id: ORDER_ID, tracking_number: TRACKING }));
  assertEquals(res.status, 429);
  supabaseMock.reset();
});

Deno.test("self-attest-delivery — OPTIONS preflight returns 200", async () => {
  const req = new Request("https://example.com/self-attest-delivery", { method: "OPTIONS" });
  const res = await handler(req);
  assertEquals(res.status, 200);
});
