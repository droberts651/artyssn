import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { getHandler } from "./mocks/server.ts";

const TEST_SECRET = "easypost-test-webhook-secret";

Deno.env.set("EASYPOST_WEBHOOK_SECRET", TEST_SECRET);
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

// Importing the module runs serve(handler) at module level, capturing the handler.
await import("../easypost-webhook/index.ts");
const handler = getHandler();

// ─── fixtures ─────────────────────────────────────────────────────────────────

const ORDER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ARTIST_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const FULFILLMENT_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const TRACKING = "9400111899223397876953";

// Compute a real HMAC-SHA256 signature using crypto.subtle.
// The handler verifies using the same algorithm, so these tests exercise the
// full crypto verification path without mocking Web Crypto APIs.
async function hmacSig(body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(TEST_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function makeSignedRequest(body: string): Promise<Request> {
  const hex = await hmacSig(body);
  return new Request("https://example.com/easypost-webhook", {
    method: "POST",
    headers: {
      "X-Hmac-Signature": `hmac-sha256-hex=${hex}`,
      "Content-Type": "application/json",
    },
    body,
  });
}

// ── tests ─────────────────────────────────────────────────────────────────────

Deno.test("easypost-webhook — missing X-Hmac-Signature returns 401", async () => {
  const req = new Request("https://example.com/easypost-webhook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const res = await handler(req);
  assertEquals(res.status, 401);
  assertStringIncludes(await res.text(), "Missing or malformed");
});

Deno.test("easypost-webhook — malformed signature (wrong prefix) returns 401", async () => {
  const req = new Request("https://example.com/easypost-webhook", {
    method: "POST",
    headers: {
      "X-Hmac-Signature": "sha256=not-the-right-format",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const res = await handler(req);
  assertEquals(res.status, 401);
  assertStringIncludes(await res.text(), "Missing or malformed");
});

Deno.test("easypost-webhook — wrong-length hex string returns 401", async () => {
  const req = new Request("https://example.com/easypost-webhook", {
    method: "POST",
    headers: {
      "X-Hmac-Signature": "hmac-sha256-hex=tooshort",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const res = await handler(req);
  assertEquals(res.status, 401);
  assertStringIncludes(await res.text(), "Invalid signature format");
});

Deno.test("easypost-webhook — valid format but wrong HMAC returns 401 with no DB writes", async () => {
  supabaseMock.reset();

  const body = JSON.stringify({
    description: "tracker.updated",
    result: { tracking_code: TRACKING, status: "delivered" },
  });
  const req = new Request("https://example.com/easypost-webhook", {
    method: "POST",
    headers: {
      // Correct format, wrong signature: 64 'a' chars is not the real HMAC for this body.
      "X-Hmac-Signature": "hmac-sha256-hex=" + "a".repeat(64),
      "Content-Type": "application/json",
    },
    body,
  });

  const res = await handler(req);
  assertEquals(res.status, 401);
  assertStringIncludes(await res.text(), "Invalid signature");
  assertEquals(supabaseMock.updateLog.length, 0);

  supabaseMock.reset();
});

Deno.test("easypost-webhook — non-tracker.updated event returns 200 without DB writes", async () => {
  supabaseMock.reset();

  const body = JSON.stringify({ description: "tracker.created", result: {} });
  const req = await makeSignedRequest(body);
  const res = await handler(req);
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.received, true);
  assertEquals(supabaseMock.updateLog.length, 0);

  supabaseMock.reset();
});

Deno.test("easypost-webhook — tracker.updated with non-delivered status returns 200", async () => {
  const body = JSON.stringify({
    description: "tracker.updated",
    result: { tracking_code: TRACKING, status: "in_transit" },
  });
  const req = await makeSignedRequest(body);
  const res = await handler(req);
  assertEquals(res.status, 200);
});

Deno.test("easypost-webhook — tracker.updated delivered with no matching fulfillment returns 200", async () => {
  supabaseMock.reset();

  const body = JSON.stringify({
    description: "tracker.updated",
    result: { tracking_code: "UNKNOWN999", status: "delivered" },
  });
  const req = await makeSignedRequest(body);

  supabaseMock.queue(null); // maybeSingle → no fulfillment row

  const res = await handler(req);
  assertEquals(res.status, 200);
  assertEquals(supabaseMock.updateLog.length, 0);

  supabaseMock.reset();
});

Deno.test("easypost-webhook — tracker.updated delivered marks fulfillment as delivered", async () => {
  supabaseMock.reset();

  const body = JSON.stringify({
    description: "tracker.updated",
    result: { tracking_code: TRACKING, status: "delivered" },
  });
  const req = await makeSignedRequest(body);

  // DB call order inside the handler:
  // 1. order_fulfillments.select (lookup by tracking_number, maybeSingle)
  // 2. order_fulfillments.update (status → "delivered", timestamps)
  //
  // After the response is returned, a fire-and-forget IIFE sends a delivery
  // email.  The IIFE dequeues one more time (orders.select), finds null from
  // queue underrun, and exits early — no assertion needed for it.
  supabaseMock.queue({ id: FULFILLMENT_ID, order_id: ORDER_ID, artist_id: ARTIST_ID, status: "shipped" });
  supabaseMock.queue(null); // fulfillment update

  const res = await handler(req);
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.received, true);

  assertEquals(supabaseMock.updateLog.length, 1);
  assertEquals(supabaseMock.updateLog[0].table, "order_fulfillments");

  const updated = supabaseMock.updateLog[0].data as any;
  assertEquals(updated.status, "delivered");
  assertEquals(typeof updated.delivered_at, "string");
  assertEquals(typeof updated.payout_eligible_at, "string");

  // payout_eligible_at should be ~7 days in the future
  const eligibleMs = new Date(updated.payout_eligible_at).getTime();
  const nowMs = Date.now();
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  assertEquals(eligibleMs > nowMs + sevenDays - 5000, true);
  assertEquals(eligibleMs < nowMs + sevenDays + 5000, true);

  supabaseMock.reset();
});

Deno.test("easypost-webhook — duplicate delivered event is idempotent (no update, no email)", async () => {
  supabaseMock.reset();

  const body = JSON.stringify({
    description: "tracker.updated",
    result: { tracking_code: TRACKING, status: "delivered" },
  });
  const req = await makeSignedRequest(body);

  // Fulfillment row already shows status: "delivered" from the first event.
  // The handler should detect this and return 200 immediately without writing
  // to the DB or sending a second email.
  supabaseMock.queue({ id: FULFILLMENT_ID, order_id: ORDER_ID, artist_id: ARTIST_ID, status: "delivered" });

  // Mock fetch so that if sendEmail is accidentally called, the test captures it.
  let emailCalled = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("resend.com")) {
      emailCalled = true;
      return new Response("{}", { status: 200 });
    }
    return originalFetch(url as any);
  };

  try {
    const res = await handler(req);
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.received, true);
    assertEquals(supabaseMock.updateLog.length, 0, "no DB update should occur for a duplicate event");
    // Allow the fire-and-forget IIFE a tick to settle before checking email.
    await new Promise<void>((r) => setTimeout(r, 10));
    assertEquals(emailCalled, false, "no email should be sent for a duplicate event");
  } finally {
    globalThis.fetch = originalFetch;
    supabaseMock.reset();
  }
});
