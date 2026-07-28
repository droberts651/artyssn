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

const standardBody = {
  items: [{ id: ITEM_ID, quantity: 1 }],
  shippingInfo,
  shippingCents: 700,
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
// price=$25, shippingCents=700). Stripe and post-order calls are included.
function queueHappyPath(): void {
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } }); // auth.getUser
  supabaseMock.queue(true);                                                   // check_rate_limit RPC
  supabaseMock.queue([dbItem]);                                               // items fetch
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);                   // cart_reservations
  supabaseMock.queue(true);                                                   // decrement_item_stock
  supabaseMock.queue(null);                                                   // cart_reservations delete
  // stripe.paymentIntents.create fires here (recorder, no queue entry)
  supabaseMock.queue({                                                        // orders insert
    id: ORDER_ID,
    shipping_address: JSON.stringify(shippingInfo),
  });
  supabaseMock.queue(null);                                                   // order_fulfillments insert (per-artist rows)
  supabaseMock.queue([]);                                                     // artist_accounts fetch (no custom rate → platform default)
  supabaseMock.queue(null);                                                   // transactions insert
  supabaseMock.queue(null);                                                   // order_items insert
  supabaseMock.queue([{                                                       // profiles (for emails)
    id: ARTIST_ID,
    full_name: "Alice",
    username: "alice@example.com",
  }]);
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
  // DB says $25.00 → 2500 cents. shippingCents = 700. grandTotal must be 3200.
  queueHappyPath();

  const res = await handler(makeRequest(standardBody));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(typeof json.clientSecret, "string");
  assertEquals(json.orderId, ORDER_ID);

  assertEquals(stripeRecorder.paymentIntentCalls.length, 1);
  assertEquals(stripeRecorder.paymentIntentCalls[0].amount, 2500 + 700); // 3200
});

Deno.test("rejects shippingCents=0 when item does not offer free shipping", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, free_shipping: false }]); // not free-shipping
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);   // valid reservation
  supabaseMock.queue(true);                                   // decrement succeeds
  supabaseMock.queue(null);                                   // reservations deleted

  const res = await handler(makeRequest({ ...standardBody, shippingCents: 0 }));
  const json = await res.json();

  assertEquals(res.status, 400);
  assertEquals(
    json.error,
    "Shipping cost cannot be zero — not all items in this order offer free shipping.",
  );
  // Stripe must NOT have been charged — the error fires before paymentIntents.create
  assertEquals(stripeRecorder.paymentIntentCalls.length, 0);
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
    shippingCents: 700,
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
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) }); // orders insert
  supabaseMock.queue(null);                                                   // order_fulfillments insert (per-artist rows)
  supabaseMock.queue([{ user_id: ARTIST_ID, custom_fee_percent: 10, custom_fee_expires_at: null }]); // artist_accounts — 10% rate, no expiry
  supabaseMock.queue(null);                                                   // transactions insert
  supabaseMock.queue(null);                                                   // order_items insert
  supabaseMock.queue([{ id: ARTIST_ID, full_name: "Alice", username: "alice@example.com" }]); // profiles for email

  const res = await handler(makeRequest(standardBody));
  assertEquals(res.status, 200);

  const txInsert = supabaseMock.insertLog.find((i) => i.table === "transactions");
  const tx = txInsert!.data as { platform_fee: number; artist_payout: number; effective_fee_percent: number };
  // itemsCents = 2500 (1 × $25). 10% fee = 250, payout = 2250.
  assertEquals(tx.effective_fee_percent, 10);
  assertEquals(tx.platform_fee, 250);
  assertEquals(tx.artist_payout, 2250);
});

Deno.test("persists selectedTiers to order_fulfillments when provided", async () => {
  reset();

  // Queue the full happy path, then add one update call for the selectedTiers row.
  queueHappyPath();
  supabaseMock.queue(null); // order_fulfillments update (quoted fields)

  const selectedTiers = [
    {
      artistId: ARTIST_ID,
      tier: "faster",
      carrier: "USPS",
      service: "Priority",
      rate_id: "rate_priority_xyz",
      shipment_id: "shpmt_abc123",
      cents: 1200,
      delivery_days: 2,
    },
  ];

  const res = await handler(makeRequest({ ...standardBody, selectedTiers }));
  assertEquals(res.status, 200);

  // Verify the update was recorded with the right quoted fields
  const fulfillmentUpdate = supabaseMock.updateLog.find(
    (u) => u.table === "order_fulfillments",
  );
  const data = fulfillmentUpdate?.data as Record<string, unknown> | undefined;
  assertEquals(data?.quoted_tier, "faster");
  assertEquals(data?.quoted_carrier, "USPS");
  assertEquals(data?.quoted_service, "Priority");
  assertEquals(data?.quoted_rate_id, "rate_priority_xyz");
  assertEquals(data?.quoted_shipment_id, "shpmt_abc123");
  assertEquals(data?.quoted_cents, 1200);
});

Deno.test("selectedTiers omitted — no order_fulfillments update is performed", async () => {
  reset();
  queueHappyPath();

  // No selectedTiers → the update block must NOT run, so no extra queue entry needed
  const res = await handler(makeRequest(standardBody));
  assertEquals(res.status, 200);

  // updateLog must have no order_fulfillments entries
  const fulfillmentUpdate = supabaseMock.updateLog.find(
    (u) => u.table === "order_fulfillments",
  );
  assertEquals(fulfillmentUpdate, undefined);
});

Deno.test("reverts to the standard 15% rate once the artist's custom rate has expired", async () => {
  reset();
  supabaseMock.queue({ user: { id: USER_ID, email: shippingInfo.email } });
  supabaseMock.queue(true);
  supabaseMock.queue([dbItem]);
  supabaseMock.queue([{ item_id: ITEM_ID, quantity: 1 }]);
  supabaseMock.queue(true);
  supabaseMock.queue(null);
  supabaseMock.queue({ id: ORDER_ID, shipping_address: JSON.stringify(shippingInfo) });
  supabaseMock.queue(null); // order_fulfillments insert (per-artist rows)
  supabaseMock.queue([{ user_id: ARTIST_ID, custom_fee_percent: 10, custom_fee_expires_at: "2020-01-01T00:00:00Z" }]); // expired
  supabaseMock.queue(null);
  supabaseMock.queue(null);
  supabaseMock.queue([{ id: ARTIST_ID, full_name: "Alice", username: "alice@example.com" }]);

  const res = await handler(makeRequest(standardBody));
  assertEquals(res.status, 200);

  const txInsert = supabaseMock.insertLog.find((i) => i.table === "transactions");
  const tx = txInsert!.data as { platform_fee: number; effective_fee_percent: number };
  assertEquals(tx.effective_fee_percent, 15);
  assertEquals(tx.platform_fee, 375); // 2500 × 15% = 375
});
