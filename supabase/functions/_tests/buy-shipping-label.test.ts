import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("EASYPOST_API_KEY", "test-key");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

// Import handler after env vars are set
const { handler } = await import("../buy-shipping-label/index.ts");

const USER_ID   = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ORDER_ID  = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ITEM_ID   = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SHPMT_ID  = "shpmt_matching123";

// Minimal EasyPost /buy response
const easypostBuyResponse = {
  tracking_code: "9400111899223397876953",
  postage_label: { label_url: "https://easypost-files.example.com/label.png" },
  selected_rate: { rate: "7.50", carrier: "USPS", service: "Priority" },
  to_address:   { id: "adr_to" },
  from_address:  { id: "adr_from" },
};

function makeRequest(body: unknown, authHeader = `Bearer valid-token`): Request {
  return new Request("https://example.com/buy-shipping-label", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": authHeader,
    },
    body: JSON.stringify(body),
  });
}

// Replace globalThis.fetch for EasyPost calls; returns the provided response for
// the /buy endpoint and a 200 no-op for the fire-and-forget notify-shipment call.
function mockFetch(buyResponse: unknown, buyStatus = 200): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("api.easypost.com")) {
      return new Response(JSON.stringify(buyResponse), {
        status: buyStatus,
        headers: { "Content-Type": "application/json" },
      });
    }
    // notify-shipment fire-and-forget
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  return () => { globalThis.fetch = original; };
}

// Queue-based mock: each EasyPost call consumes the next queued response in order.
function mockFetchQueue(...responses: Array<{ body: unknown; status?: number }>): () => void {
  const original = globalThis.fetch;
  const q = [...responses];
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (!urlStr.includes("api.easypost.com")) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    const next = q.shift();
    if (!next) throw new Error("Unexpected EasyPost call (mockFetchQueue exhausted)");
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  return () => { globalThis.fetch = original; };
}

// ── tests ─────────────────────────────────────────────────────────────────────

Deno.test("buy-shipping-label — rejects unauthenticated requests", async () => {
  const req = makeRequest(
    { order_id: ORDER_ID, shipment_id: SHPMT_ID, rate_id: "rate_123" },
    /* no auth header */ "",
  );
  const reqNoAuth = new Request("https://example.com/buy-shipping-label", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order_id: ORDER_ID, shipment_id: SHPMT_ID, rate_id: "rate_123" }),
  });
  const res = await handler(reqNoAuth);
  assertEquals(res.status, 401);
  supabaseMock.reset();
});

Deno.test("buy-shipping-label — rejects OPTIONS preflight with 200", async () => {
  const req = new Request("https://example.com/buy-shipping-label", { method: "OPTIONS" });
  const res = await handler(req);
  assertEquals(res.status, 200);
});

Deno.test("buy-shipping-label — purchases label when shipment_id matches stored value", async () => {
  supabaseMock.reset();
  const restoreFetch = mockFetch(easypostBuyResponse);

  try {
    supabaseMock.queue({ user: { id: USER_ID } });           // auth.getUser
    supabaseMock.queue(true);                                // rate limit check
    supabaseMock.queue([{ id: ITEM_ID }]);                   // order_items ownership check
    supabaseMock.queue({ easypost_shipment_id: SHPMT_ID });  // order_fulfillments shipment_id check
    supabaseMock.queue(null);                                // order_fulfillments update (shipped)
    supabaseMock.queue(null);                                // order_items update (label_cost_cents)

    const res = await handler(makeRequest({
      order_id:    ORDER_ID,
      shipment_id: SHPMT_ID,
      rate_id:     "rate_abc",
    }));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.tracking_number, easypostBuyResponse.tracking_code);
    assertEquals(typeof json.label_url, "string");
    assertEquals(json.label_cost_cents, 750); // $7.50 → 750 cents
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("buy-shipping-label — rejects when shipment_id does not match stored value", async () => {
  supabaseMock.reset();
  const restoreFetch = mockFetch(easypostBuyResponse); // should never be reached

  try {
    supabaseMock.queue({ user: { id: USER_ID } });                        // auth.getUser
    supabaseMock.queue(true);                                             // rate limit check
    supabaseMock.queue([{ id: ITEM_ID }]);                                // order_items ownership check
    supabaseMock.queue({ easypost_shipment_id: "shpmt_DIFFERENT_ONE" });  // stored id differs

    const res = await handler(makeRequest({
      order_id:    ORDER_ID,
      shipment_id: SHPMT_ID, // doesn't match "shpmt_DIFFERENT_ONE"
      rate_id:     "rate_abc",
    }));
    const json = await res.json();

    assertEquals(res.status, 400);
    assertStringIncludes(json.error, "shipment_id");
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

// ── Rate-enforcement tests ─────────────────────────────────────────────────────

const freshShipmentWithUsps = {
  rates: [
    { id: "rate_fresh_usps_priority", carrier: "USPS", service: "Priority" },
    { id: "rate_fresh_ups_ground",    carrier: "UPS",  service: "Ground"   },
  ],
};

const freshShipmentNoUsps = {
  rates: [
    { id: "rate_fresh_ups_ground", carrier: "UPS",   service: "Ground"        },
    { id: "rate_fresh_fedex",      carrier: "FedEx", service: "Home Delivery" },
  ],
};

Deno.test("buy-shipping-label — no quote on record → any rate accepted without enforcement", async () => {
  supabaseMock.reset();
  const restoreFetch = mockFetch(easypostBuyResponse);
  try {
    supabaseMock.queue({ user: { id: USER_ID } });
    supabaseMock.queue(true);
    supabaseMock.queue([{ id: ITEM_ID }]);
    // quoted_rate_id is null → enforcement is skipped entirely
    supabaseMock.queue({ easypost_shipment_id: SHPMT_ID, quoted_rate_id: null, quoted_carrier: null, quoted_service: null });
    supabaseMock.queue(null); // order_fulfillments update
    supabaseMock.queue(null); // order_items update

    const res = await handler(makeRequest({ order_id: ORDER_ID, shipment_id: SHPMT_ID, rate_id: "rate_any" }));
    assertEquals(res.status, 200);
    const json = await res.json();
    assertEquals(json.tracking_number, easypostBuyResponse.tracking_code);
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("buy-shipping-label — exact quoted rate_id match → accepted without re-fetching EasyPost", async () => {
  supabaseMock.reset();
  const restoreFetch = mockFetch(easypostBuyResponse);
  try {
    supabaseMock.queue({ user: { id: USER_ID } });
    supabaseMock.queue(true);
    supabaseMock.queue([{ id: ITEM_ID }]);
    supabaseMock.queue({ easypost_shipment_id: SHPMT_ID, quoted_rate_id: "rate_exact", quoted_carrier: "USPS", quoted_service: "Priority" });
    supabaseMock.queue(null);
    supabaseMock.queue(null);

    const res = await handler(makeRequest({ order_id: ORDER_ID, shipment_id: SHPMT_ID, rate_id: "rate_exact" }));
    assertEquals(res.status, 200);
    const json = await res.json();
    assertEquals(json.tracking_number, easypostBuyResponse.tracking_code);
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("buy-shipping-label — rate_id changed (re-quoted) but carrier+service match found → accepted", async () => {
  supabaseMock.reset();
  // EasyPost calls in order: GET /shipments (enforcement re-fetch), then POST /buy
  const restoreFetch = mockFetchQueue(
    { body: freshShipmentWithUsps },
    { body: easypostBuyResponse },
  );
  try {
    supabaseMock.queue({ user: { id: USER_ID } });
    supabaseMock.queue(true);
    supabaseMock.queue([{ id: ITEM_ID }]);
    supabaseMock.queue({ easypost_shipment_id: SHPMT_ID, quoted_rate_id: "rate_old_usps", quoted_carrier: "USPS", quoted_service: "Priority" });
    supabaseMock.queue(null);
    supabaseMock.queue(null);

    // Artist submits a fresh rate_id that differs from the stored quoted one
    const res = await handler(makeRequest({ order_id: ORDER_ID, shipment_id: SHPMT_ID, rate_id: "rate_fresh_usps_priority" }));
    assertEquals(res.status, 200);
    const json = await res.json();
    assertEquals(json.tracking_number, easypostBuyResponse.tracking_code);
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("buy-shipping-label — rate mismatch with no equivalent in fresh rates → rejected", async () => {
  supabaseMock.reset();
  // Only GET is needed; POST /buy must not be reached
  const restoreFetch = mockFetchQueue({ body: freshShipmentNoUsps });
  try {
    supabaseMock.queue({ user: { id: USER_ID } });
    supabaseMock.queue(true);
    supabaseMock.queue([{ id: ITEM_ID }]);
    supabaseMock.queue({ easypost_shipment_id: SHPMT_ID, quoted_rate_id: "rate_old_usps", quoted_carrier: "USPS", quoted_service: "Priority" });

    const res = await handler(makeRequest({ order_id: ORDER_ID, shipment_id: SHPMT_ID, rate_id: "rate_some_other" }));
    assertEquals(res.status, 400);
    const json = await res.json();
    assertStringIncludes(json.error, "USPS");
    assertStringIncludes(json.error, "Priority");
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});
