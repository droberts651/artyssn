// Regression coverage for the cron-auth centralization — this endpoint was
// already fail-closed but used a plain !== comparison; now routed through
// _shared/cronAuth.ts for a constant-time compare, same as its siblings.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { getHandler } from "./mocks/server.ts";

await import("../evaluate-artist-performance/index.ts");
const handler = getHandler();

function withCronSecret(value: string | undefined, fn: () => Promise<void>): Promise<void> {
  const original = Deno.env.get("CRON_SECRET");
  if (value === undefined) Deno.env.delete("CRON_SECRET"); else Deno.env.set("CRON_SECRET", value);
  return fn().finally(() => {
    if (original === undefined) Deno.env.delete("CRON_SECRET"); else Deno.env.set("CRON_SECRET", original);
  });
}

Deno.test("evaluate-artist-performance — fails closed (401) when CRON_SECRET is unset, even with an x-cron-secret header", async () => {
  await withCronSecret(undefined, async () => {
    const req = new Request("https://example.com/evaluate-artist-performance", {
      headers: { "x-cron-secret": "whatever-someone-sends" },
    });
    const res = await handler(req);
    assertEquals(res.status, 401);
  });
});

Deno.test("evaluate-artist-performance — rejects the wrong secret", async () => {
  await withCronSecret("real-secret", async () => {
    const req = new Request("https://example.com/evaluate-artist-performance", {
      headers: { "x-cron-secret": "wrong-secret" },
    });
    const res = await handler(req);
    assertEquals(res.status, 401);
  });
});
