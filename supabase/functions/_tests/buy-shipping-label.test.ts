import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("EASYPOST_API_KEY", "test-key");
Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");

// Import handler after env vars are set
const { handler } = await import("../buy-shipping-label/index.ts");

function makeRequest(body: unknown, authHeader?: string): Request {
  return new Request("https://example.com/buy-shipping-label", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authHeader ? { "Authorization": authHeader } : {}),
    },
    body: JSON.stringify(body),
  });
}

Deno.test("buy-shipping-label — rejects unauthenticated requests", async () => {
  const req = makeRequest({ order_id: "test", shipment_id: "test", rate_id: "test" });
  const res = await handler(req);
  assertEquals(res.status, 401);
  supabaseMock.reset();
});

Deno.test("buy-shipping-label — rejects OPTIONS preflight with 200", async () => {
  const req = new Request("https://example.com/buy-shipping-label", { method: "OPTIONS" });
  const res = await handler(req);
  assertEquals(res.status, 200);
});
