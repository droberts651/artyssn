import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import {
  setBalanceTxFee,
  setChargesResult,
  setWebhookError,
  setWebhookEvent,
  stripeRecorder,
} from "./mocks/stripe.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("STRIPE_SECRET_KEY", "sk_test_xxx");
Deno.env.set("STRIPE_WEBHOOK_SECRET", "whsec_test");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

// Importing the module runs serve(handler) at module level, capturing the handler.
await import("../stripe-webhook/index.ts");
const handler = getHandler();

// ─── fixtures ─────────────────────────────────────────────────────────────────

const ORDER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ARTIST_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const ITEM_ID = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const PI_ID = "pi_test_webhook123";
const CONNECT_ACCT_ID = "acct_test456";

function makeRequest(body: string, signature?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signature !== undefined) headers["stripe-signature"] = signature;
  return new Request("https://example.com/stripe-webhook", {
    method: "POST",
    headers,
    body,
  });
}

// ── tests ─────────────────────────────────────────────────────────────────────

Deno.test("stripe-webhook — missing stripe-signature returns 400", async () => {
  const res = await handler(makeRequest("{}"));
  assertEquals(res.status, 400);
  assertStringIncludes(await res.text(), "Missing stripe-signature");
});

Deno.test("stripe-webhook — invalid signature returns 400 with no DB writes", async () => {
  supabaseMock.reset();
  setWebhookError(new Error("No signatures found matching the expected signature for payload"));

  const res = await handler(makeRequest("{}", "bad_sig"));
  assertEquals(res.status, 400);
  assertStringIncludes(await res.text(), "Webhook Error");
  assertEquals(supabaseMock.updateLog.length, 0);
  assertEquals(supabaseMock.insertLog.length, 0);

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — account.updated syncs payout_enabled", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "account.updated",
    data: {
      object: {
        id: CONNECT_ACCT_ID,
        charges_enabled: true,
        payouts_enabled: true,
      },
    },
  });
  supabaseMock.queue(null); // artist_accounts update

  const res = await handler(makeRequest("{}", "valid-sig"));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.received, true);
  assertEquals(supabaseMock.updateLog.length, 1);
  assertEquals(supabaseMock.updateLog[0].table, "artist_accounts");
  assertEquals((supabaseMock.updateLog[0].data as any).payout_enabled, true);

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — account.updated with incomplete onboarding sets payout_enabled=false", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "account.updated",
    data: {
      object: { id: CONNECT_ACCT_ID, charges_enabled: true, payouts_enabled: false },
    },
  });
  supabaseMock.queue(null); // artist_accounts update

  const res = await handler(makeRequest("{}", "valid-sig"));
  assertEquals(res.status, 200);
  assertEquals((supabaseMock.updateLog[0].data as any).payout_enabled, false);

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — payment_intent.succeeded marks order paid and records sales", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  setWebhookEvent({
    type: "payment_intent.succeeded",
    data: { object: { id: PI_ID } },
  });
  setChargesResult([{ balance_transaction: "txn_test789" }]);
  setBalanceTxFee(59);

  // DB call order inside the handler:
  // 1. orders.select (find order by stripe_payment_intent_id)
  // 2. orders.update (status → "paid")
  // 3. stripe.charges.list — stripe mock, not queued
  // 4. stripe.balanceTransactions.retrieve — stripe mock, not queued
  // 5. transactions.update (status → "completed", stripe_fee_cents)
  // 6. order_items.select (fetch items for sales records)
  // 7. sales.insert
  supabaseMock.queue({ id: ORDER_ID, status: "pending", user_id: USER_ID });
  supabaseMock.queue(null); // orders update
  supabaseMock.queue(null); // transactions update
  supabaseMock.queue([{
    product_id: ITEM_ID,
    quantity: 2,
    item_price: 2500,
    items: { artist_id: ARTIST_ID },
  }]);
  supabaseMock.queue(null); // sales insert

  const res = await handler(makeRequest("{}", "valid-sig"));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.received, true);

  assertEquals(supabaseMock.updateLog[0].table, "orders");
  assertEquals((supabaseMock.updateLog[0].data as any).status, "paid");

  assertEquals(supabaseMock.updateLog[1].table, "transactions");
  assertEquals((supabaseMock.updateLog[1].data as any).status, "completed");
  assertEquals((supabaseMock.updateLog[1].data as any).stripe_fee_cents, 59);

  assertEquals(supabaseMock.insertLog.length, 1);
  assertEquals(supabaseMock.insertLog[0].table, "sales");
  const sales = supabaseMock.insertLog[0].data as any[];
  assertEquals(sales[0].item_id, ITEM_ID);
  assertEquals(sales[0].artist_id, ARTIST_ID);
  assertEquals(sales[0].quantity, 2);
  // item_price is in cents; handler converts: (2500 * 2) / 100 = 50
  assertEquals(sales[0].total_amount, 50);

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — payment_intent.succeeded already paid is idempotent (no writes)", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  setWebhookEvent({
    type: "payment_intent.succeeded",
    data: { object: { id: PI_ID } },
  });

  // Handler returns 200 immediately after seeing status === "paid".
  supabaseMock.queue({ id: ORDER_ID, status: "paid", user_id: USER_ID });

  const res = await handler(makeRequest("{}", "valid-sig"));
  assertEquals(res.status, 200);
  assertEquals(supabaseMock.updateLog.length, 0);
  assertEquals(supabaseMock.insertLog.length, 0);

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — payment_intent.payment_failed restores stock and marks order", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "payment_intent.payment_failed",
    data: { object: { id: PI_ID } },
  });

  // DB call order:
  // 1. orders.select (find order by stripe_payment_intent_id)
  // 2. order_items.select (fetch items for stock restore)
  // 3. rpc increment_item_stock (one per item)
  // 4+5. Promise.all: orders.update + transactions.update
  supabaseMock.queue({ id: ORDER_ID, status: "pending" });
  supabaseMock.queue([{ product_id: ITEM_ID, quantity: 3 }]);
  supabaseMock.queue(null); // rpc
  supabaseMock.queue(null); // orders update (Promise.all[0])
  supabaseMock.queue(null); // transactions update (Promise.all[1])

  const res = await handler(makeRequest("{}", "valid-sig"));
  assertEquals(res.status, 200);

  assertEquals(supabaseMock.rpcLog.length, 1);
  assertEquals(supabaseMock.rpcLog[0].fn, "increment_item_stock");
  assertEquals((supabaseMock.rpcLog[0].params as any).p_item_id, ITEM_ID);
  assertEquals((supabaseMock.rpcLog[0].params as any).p_quantity, 3);

  assertEquals(supabaseMock.updateLog[0].table, "orders");
  assertEquals((supabaseMock.updateLog[0].data as any).status, "payment_failed");
  assertEquals(supabaseMock.updateLog[1].table, "transactions");
  assertEquals((supabaseMock.updateLog[1].data as any).status, "payment_failed");

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — payment_intent.payment_failed skips stock restore if already non-pending", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "payment_intent.payment_failed",
    data: { object: { id: PI_ID } },
  });

  supabaseMock.queue({ id: ORDER_ID, status: "payment_failed" }); // already processed

  const res = await handler(makeRequest("{}", "valid-sig"));
  assertEquals(res.status, 200);
  assertEquals(supabaseMock.updateLog.length, 0);
  assertEquals(supabaseMock.rpcLog.length, 0);

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — unhandled event type returns 200 with no DB writes", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "customer.created",
    data: { object: {} },
  });

  const res = await handler(makeRequest("{}", "valid-sig"));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.received, true);
  assertEquals(supabaseMock.updateLog.length, 0);
  assertEquals(supabaseMock.insertLog.length, 0);

  stripeRecorder.reset();
  supabaseMock.reset();
});
