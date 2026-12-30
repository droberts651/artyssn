import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { stripeRecorder } from "./mocks/stripe.ts";
import { handler } from "../process-payment/index.ts";

// ─── shared fixtures ──────────────────────────────────────────────────────────

const ITEM_ID = "11111111-1111-1111-1111-111111111111";
const ITEM2_ID = "55555555-5555-5555-5555-555555555555";
const ARTIST_ID = "22222222-2222-2222-2222-222222222222";
const USER_ID = "33333333-3333-3333-3333-333333333333";
const ORDER_ID = "44444444-4444-4444-4444-444444444444";

const shippingInfo = {
  name: "Jane Doe",
  email: "jane@example.com",
  address: "123 Main St",
  city: "Springfield",
  state: "CA",
  zipCode: "12345",
};

// DB record returned by the items fetch. price = $25 → 2500 cents.
const dbItem = {
  id: ITEM_ID,
  price: 25.0,
  quantity: 10,
  title: "Test Painting",
  artist_id: ARTIST_ID,
  image_url: null,
  free_shipping: false,
};

// The flat-rate ("fallback") tier shape calculate-shipping returns when
// EasyPost/ship-from-address isn't available — no real rate_id/shipment_id.
// `cents` here is deliberately a FORGED value (1¢): process-payment must
// never use it — the real amount comes only from the matching shipping_quotes
// row below. Every happy-path test below is therefore implicitly a regression
// test for that.
const FALLBACK_TIER = {
  artistId: ARTIST_ID,
  tier: "standard" as const,
  carrier: "fallback",
  service: "Standard",
  rate_id: "",
  shipment_id: "",
  cents: 1,
  delivery_days: null,
};

// The server-persisted quote row calculate-shipping would have written for
// FALLBACK_TIER. This — not the client's `cents` — is what process-payment
// actually charges.
const FALLBACK_QUOTE_ROW = {
  artist_id: ARTIST_ID,
  tier: "standard",
  carrier: "fallback",
  service: "Standard",
  rate_id: "",
  shipment_id: "",
  cents: 700,
  delivery_days: null,
};

const standardBody = {
  items: [{ id: ITEM_ID, quantity: 1 }],
  shippingInfo,
  selectedTiers: [FALLBACK_TIER],
};

function makeRequest(body: Record<string, unknown>, token = "valid-token"): Request {
  return new Request("https://example.com/process-payment", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

// Queue the full happy-path responses for a single-item order (quantity=1,
// price=$25, verified shipping=700 via FALLBACK_QUOTE_ROW). Stripe and
// post-order calls are included.
function queueHappyPath(): void {
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } }); // auth.getUser
  supabaseMock.queue(true);                                                   // check_rate_limit RPC
  supabaseMock.queue([dbItem]);                                               // items fetch
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);                   // cart_reservations
  supabaseMock.queue(true);                                                   // decrement_item_stock
  supabaseMock.queue(null);                                                   // cart_reservations delete
  supabaseMock.queue([FALLBACK_QUOTE_ROW]);                                   // shipping_quotes select
  // stripe.paymentIntents.create fires here (recorder, no queue entry)
  supabaseMock.queue({                                                        // orders insert
    id: ORDER_ID,
    shipping_address: JSON.stringify(shippingInfo),
  });
  supabaseMock.queue(null);                                                   // order_fulfillments insert (per-artist rows)
  supabaseMock.queue(null);                                                   // order_fulfillments update (verified quoted shipping fields)
  supabaseMock.queue([]);                                                     // artist_accounts fetch (no custom rate → platform default)
  supabaseMock.queue(null);                                                   // transactions insert
  supabaseMock.queue(null);                                                   // order_items insert
  // No trailing profiles/order_fulfillments queue entries — order emails
  // are sent from stripe-webhook's payment_intent.succeeded handler now,
  // not from process-payment. See stripe-webhook.test.ts.
}

function reset(): void {
  supabaseMock.reset();
  stripeRecorder.reset();
}

// ─── tests ───────────────────────────────────────────────────────────────────

Deno.test("rejects missing Authorization header", async () => {
  reset();
  const req = new Request("https://example.com/process-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(standardBody),
  });
  const res = await handler(req);
  const json = await res.json();
  assertEquals(res.status, 400);
  assertEquals(json.error, "Missing authorization header");
});

Deno.test("rejects when reservation is missing or expired", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } }); // auth
  supabaseMock.queue(true);                                                   // rate limit
  supabaseMock.queue([dbItem]);                                               // items
  supabaseMock.queue([]);                                                     // cart_reservations → empty

  const res = await handler(makeRequest(standardBody));
  const json = await res.json();

  assertEquals(res.status, 400);
  // Error message includes item title and the word "reservation"
  assertStringIncludes(json.error, dbItem.title);
  assertStringIncludes(json.error, "reservation");
});

Deno.test("calculates order total from DB price, ignoring any client-supplied price", async () => {
  reset();
  // DB says $25.00 → 2500 cents. Verified shipping = 700 (from the quote row,
  // not the client's forged cents:1). grandTotal must be 3200.
  queueHappyPath();

  const res = await handler(makeRequest(standardBody));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(typeof json.clientSecret, "string");
  assertEquals(json.orderId, ORDER_ID);

  assertEquals(stripeRecorder.paymentIntentCalls.length, 1);
  assertEquals(stripeRecorder.paymentIntentCalls[0].amount, 2500 + 700); // 3200
});

Deno.test("charges and records the database sale price", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, sale_price: 18 }]);
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);
  supabaseMock.queue(true);
  supabaseMock.queue(null);
  supabaseMock.queue([FALLBACK_QUOTE_ROW]);
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) });

  const res = await handler(makeRequest({ ...standardBody, items: [{ id: ITEM_ID, quantity: 1, price: 18 }] }));
  await res.json();

  assertEquals(res.status, 200);
  assertEquals(stripeRecorder.paymentIntentCalls[0].amount, 1800 + 700);
});

Deno.test("rejects an order whose price rose after the buyer saw it", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, sale_price: 25 }]);
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);

  const res = await handler(makeRequest({ ...standardBody, items: [{ id: ITEM_ID, quantity: 1, price: 18 }] }));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "price of");
  assertEquals(stripeRecorder.paymentIntentCalls.length, 0);
});

Deno.test("rejects an order with no shipping selection when an item isn't free-shipping", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, free_shipping: false }]); // not free-shipping
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);   // valid reservation
  supabaseMock.queue(true);                                   // decrement succeeds
  supabaseMock.queue(null);                                   // reservations deleted
  // No shipping_quotes queue entry — the handler must reject before querying it
  // (selectedByArtist has no entry for ARTIST_ID at all).

  const res = await handler(makeRequest({
    items: [{ id: ITEM_ID, quantity: 1 }],
    shippingInfo,
    // No selectedTiers — this is the exact shape of the original exploit
    // (a bare shippingCents with nothing binding it to a real quote).
  }));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "Missing shipping selection");
  // Stripe must NOT have been charged — the error fires before paymentIntents.create
  assertEquals(stripeRecorder.paymentIntentCalls.length, 0);
});

Deno.test("rejects an order whose selectedTiers doesn't match any live shipping_quotes row", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, free_shipping: false }]);
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);
  supabaseMock.queue(true);
  supabaseMock.queue(null);
  supabaseMock.queue([]); // shipping_quotes select → nothing matches (expired or fabricated)

  const res = await handler(makeRequest({
    items: [{ id: ITEM_ID, quantity: 1 }],
    shippingInfo,
    selectedTiers: [{
      artistId: ARTIST_ID,
      tier: "standard",
      carrier: "USPS",
      service: "Priority",
      rate_id: "rate_fabricated",
      shipment_id: "shpmt_fabricated",
      cents: 1,
      delivery_days: null,
    }],
  }));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "shipping quote has expired");
  assertEquals(stripeRecorder.paymentIntentCalls.length, 0);
});

Deno.test("ignores a forged selectedTiers.cents and charges the amount from the verified shipping_quotes row", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([dbItem]); // $25, not free-shipping
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);
  supabaseMock.queue(true);
  supabaseMock.queue(null);
  supabaseMock.queue([{ // shipping_quotes select — the real, server-computed rate: $12.00
    artist_id: ARTIST_ID,
    tier: "faster",
    carrier: "USPS",
    service: "Priority",
    rate_id: "rate_priority_xyz",
    shipment_id: "shpmt_abc123",
    cents: 1200,
    delivery_days: 2,
  }]);
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) }); // orders insert
  supabaseMock.queue(null); // order_fulfillments insert
  supabaseMock.queue(null); // order_fulfillments update (verified fields)
  supabaseMock.queue([]);   // artist_accounts
  supabaseMock.queue(null); // transactions insert
  supabaseMock.queue(null); // order_items insert

  const res = await handler(makeRequest({
    items: [{ id: ITEM_ID, quantity: 1 }],
    shippingInfo,
    selectedTiers: [{
      artistId: ARTIST_ID,
      tier: "faster",
      carrier: "USPS",
      service: "Priority",
      rate_id: "rate_priority_xyz",
      shipment_id: "shpmt_abc123",
      cents: 1, // forged — a direct API call trying to pay 1¢ for a $12 label
      delivery_days: 2,
    }],
  }));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(typeof json.clientSecret, "string");
  // 2500 (item) + 1200 (real quote) — never 2500 + 1
  assertEquals(stripeRecorder.paymentIntentCalls[0].amount, 3700);

  const fulfillmentUpdate = supabaseMock.updateLog.find((u) => u.table === "order_fulfillments");
  const data = fulfillmentUpdate?.data as Record<string, unknown> | undefined;
  assertEquals(data?.quoted_cents, 1200);
});

Deno.test("rolls back earlier decrements when a later decrement fails", async () => {
  reset();

  const item2 = { ...dbItem, id: ITEM2_ID, title: "Second Piece" };

  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true); // rate limit
  supabaseMock.queue([dbItem, item2]); // both items from DB
  supabaseMock.queue([                 // both reserved
    { item_id: ITEM_ID, quantity: 1 },
    { item_id: ITEM2_ID, quantity: 1 },
  ]);
  supabaseMock.queue(true);  // decrement ITEM_ID  → success
  supabaseMock.queue(false); // decrement ITEM2_ID → fails (stock exhausted)
  supabaseMock.queue(true);  // increment ITEM_ID  → rollback call

  const body = {
    items: [
      { id: ITEM_ID, quantity: 1 },
      { id: ITEM2_ID, quantity: 1 },
    ],
    shippingInfo,
    selectedTiers: [FALLBACK_TIER],
  };
  const res = await handler(makeRequest(body));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertStringIncludes(json.error, item2.title); // error names the failing item

  // increment_item_stock must have been called to undo the first decrement
  const rollback = supabaseMock.rpcLog.find((c) => c.fn === "increment_item_stock");
  assertEquals(rollback !== undefined, true);
  assertEquals(
    (rollback!.params as Record<string, unknown>).p_item_id,
    ITEM_ID,
  );
});

Deno.test("applies a custom, non-expired fee rate to the transaction record", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } }); // auth
  supabaseMock.queue(true);                                                   // rate limit
  supabaseMock.queue([dbItem]);                                               // items ($25 × 1 = 2500 cents)
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);                   // reservation
  supabaseMock.queue(true);                                                   // decrement stock
  supabaseMock.queue(null);                                                   // reservations delete
  supabaseMock.queue([FALLBACK_QUOTE_ROW]);                                   // shipping_quotes select
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) }); // orders insert
  supabaseMock.queue(null);                                                   // order_fulfillments insert (per-artist rows)
  supabaseMock.queue(null);                                                   // order_fulfillments update (verified quoted fields)
  supabaseMock.queue([{ user_id: ARTIST_ID, custom_fee_percent: 10, custom_fee_expires_at: null }]); // artist_accounts — 10% rate, no expiry
  supabaseMock.queue(null);                                                   // transactions insert
  supabaseMock.queue(null);                                                   // order_items insert

  const res = await handler(makeRequest(standardBody));
  assertEquals(res.status, 200);

  const txInsert = supabaseMock.insertLog.find((i) => i.table === "transactions");
  const tx = txInsert!.data as { platform_fee: number; artist_payout: number; effective_fee_percent: number };
  // itemsCents = 2500 (1 × $25). 10% fee = 250, payout = 2250.
  assertEquals(tx.effective_fee_percent, 10);
  assertEquals(tx.platform_fee, 250);
  assertEquals(tx.artist_payout, 2250);
});

Deno.test("persists the verified (not client-forged) shipping quote to order_fulfillments", async () => {
  reset();

  // Queue the full happy path, then add one update call for the verified row.
  queueHappyPath();

  const res = await handler(makeRequest(standardBody));
  assertEquals(res.status, 200);

  // Verify the update was recorded with the server-verified quoted fields —
  // not FALLBACK_TIER's forged cents:1.
  const fulfillmentUpdate = supabaseMock.updateLog.find(
    (u) => u.table === "order_fulfillments",
  );
  const data = fulfillmentUpdate?.data as Record<string, unknown> | undefined;
  assertEquals(data?.quoted_tier, "standard");
  assertEquals(data?.quoted_carrier, "fallback");
  assertEquals(data?.quoted_service, "Standard");
  assertEquals(data?.quoted_rate_id, "");
  assertEquals(data?.quoted_shipment_id, "");
  assertEquals(data?.quoted_cents, 700);
});

Deno.test("all items free-shipping — no shipping_quotes lookup and no order_fulfillments quote update", async () => {
  reset();
  const freeItem = { ...dbItem, free_shipping: true };

  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } }); // auth
  supabaseMock.queue(true);                                                   // rate limit
  supabaseMock.queue([freeItem]);                                             // items
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);                   // reservation
  supabaseMock.queue(true);                                                   // decrement
  supabaseMock.queue(null);                                                   // reservations delete
  // No shipping_quotes queue entry — artistsNeedingShipping is empty, so the
  // handler must never query it.
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) }); // orders insert
  supabaseMock.queue(null);                                                   // order_fulfillments insert
  // No order_fulfillments update queue entry either — nothing to persist.
  supabaseMock.queue([]);                                                     // artist_accounts
  supabaseMock.queue(null);                                                   // transactions insert
  supabaseMock.queue(null);                                                   // order_items insert

  const res = await handler(makeRequest({
    items: [{ id: ITEM_ID, quantity: 1 }],
    shippingInfo,
    // No selectedTiers needed — nothing requires a quote.
  }));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(stripeRecorder.paymentIntentCalls[0].amount, 2500); // no shipping added

  const fulfillmentUpdate = supabaseMock.updateLog.find(
    (u) => u.table === "order_fulfillments",
  );
  assertEquals(fulfillmentUpdate, undefined);
});

Deno.test("reverts to the standard 10% rate once the artist's custom rate has expired", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([dbItem]);
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);
  supabaseMock.queue(true);
  supabaseMock.queue(null);
  supabaseMock.queue([FALLBACK_QUOTE_ROW]); // shipping_quotes select
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) });
  supabaseMock.queue(null); // order_fulfillments insert (per-artist rows)
  supabaseMock.queue(null); // order_fulfillments update (verified quoted fields)
  supabaseMock.queue([{ user_id: ARTIST_ID, custom_fee_percent: 20, custom_fee_expires_at: "2020-01-01T00:00:00Z" }]); // expired
  supabaseMock.queue(null); // transactions insert
  supabaseMock.queue(null); // order_items insert

  const res = await handler(makeRequest(standardBody));
  assertEquals(res.status, 200);

  const txInsert = supabaseMock.insertLog.find((i) => i.table === "transactions");
  const tx = txInsert!.data as { platform_fee: number; effective_fee_percent: number };
  assertEquals(tx.effective_fee_percent, 10);
  assertEquals(tx.platform_fee, 250); // 2500 × 10% = 250
});

Deno.test("charges a buy-one-get-one pair and links the two order lines", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, bogo_percent: 50 }]);
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 2 }]);
  supabaseMock.queue(true);
  supabaseMock.queue(null);
  supabaseMock.queue([FALLBACK_QUOTE_ROW]);
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) });
  supabaseMock.queue(null);
  supabaseMock.queue(null);
  supabaseMock.queue([]);
  supabaseMock.queue(null);
  supabaseMock.queue(null);

  const res = await handler(makeRequest({ ...standardBody, items: [{ id: ITEM_ID, quantity: 2 }] }));
  assertEquals(res.status, 200);

  const tx = supabaseMock.insertLog.find((i) => i.table === "transactions")!.data as { amount_total: number };
  assertEquals(tx.amount_total, 2500 + 1250 + 700);
  const rows = supabaseMock.insertLog.find((i) => i.table === "order_items")!.data as Array<
    { item_price: number; quantity: number; deal_group: string; deal_standalone_cents: number }
  >;
  assertEquals(rows.map((r) => [r.item_price, r.quantity, r.deal_standalone_cents]), [[2500, 1, 2500], [1250, 1, 2500]]);
  assertEquals(rows[0].deal_group, rows[1].deal_group);
});

Deno.test("stops before taking stock if the deal the buyer saw has ended", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([dbItem]); // no active deal any more
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 2 }]);

  const res = await handler(makeRequest({
    ...standardBody,
    items: [{ id: ITEM_ID, quantity: 2 }],
    subtotalCents: 3750,
  }));
  const json = await res.json();
  assertEquals(res.status, 400);
  assertStringIncludes(json.error, "deal on your order has changed");
  assertEquals(supabaseMock.rpcLog.some((c) => c.fn === "decrement_item_stock"), false);
});

