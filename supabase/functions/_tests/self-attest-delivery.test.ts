import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { getHandler } from "./mocks/server.ts";

await import("../self-attest-delivery/index.ts");
const handler = getHandler();

// Self-attestation is permanently discontinued (EasyPost-only shipping
// policy) — this function is now a stub that always returns 410, regardless
// of auth, payload, or any fulfillment state. See index.ts for why it's kept
// around rather than deleted.

Deno.test("self-attest-delivery — always returns 410 Gone", async () => {
  const req = new Request("https://example.com/self-attest-delivery", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer valid-token" },
    body: JSON.stringify({ order_id: "anything", tracking_number: "anything" }),
  });
  const res = await handler(req);
  const json = await res.json();

  assertEquals(res.status, 410);
  assertEquals(json.error, "Self-reported shipping is no longer supported. All orders must ship through Artyssn's EasyPost integration.");
});

Deno.test("self-attest-delivery — returns 410 even with no auth header or body", async () => {
  const req = new Request("https://example.com/self-attest-delivery", { method: "POST" });
  const res = await handler(req);
  assertEquals(res.status, 410);
});

Deno.test("self-attest-delivery — OPTIONS preflight still returns 200", async () => {
  const req = new Request("https://example.com/self-attest-delivery", { method: "OPTIONS" });
  const res = await handler(req);
  assertEquals(res.status, 200);
});
