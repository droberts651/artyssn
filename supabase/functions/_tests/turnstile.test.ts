import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { verifyTurnstileToken } from "../_shared/turnstile.ts";

function mockSiteverify(respond: (body: unknown) => { status?: number; json?: unknown }): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (!urlStr.includes("challenges.cloudflare.com/turnstile")) {
      throw new Error(`Unexpected fetch to ${urlStr}`);
    }
    const params = new URLSearchParams(init?.body as string);
    const result = respond(Object.fromEntries(params.entries()));
    return new Response(JSON.stringify(result.json ?? {}), { status: result.status ?? 200 });
  };
  return () => { globalThis.fetch = original; };
}

Deno.test("verifyTurnstileToken — inert (always passes) when TURNSTILE_SECRET_KEY is unset", async () => {
  Deno.env.delete("TURNSTILE_SECRET_KEY");
  assertEquals(await verifyTurnstileToken(undefined, "1.2.3.4"), true);
  assertEquals(await verifyTurnstileToken("some-token", "1.2.3.4"), true);
});

Deno.test("verifyTurnstileToken — rejects a missing token once the secret is configured", async () => {
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-secret");
  try {
    assertEquals(await verifyTurnstileToken(undefined, "1.2.3.4"), false);
  } finally {
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});

Deno.test("verifyTurnstileToken — accepts a token Cloudflare confirms as valid", async () => {
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-secret");
  const restore = mockSiteverify((body) => {
    assertEquals(body.secret, "test-secret");
    assertEquals(body.response, "real-token");
    assertEquals(body.remoteip, "9.9.9.9");
    return { json: { success: true } };
  });
  try {
    assertEquals(await verifyTurnstileToken("real-token", "9.9.9.9"), true);
  } finally {
    restore();
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});

Deno.test("verifyTurnstileToken — rejects a token Cloudflare reports as invalid", async () => {
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-secret");
  const restore = mockSiteverify(() => ({ json: { success: false, "error-codes": ["invalid-input-response"] } }));
  try {
    assertEquals(await verifyTurnstileToken("forged-token", "9.9.9.9"), false);
  } finally {
    restore();
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});

Deno.test("verifyTurnstileToken — fails open (not a real rejection) on a Cloudflare-side error", async () => {
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-secret");
  const restore = mockSiteverify(() => ({ status: 500 }));
  try {
    assertEquals(await verifyTurnstileToken("some-token", "9.9.9.9"), true);
  } finally {
    restore();
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});
