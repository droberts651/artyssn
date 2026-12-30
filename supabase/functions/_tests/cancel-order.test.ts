// Regression coverage for the check-then-act race in cancel-order: two
// concurrent requests for the same item (or the same whole order) must not
// both pass their cancellability check and both issue a Stripe refund. The
// fix claims the row first via a conditional UPDATE (order_items.cancelled_at
// IS NULL / orders.status IN CANCELLABLE_STATUSES) and only refunds if that
// claim actually affected a row.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { stripeRecorder } from "./mocks/stripe.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("STRIPE_SECRET_KEY", "sk_test_xxx");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");

// cancel-order calls serve(async (req) => {...}) directly with no export, so
// it's captured by the server mock and pulled back out — same pattern as
// stripe-webhook.test.ts / easypost-webhook.test.ts.
await import("../cancel-order/index.ts");
const handler = getHandler();

const ORDER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ARTIST_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const ITEM_ID = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const ITEM2_ID = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
const PI_ID = "pi_test_cancel123";

function makeRequest(body: unknown): Request {
  return new Request("https://example.com/cancel-order", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer valid-token" },
    body: JSON.stringify(body),
  });
}

function order(status = "paid") {
  return { id: ORDER_ID, status, stripe_payment_intent_id: PI_ID, user_id: USER_ID };
}

function item1(cancelledAt: string | null = null) {
  return {
    id: ITEM_ID, product_id: "prod_1", quantity: 1, item_price: 2000,
    item_title: "Wood Bowl", cancelled_at: cancelledAt, artist_id: ARTIST_ID,
  };
}

function item2(cancelledAt: string | null = null) {
  return {
    id: ITEM2_ID, product_id: "prod_2", quantity: 1, item_price: 3000,
    item_title: "Vase", cancelled_at: cancelledAt, artist_id: ARTIST_ID,
  };
}

const fulfillments = [{ artist_id: ARTIST_ID, status: "paid" }];

// Resend is fire-and-forget from cancel-order's perspective (best-effort
// email) — intercept it so tests don't make a real network call.
function mockResendFetch(): () => void {
  const original = globalThis.fetch;
  // deno-lint-ignore no-explicit-any
  globalThis.fetch = (async (url: string | URL | Request): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("api.resend.com")) {
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    }
    return original(url as any);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

// ─── per-item cancellation ──────────────────────────────────────────────────

Deno.test("cancel-order (item) — claims the item and issues exactly one idempotent refund", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  const restoreFetch = mockResendFetch();
  try {
    supabaseMock.queue({ user: { id: USER_ID, email: "buyer@example.com" } }); // auth.getUser
    supabaseMock.queue(order());                                              // orders select
    supabaseMock.queue([item1(), item2()]);                                   // order_items select
    supabaseMock.queue(fulfillments);                                         // order_fulfillments select
    supabaseMock.queue(item1(new Date().toISOString()));                      // claim update — row returned
    supabaseMock.queue(null);                                                 // rpc increment_item_stock
    supabaseMock.queue({ full_name: "Jane" });                                // profiles (fire-and-forget email)

    const res = await handler(makeRequest({ order_id: ORDER_ID, item_id: ITEM_ID }));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.order_cancelled, false);
    assertEquals(stripeRecorder.refundCalls.length, 1);
    assertEquals(stripeRecorder.refundCalls[0].params.payment_intent, PI_ID);
    assertEquals(stripeRecorder.refundCalls[0].params.amount, 2000);
    assertEquals(stripeRecorder.refundCalls[0].idempotencyKey, `cancel-item-${ITEM_ID}`);
  } finally {
    restoreFetch();
  }
});

Deno.test("cancel-order (item) — loses the claim race and never calls Stripe", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  const restoreFetch = mockResendFetch();
  try {
    // Simulates a second, concurrent request for the same item: both fetch
    // the item while cancelled_at is still null, but by the time this
    // request's conditional UPDATE runs, the other request already claimed
    // it — so the UPDATE matches 0 rows.
    supabaseMock.queue({ user: { id: USER_ID, email: "buyer@example.com" } }); // auth.getUser
    supabaseMock.queue(order());                                              // orders select
    supabaseMock.queue([item1(), item2()]);                                   // order_items select (still unclaimed)
    supabaseMock.queue(fulfillments);                                         // order_fulfillments select
    supabaseMock.queue(null, { message: "no rows returned", code: "PGRST116" }); // claim update — lost the race

    const res = await handler(makeRequest({ order_id: ORDER_ID, item_id: ITEM_ID }));
    const json = await res.json();

    assertEquals(res.status, 400);
    assertEquals(json.error, "This item is already cancelled");
    assertEquals(stripeRecorder.refundCalls.length, 0);
    assertEquals(supabaseMock.rpcLog.length, 0); // stock was never restored either
  } finally {
    restoreFetch();
  }
});

Deno.test("cancel-order (item) — pre-check short-circuits an already-cancelled item without attempting a claim", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  const restoreFetch = mockResendFetch();
  try {
    supabaseMock.queue({ user: { id: USER_ID, email: "buyer@example.com" } });
    supabaseMock.queue(order());
    supabaseMock.queue([item1("2026-01-01T00:00:00Z"), item2()]); // already cancelled
    supabaseMock.queue(fulfillments);

    const res = await handler(makeRequest({ order_id: ORDER_ID, item_id: ITEM_ID }));
    const json = await res.json();

    assertEquals(res.status, 400);
    assertEquals(json.error, "This item is already cancelled");
    assertEquals(stripeRecorder.refundCalls.length, 0);
    assertEquals(supabaseMock.updateLog.length, 0); // never even attempted the claim UPDATE
  } finally {
    restoreFetch();
  }
});

// ─── whole-order cancellation ───────────────────────────────────────────────

Deno.test("cancel-order (item) — cancelling the full-price half of a deal keeps the other at its normal price", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  const restoreFetch = mockResendFetch();
  try {
    const full = { ...item1(), item_price: 10000, deal_group: "g", deal_standalone_cents: 10000 };
    const half = { ...item2(), item_price: 3000, deal_group: "g", deal_standalone_cents: 6000 };
    supabaseMock.queue({ user: { id: USER_ID, email: "buyer@example.com" } });
    supabaseMock.queue(order());
    supabaseMock.queue([full, half]);
    supabaseMock.queue(fulfillments);
    supabaseMock.queue(full);                  // claim update
    supabaseMock.queue({ ...half, item_price: 6000 }); // partner repriced
    supabaseMock.queue(null);                  // cancelled line set to refunded amount
    supabaseMock.queue(null);                  // rpc increment_item_stock
    supabaseMock.queue({ full_name: "Jane" });

    const res = await handler(makeRequest({ order_id: ORDER_ID, item_id: ITEM_ID }));

    assertEquals(res.status, 200);
    assertEquals(stripeRecorder.refundCalls[0].params.amount, 7000); // $130 paid, keeps a $60 item
  } finally {
    restoreFetch();
  }
});

// ─── whole-order cancellation ───────────────────────────────────────────────

Deno.test("cancel-order (whole order) — claims the order and issues exactly one idempotent refund", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  const restoreFetch = mockResendFetch();
  try {
    supabaseMock.queue({ user: { id: USER_ID, email: "buyer@example.com" } }); // auth.getUser
    supabaseMock.queue(order());                                              // orders select
    supabaseMock.queue([item1()]);                                            // order_items select
    supabaseMock.queue(fulfillments);                                         // order_fulfillments select
    supabaseMock.queue(order("cancelled"));                                   // claim update — row returned
    supabaseMock.queue(null);                                                 // rpc increment_item_stock
    supabaseMock.queue(null);                                                 // transactions update
    supabaseMock.queue(null);                                                 // order_fulfillments update
    supabaseMock.queue({ full_name: "Jane" });                                // profiles (fire-and-forget email)

    const res = await handler(makeRequest({ order_id: ORDER_ID }));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.order_cancelled, true);
    assertEquals(stripeRecorder.refundCalls.length, 1);
    assertEquals(stripeRecorder.refundCalls[0].params.payment_intent, PI_ID);
    assertEquals(stripeRecorder.refundCalls[0].params.amount, undefined); // full refund — no amount cap
    assertEquals(stripeRecorder.refundCalls[0].idempotencyKey, `cancel-order-${ORDER_ID}`);
  } finally {
    restoreFetch();
  }
});

Deno.test("cancel-order (whole order) — loses the claim race and never calls Stripe", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  const restoreFetch = mockResendFetch();
  try {
    supabaseMock.queue({ user: { id: USER_ID, email: "buyer@example.com" } }); // auth.getUser
    supabaseMock.queue(order());                                              // orders select
    supabaseMock.queue([item1()]);                                            // order_items select
    supabaseMock.queue(fulfillments);                                         // order_fulfillments select
    supabaseMock.queue(null, { message: "no rows returned", code: "PGRST116" }); // claim update — lost the race

    const res = await handler(makeRequest({ order_id: ORDER_ID }));
    const json = await res.json();

    assertEquals(res.status, 400);
    assertEquals(json.error, "This order cannot be cancelled — it may have already been cancelled or updated.");
    assertEquals(stripeRecorder.refundCalls.length, 0);
  } finally {
    restoreFetch();
  }
});
