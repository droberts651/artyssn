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
const DISPUTE_ID = "dp_test_dispute123";

// Helper to intercept Resend calls made via fetch during dispute tests.
function mockResendFetch(): { calls: Array<{ to: string; subject: string }>; restore: () => void } {
  const calls: Array<{ to: string; subject: string }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("resend.com")) {
      const body = init?.body ? JSON.parse(init.body as string) : {};
      calls.push({ to: body.to, subject: body.subject });
      return new Response("{}", { status: 200 });
    }
    return originalFetch(url as any, init);
  };
  return { calls, restore: () => { globalThis.fetch = originalFetch; } };
}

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
  // 8. auth.admin.getUserById (order confirmation emails) — no user found here,
  //    so the email block skips cleanly; see the dedicated email tests below.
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
  supabaseMock.queue({ user: null }); // auth.admin.getUserById — no account email found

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

// ── payment_intent.succeeded: order confirmation emails ────────────────────
// Regression coverage for the report: these used to fire from process-payment
// right after creating the PaymentIntent (before payment succeeded), to the
// client-supplied shippingInfo.email rather than the authenticated account's
// real address. Now they only fire from here, and the customer copy goes to
// the account email resolved via auth.admin.getUserById(order.user_id) — the
// order's stored shipping_address.email (attacker-controllable at checkout
// time) must never be used as a send target.

Deno.test("stripe-webhook — payment_intent.succeeded sends the customer confirmation to the account's real email, not shipping_address", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  setWebhookEvent({
    type: "payment_intent.succeeded",
    data: { object: { id: PI_ID } },
  });
  setChargesResult([]);

  const shippingAddress = {
    name: "Jane Doe",
    address: "123 Main St",
    city: "Springfield",
    state: "CA",
    zipCode: "12345",
    // Deliberately different from the account's real email below — this is
    // exactly the field the report showed being used as the send target.
    email: "attacker-controlled@evil.example",
  };

  supabaseMock.queue({ id: ORDER_ID, status: "pending", user_id: USER_ID, shipping_address: JSON.stringify(shippingAddress) });
  supabaseMock.queue(null); // orders update
  supabaseMock.queue(null); // transactions update
  supabaseMock.queue([{
    product_id: ITEM_ID,
    quantity: 1,
    item_price: 2500,
    item_title: "Hand-thrown Mug",
    items: { artist_id: ARTIST_ID },
  }]);
  supabaseMock.queue(null); // sales insert
  supabaseMock.queue({ user: { email: "real-account-email@example.com" } }); // auth.admin.getUserById
  supabaseMock.queue([{ id: ARTIST_ID, full_name: "Alice", username: "alice@example.com" }]); // profiles
  supabaseMock.queue([{ artist_id: ARTIST_ID, notes: "Please gift wrap", quoted_cents: 700 }]); // order_fulfillments

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200);

    assertEquals(calls.length, 2);
    const customerEmail = calls.find((c) => c.subject.startsWith("Order Confirmed"));
    const artistEmail = calls.find((c) => c.subject.startsWith("New Order"));

    assertEquals(customerEmail?.to, "real-account-email@example.com");
    assertEquals(artistEmail?.to, "alice@example.com");
  } finally {
    restore();
    stripeRecorder.reset();
    supabaseMock.reset();
  }
});

Deno.test("stripe-webhook — payment_intent.succeeded skips order emails silently when no account email is found", async () => {
  supabaseMock.reset();
  stripeRecorder.reset();
  setWebhookEvent({
    type: "payment_intent.succeeded",
    data: { object: { id: PI_ID } },
  });
  setChargesResult([]);

  supabaseMock.queue({ id: ORDER_ID, status: "pending", user_id: USER_ID, shipping_address: "{}" });
  supabaseMock.queue(null); // orders update
  supabaseMock.queue(null); // transactions update
  supabaseMock.queue([{
    product_id: ITEM_ID, quantity: 1, item_price: 2500, item_title: "Mug",
    items: { artist_id: ARTIST_ID },
  }]);
  supabaseMock.queue(null); // sales insert
  supabaseMock.queue({ user: null }); // auth.admin.getUserById — deleted/missing account

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200); // order processing already succeeded — must not fail the webhook
    assertEquals(calls.length, 0);
  } finally {
    restore();
    stripeRecorder.reset();
    supabaseMock.reset();
  }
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

Deno.test("stripe-webhook — charge.dispute.created records dispute and emails admin + artist", async () => {
  supabaseMock.reset();
  const evidenceDueBy = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  setWebhookEvent({
    type: "charge.dispute.created",
    livemode: false,
    data: {
      object: {
        id: DISPUTE_ID,
        payment_intent: PI_ID,
        amount: 4500,
        reason: "product_not_received",
        evidence_details: { due_by: evidenceDueBy },
      },
    },
  });

  // DB call order inside the handler:
  // 1. stripe_disputes.select (idempotency check) → null, not seen before
  // 2. orders.select (resolve order_id from payment_intent, maybeSingle)
  // 3. stripe_disputes.insert
  // 4. profiles.select (admin emails, role='admin')
  // 5. admin_inbox.insert
  // 6. order_items.select (find artist(s) on this order)
  // 7. auth.admin.getUserById(artistId)
  // 8. profiles.select (artist full_name)
  supabaseMock.queue(null); // stripe_disputes select — not a duplicate
  supabaseMock.queue({ id: ORDER_ID }); // orders select
  supabaseMock.queue(null); // stripe_disputes insert
  supabaseMock.queue([{ username: "admin@test.com" }]); // profiles select (admins)
  supabaseMock.queue(null); // admin_inbox insert
  supabaseMock.queue([{ item_title: "Hand-thrown Mug", quantity: 1, artist_id: ARTIST_ID }]); // order_items select
  supabaseMock.queue({ user: { email: "artist@example.com" } }); // auth.admin.getUserById
  supabaseMock.queue({ full_name: "Jamie Artist" }); // profiles select

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.received, true);

    assertEquals(supabaseMock.insertLog.length, 2);
    assertEquals(supabaseMock.insertLog[0].table, "stripe_disputes");
    const inserted = supabaseMock.insertLog[0].data as any;
    assertEquals(inserted.dispute_id, DISPUTE_ID);
    assertEquals(inserted.order_id, ORDER_ID);
    assertEquals(inserted.amount_cents, 4500);
    assertEquals(inserted.reason, "product_not_received");
    assertEquals(inserted.status, "needs_response");

    assertEquals(supabaseMock.insertLog[1].table, "admin_inbox");
    const inboxRow = supabaseMock.insertLog[1].data as any;
    assertEquals(inboxRow.type, "dispute");
    assertStringIncludes(inboxRow.subject, "New chargeback dispute");

    // Admin alert + artist notice — both best-effort emails attempted.
    assertEquals(calls.length, 2);
    assertEquals(calls[0].to, "admin@test.com");
    assertEquals(calls[1].to, "artist@example.com");
  } finally {
    restore();
  }

  stripeRecorder.reset();
  supabaseMock.reset();
});

// ── alertAdmin: reads ADMIN_ALERT_EMAIL, never a hardcoded address ─────────
// Regression coverage for the report: alertAdmin used to hardcode a personal
// Gmail address. Both tests force the same internal failure (a bad
// stripe_disputes insert) so alertAdmin actually fires, then check its
// behavior differs only by whether ADMIN_ALERT_EMAIL is set.

Deno.test("stripe-webhook — alertAdmin sends to ADMIN_ALERT_EMAIL, not a hardcoded address", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "charge.dispute.created",
    livemode: false,
    data: { object: { id: DISPUTE_ID, payment_intent: PI_ID, amount: 4500, reason: "product_not_received" } },
  });

  supabaseMock.queue(null); // stripe_disputes select — not a duplicate
  supabaseMock.queue({ id: ORDER_ID }); // orders select
  supabaseMock.queue(null, { message: "insert failed" }); // stripe_disputes insert — forced failure -> catch -> alertAdmin

  Deno.env.set("ADMIN_ALERT_EMAIL", "admin-alert@example.com");
  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200); // still 200 to Stripe — no retries wanted

    assertEquals(calls.length, 1);
    assertEquals(calls[0].to, "admin-alert@example.com");
    assertStringIncludes(calls[0].subject, "Webhook error");
  } finally {
    restore();
    Deno.env.delete("ADMIN_ALERT_EMAIL");
    stripeRecorder.reset();
    supabaseMock.reset();
  }
});

Deno.test("stripe-webhook — alertAdmin skips silently (no email, no crash) when ADMIN_ALERT_EMAIL is unset", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "charge.dispute.created",
    livemode: false,
    data: { object: { id: DISPUTE_ID, payment_intent: PI_ID, amount: 4500, reason: "product_not_received" } },
  });

  supabaseMock.queue(null);
  supabaseMock.queue({ id: ORDER_ID });
  supabaseMock.queue(null, { message: "insert failed" });

  Deno.env.delete("ADMIN_ALERT_EMAIL");
  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200);
    assertEquals(calls.length, 0);
  } finally {
    restore();
    stripeRecorder.reset();
    supabaseMock.reset();
  }
});

Deno.test("stripe-webhook — charge.dispute.created is idempotent (no double-insert, no double-email)", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "charge.dispute.created",
    livemode: false,
    data: {
      object: {
        id: DISPUTE_ID,
        payment_intent: PI_ID,
        amount: 4500,
        reason: "product_not_received",
        evidence_details: { due_by: null },
      },
    },
  });

  supabaseMock.queue({ id: "existing-row-id" }); // stripe_disputes select — already recorded

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200);
    assertEquals(supabaseMock.insertLog.length, 0);
    assertEquals(calls.length, 0);
  } finally {
    restore();
  }

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — charge.dispute.closed updates the dispute row and emails admin the outcome", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "charge.dispute.closed",
    livemode: false,
    data: {
      object: {
        id: DISPUTE_ID,
        payment_intent: PI_ID,
        amount: 4500,
        reason: "product_not_received",
        status: "won",
      },
    },
  });

  // DB call order: stripe_disputes.select (find existing row), stripe_disputes.update,
  // profiles.select (admin emails), admin_inbox.insert
  supabaseMock.queue({ id: "existing-row-id", order_id: ORDER_ID, resolved_at: null });
  supabaseMock.queue(null); // stripe_disputes update
  supabaseMock.queue([{ username: "admin@test.com" }]); // profiles select (admins)
  supabaseMock.queue(null); // admin_inbox insert

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200);

    assertEquals(supabaseMock.updateLog.length, 1);
    assertEquals(supabaseMock.updateLog[0].table, "stripe_disputes");
    const updated = supabaseMock.updateLog[0].data as any;
    assertEquals(updated.status, "won");
    assertEquals(updated.outcome, "won");
    assertEquals(typeof updated.resolved_at, "string");

    assertEquals(supabaseMock.insertLog.length, 1);
    assertEquals(supabaseMock.insertLog[0].table, "admin_inbox");
    assertEquals((supabaseMock.insertLog[0].data as any).type, "dispute");

    assertEquals(calls.length, 1);
    assertEquals(calls[0].to, "admin@test.com");
    assertStringIncludes(calls[0].subject, "won");
  } finally {
    restore();
  }

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — charge.dispute.closed is idempotent when already resolved", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "charge.dispute.closed",
    livemode: false,
    data: {
      object: { id: DISPUTE_ID, payment_intent: PI_ID, amount: 4500, reason: "product_not_received", status: "won" },
    },
  });

  supabaseMock.queue({ id: "existing-row-id", order_id: ORDER_ID, resolved_at: "2026-01-01T00:00:00Z" });

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200);
    assertEquals(supabaseMock.updateLog.length, 0);
    assertEquals(calls.length, 0);
  } finally {
    restore();
  }

  stripeRecorder.reset();
  supabaseMock.reset();
});

Deno.test("stripe-webhook — charge.dispute.closed with no matching row skips gracefully", async () => {
  supabaseMock.reset();
  setWebhookEvent({
    type: "charge.dispute.closed",
    livemode: false,
    data: {
      object: { id: DISPUTE_ID, payment_intent: PI_ID, amount: 4500, reason: "product_not_received", status: "lost" },
    },
  });

  supabaseMock.queue(null); // stripe_disputes select — never saw the created event

  const { calls, restore } = mockResendFetch();
  try {
    const res = await handler(makeRequest("{}", "valid-sig"));
    assertEquals(res.status, 200);
    assertEquals(supabaseMock.updateLog.length, 0);
    assertEquals(calls.length, 0);
  } finally {
    restore();
  }

  stripeRecorder.reset();
  supabaseMock.reset();
});
