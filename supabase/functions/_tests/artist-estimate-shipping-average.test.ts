import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("EASYPOST_API_KEY", "test-key");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

await import("../artist-estimate-shipping-average/index.ts");
const handler = getHandler();

const USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

const SHIP_FROM = {
  name: "Test Artist",
  street1: "123 Main St",
  city: "Concord",
  state: "NH",
  zip: "03301",
  phone: "6035550100",
  email: "artist@example.com",
};

// Minimal EasyPost shipment response with two carriers (USPS cheaper, UPS more expensive)
function makeShipment(cheapestCents: number): unknown {
  const cheapestDollars = (cheapestCents / 100).toFixed(2);
  return {
    rates: [
      { carrier: "USPS", service: "Priority", rate: cheapestDollars },
      { carrier: "UPS",  service: "Ground",   rate: ((cheapestCents + 200) / 100).toFixed(2) },
    ],
  };
}

const SUCCESS_RATE_CENTS = 1000; // $10.00 per destination for easy average math

function makeRequest(body: unknown): Request {
  return new Request("https://example.com/artist-estimate-shipping-average", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer valid-token" },
    body: JSON.stringify(body),
  });
}

const DIMENSIONS = { weight_oz: 12, length_in: 10, width_in: 8, height_in: 4 };

// Queue the 3 DB calls that precede any EasyPost work:
//   1. supabaseClient.auth.getUser(token)
//   2. supabaseAdmin.rpc("check_rate_limit", ...)
//   3. supabaseAdmin.from("artist_accounts").select(...).single()
function queueHappyPath() {
  supabaseMock.queue({ user: { id: USER_ID } });              // auth.getUser
  supabaseMock.queue(true);                                   // rate limit check
  supabaseMock.queue({ ship_from_address: SHIP_FROM });       // artist_accounts lookup
}

// ── happy path ─────────────────────────────────────────────────────────────────

Deno.test("artist-estimate-shipping-average — all 5 destinations succeed, average computed", async () => {
  supabaseMock.reset();
  queueHappyPath();

  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const urlStr = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    if (urlStr.includes("api.easypost.com")) {
      return new Response(JSON.stringify(makeShipment(SUCCESS_RATE_CENTS)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  };

  try {
    const res = await handler(makeRequest(DIMENSIONS));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.destinations.length, 5);
    // All 5 succeeded — none should have rates: null
    assertEquals(json.destinations.every((d: { rates: unknown }) => d.rates !== null), true);
    // Average of 5 × SUCCESS_RATE_CENTS
    assertEquals(json.average_cheapest_rate_cents, SUCCESS_RATE_CENTS);
    // Each destination has the correct cheapest carrier
    assertEquals(json.destinations[0].rates[0].carrier, "USPS");
    assertEquals(json.destinations[0].rates[0].rate, SUCCESS_RATE_CENTS);
    // Labels are present
    assertStringIncludes(json.destinations[0].label, "Northeast");
    assertStringIncludes(json.destinations[4].label, "West Coast");
  } finally {
    globalThis.fetch = original;
    supabaseMock.reset();
  }
});

// ── partial failure ────────────────────────────────────────────────────────────

Deno.test("artist-estimate-shipping-average — one destination fails, average from remaining 4", async () => {
  supabaseMock.reset();
  queueHappyPath();

  const FAIL_ZIP = "75201"; // Dallas — 4th destination
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    if (urlStr.includes("api.easypost.com")) {
      const body = JSON.parse((init?.body as string) ?? "{}");
      if (body.shipment?.to_address?.zip === FAIL_ZIP) {
        return new Response(JSON.stringify({ error: { message: "invalid zip" } }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify(makeShipment(SUCCESS_RATE_CENTS)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  };

  try {
    const res = await handler(makeRequest(DIMENSIONS));
    const json = await res.json();

    assertEquals(res.status, 200);
    // Dallas should be null
    const dallas = json.destinations.find((d: { zip: string }) => d.zip === FAIL_ZIP);
    assertEquals(dallas.rates, null);
    assertEquals(typeof dallas.error, "string");
    // Average from 4 successful destinations, each at SUCCESS_RATE_CENTS
    assertEquals(json.average_cheapest_rate_cents, SUCCESS_RATE_CENTS);
    // 4 destinations have rates
    const withRates = json.destinations.filter((d: { rates: unknown }) => d.rates !== null);
    assertEquals(withRates.length, 4);
  } finally {
    globalThis.fetch = original;
    supabaseMock.reset();
  }
});

// ── total failure ──────────────────────────────────────────────────────────────

Deno.test("artist-estimate-shipping-average — all destinations fail returns 500", async () => {
  supabaseMock.reset();
  queueHappyPath();

  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const urlStr = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    if (urlStr.includes("api.easypost.com")) {
      return new Response(JSON.stringify({ error: { message: "service unavailable" } }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  };

  try {
    const res = await handler(makeRequest(DIMENSIONS));
    const json = await res.json();
    assertEquals(res.status, 500);
    assertStringIncludes(json.error, "Could not retrieve");
  } finally {
    globalThis.fetch = original;
    supabaseMock.reset();
  }
});

// ── no ship_from_address ───────────────────────────────────────────────────────

Deno.test("artist-estimate-shipping-average — no ship_from_address returns 422", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: USER_ID } });  // auth.getUser
  supabaseMock.queue(true);                        // rate limit
  supabaseMock.queue({ ship_from_address: null }); // artist_accounts — no address

  const res = await handler(makeRequest(DIMENSIONS));
  const json = await res.json();

  assertEquals(res.status, 422);
  assertEquals(json.error, "no_ship_from_address");
  supabaseMock.reset();
});

// ── rate limit ────────────────────────────────────────────────────────────────

Deno.test("artist-estimate-shipping-average — rate limit exceeded returns 429", async () => {
  supabaseMock.reset();
  supabaseMock.queue({ user: { id: USER_ID } }); // auth.getUser
  supabaseMock.queue(false);                      // rate limit returns false → exceeded

  const res = await handler(makeRequest(DIMENSIONS));
  assertEquals(res.status, 429);
  supabaseMock.reset();
});

// ── auth failures ─────────────────────────────────────────────────────────────

Deno.test("artist-estimate-shipping-average — missing auth header returns 500", async () => {
  const req = new Request("https://example.com/artist-estimate-shipping-average", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(DIMENSIONS),
  });
  const res = await handler(req);
  assertEquals(res.status, 500);
  supabaseMock.reset();
});

Deno.test("artist-estimate-shipping-average — OPTIONS preflight returns 200", async () => {
  const req = new Request("https://example.com/artist-estimate-shipping-average", { method: "OPTIONS" });
  const res = await handler(req);
  assertEquals(res.status, 200);
});
