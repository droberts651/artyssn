import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("EASYPOST_API_KEY", "test-key");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

const { handler, collapseTiers } = await import("../calculate-shipping/index.ts");

// ── helpers ───────────────────────────────────────────────────────────────────

const USER_ID   = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ARTIST_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ITEM_ID   = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SHPMT_ID  = "shpmt_test123";

const shippingInfo = {
  name: "Jane Doe",
  address: "123 Main St",
  city: "Springfield",
  state: "CA",
  zipCode: "12345",
};

function makeRequest(body: unknown, token = "valid-token"): Request {
  return new Request("https://example.com/calculate-shipping", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

// Replace globalThis.fetch for EasyPost shipment creation.
// `shipmentResponse` is returned for POST /v2/shipments; status defaults to 200.
function mockFetch(shipmentResponse: unknown, status = 200): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (_url: string | URL | Request): Promise<Response> =>
    new Response(JSON.stringify(shipmentResponse), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  return () => { globalThis.fetch = original; };
}

// A realistic multi-carrier rate list with 3 distinct speed buckets.
// delivery_days drives bucketing: >3 → standard (0), ≤3 → faster (1), ≤1 → express (2).
const multiCarrierRates = [
  // express bucket (≤1 day)
  { id: "rate_overnight", rate: "24.99", carrier: "UPS",  service: "NextDayAir",     delivery_days: 1,    currency: "USD" },
  { id: "rate_express2",  rate: "29.99", carrier: "FedEx", service: "FirstOvernight", delivery_days: 1,    currency: "USD" },
  // faster bucket (≤3 days)
  { id: "rate_priority",  rate: "12.00", carrier: "USPS",  service: "Priority",       delivery_days: 2,    currency: "USD" },
  { id: "rate_2day",      rate: "14.50", carrier: "UPS",   service: "2DayAir",        delivery_days: 2,    currency: "USD" },
  // standard bucket (>3 days)
  { id: "rate_ground",    rate: "6.75",  carrier: "UPS",   service: "Ground",         delivery_days: 5,    currency: "USD" },
  { id: "rate_parcel",    rate: "5.50",  carrier: "USPS",  service: "ParcelSelect",   delivery_days: 8,    currency: "USD" },
];

// ── collapseTiers unit tests (pure function, no mocks) ────────────────────────

Deno.test("collapseTiers — 3 distinct speed buckets → 3 tiers (standard/faster/express)", () => {
  const tiers = collapseTiers(multiCarrierRates, SHPMT_ID);

  assertEquals(tiers.length, 3);

  const std = tiers.find((t) => t.tier === "standard")!;
  assertEquals(std.rate_id, "rate_parcel");   // cheapest overall ($5.50)
  assertEquals(std.cents, 550);

  const faster = tiers.find((t) => t.tier === "faster")!;
  assertEquals(faster.rate_id, "rate_priority"); // cheapest in bucket ≥1 day, ≤3 days ($12.00)
  assertEquals(faster.cents, 1200);

  const express = tiers.find((t) => t.tier === "express")!;
  assertEquals(express.rate_id, "rate_overnight"); // cheapest ≤1 day ($24.99)
  assertEquals(express.cents, 2499);
});

Deno.test("collapseTiers — all rates in same delivery bucket → only standard tier", () => {
  const sameDay = [
    { id: "r1", rate: "9.00",  carrier: "USPS", service: "Priority",     delivery_days: 2, currency: "USD" },
    { id: "r2", rate: "11.00", carrier: "UPS",  service: "2DayAirAM",    delivery_days: 2, currency: "USD" },
    { id: "r3", rate: "13.00", carrier: "FedEx", service: "FedEx2Day",   delivery_days: 2, currency: "USD" },
  ];
  const tiers = collapseTiers(sameDay, SHPMT_ID);
  assertEquals(tiers.length, 1);
  assertEquals(tiers[0].tier, "standard");
  assertEquals(tiers[0].rate_id, "r1"); // cheapest
  assertEquals(tiers[0].cents, 900);
});

Deno.test("collapseTiers — two distinct buckets → standard + faster (no express)", () => {
  const twoBuckets = [
    { id: "r_slow",   rate: "5.00",  carrier: "USPS", service: "Ground",    delivery_days: 5, currency: "USD" },
    { id: "r_medium", rate: "12.00", carrier: "USPS", service: "Priority",  delivery_days: 2, currency: "USD" },
    { id: "r_medium2", rate: "14.00", carrier: "UPS", service: "2DayAir",   delivery_days: 2, currency: "USD" },
  ];
  const tiers = collapseTiers(twoBuckets, SHPMT_ID);
  assertEquals(tiers.length, 2);
  assertEquals(tiers[0].tier, "standard");
  assertEquals(tiers[0].rate_id, "r_slow");
  assertEquals(tiers[1].tier, "faster");
  assertEquals(tiers[1].rate_id, "r_medium");
});

Deno.test("collapseTiers — service name heuristics when delivery_days is null", () => {
  const nullDays = [
    { id: "r_ground",    rate: "6.00",  carrier: "UPS",  service: "Ground",          delivery_days: null, currency: "USD" },
    { id: "r_priority",  rate: "11.00", carrier: "USPS", service: "Priority",         delivery_days: null, currency: "USD" },
    { id: "r_overnight", rate: "22.00", carrier: "UPS",  service: "NextDayAirSaver",  delivery_days: null, currency: "USD" },
  ];
  const tiers = collapseTiers(nullDays, SHPMT_ID);
  assertEquals(tiers.length, 3);
  assertEquals(tiers.find((t) => t.tier === "standard")!.rate_id, "r_ground");
  assertEquals(tiers.find((t) => t.tier === "faster")!.rate_id, "r_priority");
  assertEquals(tiers.find((t) => t.tier === "express")!.rate_id, "r_overnight");
});

Deno.test("collapseTiers — empty rate list returns empty array", () => {
  const tiers = collapseTiers([], SHPMT_ID);
  assertEquals(tiers.length, 0);
});

Deno.test("collapseTiers — filters out zero-rate entries", () => {
  const withZero = [
    { id: "r_bad",  rate: "0",    carrier: "USPS", service: "Ground",   delivery_days: 5, currency: "USD" },
    { id: "r_good", rate: "7.50", carrier: "UPS",  service: "Priority", delivery_days: 2, currency: "USD" },
  ];
  const tiers = collapseTiers(withZero, SHPMT_ID);
  assertEquals(tiers.length, 1);
  assertEquals(tiers[0].rate_id, "r_good");
});

Deno.test("collapseTiers — shipment_id is propagated to all tiers", () => {
  const tiers = collapseTiers(multiCarrierRates, "shpmt_XYZ");
  tiers.forEach((t) => assertEquals(t.shipment_id, "shpmt_XYZ"));
});

// ── handler integration tests ─────────────────────────────────────────────────

const easypostShipment = {
  id: SHPMT_ID,
  rates: multiCarrierRates,
};

const standardBody = {
  items: [{ id: ITEM_ID, quantity: 1 }],
  shippingInfo,
};

const dbItem = {
  id: ITEM_ID,
  artist_id: ARTIST_ID,
  free_shipping: false,
  weight_oz: 16,
  length_in: 12,
  width_in: 9,
  height_in: 4,
};

const shipFromAddress = {
  name: "Alice Artist",
  street1: "456 Art Lane",
  city: "Paintville",
  state: "TX",
  zip: "78701",
};

function queueHandlerHappyPath(): void {
  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(true);                       // check_rate_limit
  supabaseMock.queue([dbItem]);                   // items fetch
  supabaseMock.queue({ ship_from_address: shipFromAddress }); // artist_accounts
}

Deno.test("calculate-shipping — OPTIONS preflight returns 200", async () => {
  const res = await handler(new Request("https://example.com/calculate-shipping", { method: "OPTIONS" }));
  assertEquals(res.status, 200);
});

Deno.test("calculate-shipping — returns 3 tiers from EasyPost + backward-compat shippingCents", async () => {
  supabaseMock.reset();
  queueHandlerHappyPath();
  supabaseMock.queue(null); // shipping_quotes insert (one bulk insert for all 3 tiers)
  const restoreFetch = mockFetch(easypostShipment);

  try {
    const res = await handler(makeRequest(standardBody));
    const json = await res.json();

    assertEquals(res.status, 200);

    // shippingGroups: one group for ARTIST_ID with 3 tiers
    assertEquals(json.shippingGroups.length, 1);
    const group = json.shippingGroups[0];
    assertEquals(group.artistId, ARTIST_ID);
    assertEquals(group.tiers.length, 3);
    assertEquals(group.tiers[0].tier, "standard");
    assertEquals(group.tiers[1].tier, "faster");
    assertEquals(group.tiers[2].tier, "express");

    // backward-compat: shippingCents = standard tier cents
    assertEquals(json.shippingCents, group.tiers.find((t: { tier: string }) => t.tier === "standard").cents);
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("calculate-shipping — persists one shipping_quotes row per returned tier", async () => {
  supabaseMock.reset();
  queueHandlerHappyPath();
  supabaseMock.queue(null); // shipping_quotes insert
  const restoreFetch = mockFetch(easypostShipment);

  try {
    const res = await handler(makeRequest(standardBody));
    assertEquals(res.status, 200);

    const quoteInsert = supabaseMock.insertLog.find((i) => i.table === "shipping_quotes");
    const rows = quoteInsert?.data as Array<Record<string, unknown>> | undefined;
    assertEquals(rows?.length, 3); // standard + faster + express

    const std = rows!.find((r) => r.tier === "standard")!;
    assertEquals(std.user_id, USER_ID);
    assertEquals(std.artist_id, ARTIST_ID);
    assertEquals(std.rate_id, "rate_parcel");
    assertEquals(std.cents, 550);
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("calculate-shipping — falls back when artist has no ship_from_address", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: USER_ID } });
  supabaseMock.queue(true);
  supabaseMock.queue([dbItem]);
  supabaseMock.queue(null); // no artist_accounts row
  supabaseMock.queue(null); // shipping_quotes insert (fallback tier)

  const res = await handler(makeRequest(standardBody));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.shippingGroups.length, 1);
  const group = json.shippingGroups[0];
  assertEquals(group.tiers.length, 1);
  assertEquals(group.tiers[0].tier, "standard");
  assertEquals(group.tiers[0].carrier, "fallback");
  assertEquals(group.tiers[0].cents, 700); // FALLBACK_SHIPPING_CENTS

  supabaseMock.reset();
});

Deno.test("calculate-shipping — falls back when EasyPost returns non-200", async () => {
  supabaseMock.reset();
  queueHandlerHappyPath();
  supabaseMock.queue(null); // shipping_quotes insert (fallback tier)
  const restoreFetch = mockFetch({ error: "invalid address" }, 422);

  try {
    const res = await handler(makeRequest(standardBody));
    const json = await res.json();

    assertEquals(res.status, 200);
    const group = json.shippingGroups[0];
    assertEquals(group.tiers[0].carrier, "fallback");
    assertEquals(group.tiers[0].cents, 700);
  } finally {
    restoreFetch();
    supabaseMock.reset();
  }
});

Deno.test("calculate-shipping — free-shipping items produce empty tiers, shippingCents=0", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: USER_ID } });
  supabaseMock.queue(true);
  supabaseMock.queue([{ ...dbItem, free_shipping: true }]);

  // No artist_accounts or EasyPost calls expected since group.allFree = true

  const res = await handler(makeRequest(standardBody));
  const json = await res.json();

  assertEquals(res.status, 200);
  assertEquals(json.shippingGroups[0].tiers.length, 0);
  assertEquals(json.shippingCents, 0);

  supabaseMock.reset();
});

Deno.test("calculate-shipping — rejects missing Authorization", async () => {
  const req = new Request("https://example.com/calculate-shipping", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(standardBody),
  });
  const res = await handler(req);
  // Error is caught and returned as 500 with message
  const json = await res.json();
  assertEquals(json.error, "Missing authorization header");
});
