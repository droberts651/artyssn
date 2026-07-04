import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { stripeRecorder } from "./mocks/stripe.ts";
import { handler } from "../process-payouts/index.ts";

// The handler checks req.headers["x-cron-secret"] === Deno.env.get("CRON_SECRET").
// Set it once at module level so every test's makeRequest() passes the auth check.
Deno.env.set("CRON_SECRET", "test-cron-secret");

const ORDER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ARTIST_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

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

// A minimal eligible order with a single item from one artist.
const eligibleOrder = {
  id: ORDER_ID,
  order_items: [{ artist_id: ARTIST_ID, item_price: 2000, quantity: 1, label_cost_cents: 0 }],
};

// ─── tests ───────────────────────────────────────────────────────────────────

Deno.test("skips order already claimed by a concurrent cron run", async () => {
  reset();

  supabaseMock.queue([eligibleOrder]); // fetch eligible orders → 1 found
  supabaseMock.queue([]);              // conditional UPDATE returns [] → lock failed

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.skipped, [ORDER_ID]);
  assertEquals(json.processed, []);
  // No Stripe transfer should have been attempted
  assertEquals(stripeRecorder.transferCalls.length, 0);
});

Deno.test("transfers correct amount after platform fee and artist's own label cost", async () => {
  reset();

  // itemsCents = 2000 (1 item × $20)
  // platformFee = Math.round(2000 × 15 / 100) = 300
  // artistLabelCost = 200 (from order_items.label_cost_cents)
  // transferAmount = 2000 - 300 - 200 = 1500
  const orderWithLabel = {
    id: ORDER_ID,
    order_items: [{ artist_id: ARTIST_ID, item_price: 2000, quantity: 1, label_cost_cents: 200 }],
  };

  supabaseMock.queue([orderWithLabel]);   // eligible orders
  supabaseMock.queue([{ id: ORDER_ID }]); // lock succeeds (UPDATE returned a row)
  supabaseMock.queue([{                   // artist_accounts
    user_id: ARTIST_ID,
    stripe_connect_id: "acct_test123",
    payout_enabled: true,
  }]);
  // stripe.transfers.create fires here (recorder)
  supabaseMock.queue(null); // orders.update({ payout_status: "paid" })  — Promise.all[0]
  supabaseMock.queue(null); // transactions.update({ payout_status: "paid" }) — Promise.all[1]

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.processed, [ORDER_ID]);
  assertEquals(json.failed, []);

  assertEquals(stripeRecorder.transferCalls.length, 1);
  const transfer = stripeRecorder.transferCalls[0];
  assertEquals(transfer.params.amount, 1500);
  assertEquals(transfer.params.destination, "acct_test123");
  assertEquals(transfer.idempotencyKey, `payout-${ORDER_ID}-${ARTIST_ID}`);
});

Deno.test("deducts each artist's own label cost independently in a multi-artist order", async () => {
  reset();

  const ARTIST2_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";

  // Each artist ships their own items with their own label — no cross-artist allocation.
  // Artist A: 3000 cents, own label cost 300
  // Artist B: 1000 cents, own label cost 100
  // Artist A platform fee = Math.round(3000 × 0.15) = 450
  // Artist B platform fee = Math.round(1000 × 0.15) = 150
  // Artist A transfer = 3000 - 450 - 300 = 2250
  // Artist B transfer = 1000 - 150 - 100 = 750
  const multiArtistOrder = {
    id: ORDER_ID,
    order_items: [
      { artist_id: ARTIST_ID,  item_price: 3000, quantity: 1, label_cost_cents: 300 },
      { artist_id: ARTIST2_ID, item_price: 1000, quantity: 1, label_cost_cents: 100 },
    ],
  };

  supabaseMock.queue([multiArtistOrder]);
  supabaseMock.queue([{ id: ORDER_ID }]); // lock
  supabaseMock.queue([                    // artist accounts for both
    { user_id: ARTIST_ID,  stripe_connect_id: "acct_A", payout_enabled: true },
    { user_id: ARTIST2_ID, stripe_connect_id: "acct_B", payout_enabled: true },
  ]);
  // Two stripe.transfers.create calls follow
  supabaseMock.queue(null); // orders.update paid
  supabaseMock.queue(null); // transactions.update paid

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.processed, [ORDER_ID]);
  assertEquals(stripeRecorder.transferCalls.length, 2);

  const byDest = Object.fromEntries(
    stripeRecorder.transferCalls.map((t) => [t.params.destination, t.params.amount]),
  );
  assertEquals(byDest["acct_A"], 2250);
  assertEquals(byDest["acct_B"], 750);
});

Deno.test("uses the artist's custom fee rate instead of the platform default", async () => {
  reset();

  // itemsCents = 2000 (1 item × $20), custom rate 10%
  // platformFee = Math.round(2000 × 10 / 100) = 200
  // transferAmount = 2000 - 200 - 0 (no label cost) = 1800
  const order = {
    id: ORDER_ID,
    order_items: [{ artist_id: ARTIST_ID, item_price: 2000, quantity: 1, label_cost_cents: 0 }],
  };

  supabaseMock.queue([order]);
  supabaseMock.queue([{ id: ORDER_ID }]); // lock succeeds
  supabaseMock.queue([{                    // artist_accounts — 10% custom rate, no expiry
    user_id: ARTIST_ID,
    stripe_connect_id: "acct_test123",
    payout_enabled: true,
    custom_fee_percent: 10,
    custom_fee_expires_at: null,
  }]);
  supabaseMock.queue(null); // orders.update paid
  supabaseMock.queue(null); // transactions.update paid

  const res = await handler(makeRequest());
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.processed, [ORDER_ID]);
  assertEquals(stripeRecorder.transferCalls.length, 1);
  assertEquals(stripeRecorder.transferCalls[0].params.amount, 1800);
});

Deno.test("falls back to the platform default rate when the artist's custom rate has expired", async () => {
  reset();

  // itemsCents = 2000, expired 10% rate → falls back to 15%
  // platformFee = Math.round(2000 × 15 / 100) = 300
  // transferAmount = 2000 - 300 = 1700
  const order = {
    id: ORDER_ID,
    order_items: [{ artist_id: ARTIST_ID, item_price: 2000, quantity: 1, label_cost_cents: 0 }],
  };

  supabaseMock.queue([order]);
  supabaseMock.queue([{ id: ORDER_ID }]);
  supabaseMock.queue([{
    user_id: ARTIST_ID,
    stripe_connect_id: "acct_test123",
    payout_enabled: true,
    custom_fee_percent: 10,
    custom_fee_expires_at: "2020-01-01T00:00:00Z", // expired
  }]);
  supabaseMock.queue(null);
  supabaseMock.queue(null);

  const res = await handler(makeRequest());
  assertEquals(res.status, 200);
  assertEquals(stripeRecorder.transferCalls[0].params.amount, 1700);
});
