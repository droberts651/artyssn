import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("RESEND_API_KEY", "test-resend-key");

const { handler } = await import("../notify-shipment/index.ts");

const ORDER_ID = "11111111-1111-1111-1111-111111111111";
const ARTIST_ID = "22222222-2222-2222-2222-222222222222";
const USER_ID = "33333333-3333-3333-3333-333333333333";

function makeRequest(body: unknown, token = "test-service-role-key"): Request {
  return new Request("https://example.com/notify-shipment", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

let capturedHtml: string | null = null;
let capturedTo: string | null = null;
function mockFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("api.resend.com")) {
      const body = JSON.parse((init?.body as string) ?? "{}");
      capturedHtml = body.html;
      capturedTo = Array.isArray(body.to) ? body.to[0] : body.to;
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  return () => { globalThis.fetch = original; };
}

Deno.test("notify-shipment — rejects a request with no Authorization header", async () => {
  supabaseMock.reset();
  const req = new Request("https://example.com/notify-shipment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order_id: ORDER_ID, artist_id: ARTIST_ID }),
  });
  const res = await handler(req);
  assertEquals(res.status, 401);
});

Deno.test("notify-shipment — rejects a request bearing the (public) anon key", async () => {
  supabaseMock.reset();
  const res = await handler(makeRequest({ order_id: ORDER_ID, artist_id: ARTIST_ID }, "some-anon-key"));
  assertEquals(res.status, 401);
});

Deno.test("notify-shipment — OPTIONS preflight returns 200 without needing auth", async () => {
  const res = await handler(new Request("https://example.com/notify-shipment", { method: "OPTIONS" }));
  assertEquals(res.status, 200);
});

Deno.test("notify-shipment — service-role caller: escapes store name / carrier / item title / address before emailing", async () => {
  supabaseMock.reset();
  capturedHtml = null;
  capturedTo = null;
  const restoreFetch = mockFetch();

  try {
    supabaseMock.queue({ id: ORDER_ID, user_id: USER_ID, shipping_address: JSON.stringify({
      name: 'Jane "<img src=x onerror=alert(1)>" Doe',
      address: "123 Main St",
      city: "Springfield",
      state: "CA",
      zipCode: "12345",
    }) }); // orders
    supabaseMock.queue({ tracking_number: "1Z<script>999</script>", carrier: "UPS<script>" }); // order_fulfillments
    supabaseMock.queue({ store_name: "<b>Evil Shop</b>" });   // artist_accounts
    supabaseMock.queue([{ item_title: "<i>Nice Mug</i>", item_image_url: null, quantity: 1, item_price: 2500 }]); // order_items
    supabaseMock.queue({ user: { id: USER_ID, email: "customer@example.com" } }); // customer lookup

    const res = await handler(makeRequest({ order_id: ORDER_ID, artist_id: ARTIST_ID }));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.ok, true);
    assertEquals(capturedTo, "customer@example.com");
    assertStringIncludes(capturedHtml!, "&lt;b&gt;Evil Shop&lt;/b&gt;");
    assertStringIncludes(capturedHtml!, "&lt;i&gt;Nice Mug&lt;/i&gt;");
    assertStringIncludes(capturedHtml!, "&lt;script&gt;999&lt;/script&gt;");
    assertEquals(capturedHtml!.includes("<script>"), false);
    assertEquals(capturedHtml!.includes("<img src=x onerror=alert(1)>"), false);
  } finally {
    restoreFetch();
  }
});
