import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { verifyCronBearer, verifyCronHeader } from "../_shared/cronAuth.ts";

function withEnv(value: string | undefined, fn: () => Promise<void>): Promise<void> {
  const KEY = "CRON_SECRET";
  const original = Deno.env.get(KEY);
  if (value === undefined) Deno.env.delete(KEY); else Deno.env.set(KEY, value);
  return fn().finally(() => {
    if (original === undefined) Deno.env.delete(KEY); else Deno.env.set(KEY, original);
  });
}

function bearerReq(token: string | null): Request {
  return new Request("https://example.com/fn", {
    headers: token !== null ? { Authorization: `Bearer ${token}` } : {},
  });
}

function headerReq(token: string | null): Request {
  return new Request("https://example.com/fn", {
    headers: token !== null ? { "x-cron-secret": token } : {},
  });
}

// ─── verifyCronBearer (Authorization: Bearer <secret>) ─────────────────────

Deno.test("verifyCronBearer — fails closed when CRON_SECRET is unset, even with a header present", async () => {
  await withEnv(undefined, async () => {
    assertEquals(await verifyCronBearer(bearerReq("anything")), false);
    assertEquals(await verifyCronBearer(bearerReq("")), false);
  });
});

Deno.test("verifyCronBearer — rejects a missing Authorization header", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronBearer(bearerReq(null)), false);
  });
});

Deno.test("verifyCronBearer — rejects the wrong token", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronBearer(bearerReq("wrong")), false);
  });
});

Deno.test("verifyCronBearer — rejects a header missing the Bearer prefix", async () => {
  await withEnv("s3cret", async () => {
    const req = new Request("https://example.com/fn", { headers: { Authorization: "s3cret" } });
    assertEquals(await verifyCronBearer(req), false);
  });
});

Deno.test("verifyCronBearer — accepts the correct token", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronBearer(bearerReq("s3cret")), true);
  });
});

// ─── verifyCronHeader (x-cron-secret: <secret>) ─────────────────────────────

Deno.test("verifyCronHeader — fails closed when CRON_SECRET is unset, even with a header present", async () => {
  await withEnv(undefined, async () => {
    assertEquals(await verifyCronHeader(headerReq("anything")), false);
    assertEquals(await verifyCronHeader(headerReq("")), false);
  });
});

Deno.test("verifyCronHeader — rejects a missing x-cron-secret header", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronHeader(headerReq(null)), false);
  });
});

Deno.test("verifyCronHeader — rejects the wrong secret", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronHeader(headerReq("wrong")), false);
  });
});

Deno.test("verifyCronHeader — accepts the correct secret", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronHeader(headerReq("s3cret")), true);
  });
});

Deno.test("verifyCronHeader — a same-length wrong secret is still rejected (comparison isn't just a length check)", async () => {
  await withEnv("s3cret", async () => {
    assertEquals(await verifyCronHeader(headerReq("x3cret")), false);
  });
});
