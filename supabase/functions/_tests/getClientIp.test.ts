import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { getClientIp } from "../_shared/rateLimiter.ts";

function reqWithHeaders(headers: Record<string, string>): Request {
  return new Request("https://example.com/fn", { headers });
}

Deno.test("getClientIp — prefers sb-forwarded-for when present", () => {
  const req = reqWithHeaders({
    "sb-forwarded-for": "1.2.3.4",
    "cf-connecting-ip": "5.6.7.8",
    "x-forwarded-for": "9.9.9.9",
  });
  assertEquals(getClientIp(req), "1.2.3.4");
});

Deno.test("getClientIp — falls back to cf-connecting-ip when sb-forwarded-for is absent", () => {
  const req = reqWithHeaders({
    "cf-connecting-ip": "5.6.7.8",
    "x-forwarded-for": "9.9.9.9",
  });
  assertEquals(getClientIp(req), "5.6.7.8");
});

Deno.test("getClientIp — falls back to the first x-forwarded-for entry when the others are absent", () => {
  const req = reqWithHeaders({
    "x-forwarded-for": "9.9.9.9, 10.10.10.10, 11.11.11.11",
  });
  assertEquals(getClientIp(req), "9.9.9.9");
});

Deno.test("getClientIp — falls back to a fixed 'unknown' bucket (not per-request-unique) when nothing is present", () => {
  const req = reqWithHeaders({});
  assertEquals(getClientIp(req), "unknown");
});
