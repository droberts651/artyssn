// Regression coverage for the fail-open cron auth bug — see _shared/cronAuth.ts.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { getHandler } from "./mocks/server.ts";

await import("../send-invite-code-reminders/index.ts");
const handler = getHandler();

function withCronSecret(value: string | undefined, fn: () => Promise<void>): Promise<void> {
  const original = Deno.env.get("CRON_SECRET");
  if (value === undefined) Deno.env.delete("CRON_SECRET"); else Deno.env.set("CRON_SECRET", value);
  return fn().finally(() => {
    if (original === undefined) Deno.env.delete("CRON_SECRET"); else Deno.env.set("CRON_SECRET", original);
  });
}

Deno.test("send-invite-code-reminders — fails closed (401) when CRON_SECRET is unset, even with an Authorization header", async () => {
  await withCronSecret(undefined, async () => {
    const req = new Request("https://example.com/send-invite-code-reminders", {
      headers: { Authorization: "Bearer whatever-someone-sends" },
    });
    const res = await handler(req);
    assertEquals(res.status, 401);
  });
});

Deno.test("send-invite-code-reminders — rejects the wrong bearer token", async () => {
  await withCronSecret("real-secret", async () => {
    const req = new Request("https://example.com/send-invite-code-reminders", {
      headers: { Authorization: "Bearer wrong-secret" },
    });
    const res = await handler(req);
    assertEquals(res.status, 401);
  });
});
