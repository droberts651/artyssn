import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { stripeRecorder } from "./mocks/stripe.ts";
import { handler } from "../process-payouts/index.ts";

// The handler checks req.headers["x-cron-secret"] === Deno.env.get("CRON_SECRET").
// Set it once at module level so every test's makeRequest() passes the auth check.
Deno.env.set("CRON_SECRET", "test-cron-secret");

const ORDER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ARTIST_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const FULFILLMENT_ID = "ffffffff-ffff-ffff-ffff-ffffffffffff";

// The handler builds this label for each fulfillment in processed/skipped arrays.
const LABEL = `order ${ORDER_ID} / artist ${ARTIST_ID}`;

// Minimal eligible fulfillment row — shape returned by the initial order_fulfillments.select().
const fulfillmentRow = { id: FULFILLMENT_ID, order_id: ORDER_ID, artist_id: ARTIST_ID };

function makeRequest(): Request {
  return new Request("https://example.com/process-payouts", {
    method: "POST",
    headers: { "x-cron-secret": "test-cron-secret" },
  });
}

function reset(): void {
  supabaseMock.reset();
  stripeRecorder.reset();
}

// ─── tests ───────────────────────────────────────────────────────────────────

Deno.test("skips order already claimed by a concurrent cron run", async () => {
  reset();

  // DB call order inside handler:
  // 1. order_fulfillments.select (fetch eligible rows)
  // 2. order_fulfillments.update({payout_status: "processing"}).select("id") → lock
  //    Lock returns [] → fulfillment was already claimed; push to skipped
  supabaseMock.queue([fulfillmentRow]); // fetch eligible fulfillments → 1 found
  supabaseMock.queue([]);              // lock update returns no rows → claimed

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.skipped, [LABEL]);
  assertEquals(json.processed, []);
  // No Stripe transfer should have been attempted
  assertEquals(stripeRecorder.transferCalls.length, 0);
});

Deno.test("transfers correct amount after platform fee and artist's own label cost", async () => {
  reset();

  // itemsCents = 2000 (1 item × $20)
  // platformFee = Math.round(2000 × 10 / 100) = 200
  // artistLabelCost = 200 (from order_items.label_cost_cents)
  // transferAmount = 2000 - 200 - 200 = 1600
  //
  // DB call order per fulfillment:
  // 1. order_fulfillments.select (initial eligible fetch)
  // 2. order_fulfillments.update (lock → payout_status = "processing").select("id")
  // 3. order_items.select (items for this artist in this order)
  // 4. artist_accounts.select.maybeSingle (Stripe account + fee rate)
  // 5. stripe.transfers.create (not a DB call)
  // 6. order_fulfillments.update (mark payout_status = "paid")
  // 7. order_fulfillments.select (check remaining unpaid fulfillments)
  // 8. transactions.update (mark payout_status = "paid") ← only if step 7 returns []
  supabaseMock.queue([fulfillmentRow]);
  supabaseMock.queue([{ id: FULFILLMENT_ID }]); // lock succeeds
  supabaseMock.queue([{ item_price: 2000, quantity: 1, label_cost_cents: 200 }]);
  supabaseMock.queue({ stripe_connect_id: "acct_test123", payout_enabled: true, custom_fee_percent: null, custom_fee_expires_at: null });
  supabaseMock.queue(null); // mark fulfillment paid
  supabaseMock.queue([]);   // no unpaid remaining → update transactions
  supabaseMock.queue(null); // transactions update

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.processed, [LABEL]);
  assertEquals(json.failed, []);

  assertEquals(stripeRecorder.transferCalls.length, 1);
  const transfer = stripeRecorder.transferCalls[0];
  assertEquals(transfer.params.amount, 1600);
  assertEquals(transfer.params.destination, "acct_test123");
  assertEquals(transfer.idempotencyKey, `payout-${ORDER_ID}-${ARTIST_ID}`);
});

Deno.test("deducts each artist's own label cost independently in a multi-artist order", async () => {
  reset();

  const ARTIST2_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  const FULFILLMENT_A_ID = "aaaaaaaa-ffff-ffff-ffff-ffffffffffff";
  const FULFILLMENT_B_ID = "bbbbbbbb-ffff-ffff-ffff-ffffffffffff";

  // Each artist has their own fulfillment row — paid out independently.
  // Artist A: 3000 cents, own label cost 300
  // Artist B: 1000 cents, own label cost 100
  // Artist A platform fee = Math.round(3000 × 0.10) = 300 → transfer 3000 - 300 - 300 = 2400
  // Artist B platform fee = Math.round(1000 × 0.10) = 100 → transfer 1000 - 100 - 100 = 800

  // 1. Initial fetch returns 2 fulfillment rows
  supabaseMock.queue([
    { id: FULFILLMENT_A_ID, order_id: ORDER_ID, artist_id: ARTIST_ID },
    { id: FULFILLMENT_B_ID, order_id: ORDER_ID, artist_id: ARTIST2_ID },
  ]);

  // Loop iteration 1 — process fulfillment A
  supabaseMock.queue([{ id: FULFILLMENT_A_ID }]); // lock A
  supabaseMock.queue([{ item_price: 3000, quantity: 1, label_cost_cents: 300 }]); // items A
  supabaseMock.queue({ stripe_connect_id: "acct_A", payout_enabled: true, custom_fee_percent: null, custom_fee_expires_at: null }); // account A
  supabaseMock.queue(null); // mark A paid
  supabaseMock.queue([{ id: FULFILLMENT_B_ID }]); // B is still unpaid → skip transactions update

  // Loop iteration 2 — process fulfillment B
  supabaseMock.queue([{ id: FULFILLMENT_B_ID }]); // lock B
  supabaseMock.queue([{ item_price: 1000, quantity: 1, label_cost_cents: 100 }]); // items B
  supabaseMock.queue({ stripe_connect_id: "acct_B", payout_enabled: true, custom_fee_percent: null, custom_fee_expires_at: null }); // account B
  supabaseMock.queue(null); // mark B paid
  supabaseMock.queue([]);   // all paid → update transactions
  supabaseMock.queue(null); // transactions update

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.processed.length, 2);
  assertEquals(stripeRecorder.transferCalls.length, 2);

  const byDest = Object.fromEntries(
    stripeRecorder.transferCalls.map((t) => [t.params.destination, t.params.amount]),
  );
  assertEquals(byDest["acct_A"], 2400);
  assertEquals(byDest["acct_B"], 800);
});

Deno.test("uses the artist's custom fee rate instead of the platform default", async () => {
  reset();

  // itemsCents = 2000 (1 item × $20), custom rate 10%
  // platformFee = Math.round(2000 × 10 / 100) = 200
  // transferAmount = 2000 - 200 - 0 (no label cost) = 1800
  supabaseMock.queue([fulfillmentRow]);
  supabaseMock.queue([{ id: FULFILLMENT_ID }]); // lock succeeds
  supabaseMock.queue([{ item_price: 2000, quantity: 1, label_cost_cents: 0 }]);
  supabaseMock.queue({ stripe_connect_id: "acct_test123", payout_enabled: true, custom_fee_percent: 10, custom_fee_expires_at: null });
  supabaseMock.queue(null); // mark paid
  supabaseMock.queue([]);   // all paid
  supabaseMock.queue(null); // transactions update

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.processed, [LABEL]);
  assertEquals(stripeRecorder.transferCalls.length, 1);
  assertEquals(stripeRecorder.transferCalls[0].params.amount, 1800);
});

Deno.test("falls back to the platform default rate when the artist's custom rate has expired", async () => {
  reset();

  // itemsCents = 2000, expired 20% rate → falls back to 10%
  // platformFee = Math.round(2000 × 10 / 100) = 200
  // transferAmount = 2000 - 200 = 1800
  supabaseMock.queue([fulfillmentRow]);
  supabaseMock.queue([{ id: FULFILLMENT_ID }]); // lock succeeds
  supabaseMock.queue([{ item_price: 2000, quantity: 1, label_cost_cents: 0 }]);
  supabaseMock.queue({ stripe_connect_id: "acct_test123", payout_enabled: true, custom_fee_percent: 20, custom_fee_expires_at: "2020-01-01T00:00:00Z" }); // expired
  supabaseMock.queue(null); // mark paid
  supabaseMock.queue([]);   // all paid
  supabaseMock.queue(null); // transactions update

  const res = await handler(makeRequest());
  assertEquals(res.status, 200);
  assertEquals(stripeRecorder.transferCalls[0].params.amount, 1800);
});
