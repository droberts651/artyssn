// Deno.env is process-global, not per-file — TURNSTILE_SECRET_KEY is set/
// deleted inside each test below (not at module load) so it can't leak into
// send-contact-form.test.ts's own tests, which run in the same process and
// expect the feature to stay inert.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("RESEND_API_KEY", "test-resend-key");

const { handler } = await import("../send-contact-form/index.ts");

function makeRequest(body: unknown): Request {
  return new Request("https://example.com/send-contact-form", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID = { name: "Jane Doe", email: "jane@example.com", subject: "A question", message: "Hello there" };

function mockFetch(turnstileSuccess: boolean): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("challenges.cloudflare.com")) {
      return new Response(JSON.stringify({ success: turnstileSuccess }), { status: 200 });
    }
    if (urlStr.includes("api.resend.com")) {
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  return () => { globalThis.fetch = original; };
}

Deno.test("send-contact-form (Turnstile on) — rejects a submission with no token at all", async () => {
  supabaseMock.reset();
  supabaseMock.queue(true); // rate limit
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-turnstile-secret");
  try {
    const res = await handler(makeRequest(VALID)); // no turnstileToken field
    assertEquals(res.status, 400);
  } finally {
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});

Deno.test("send-contact-form (Turnstile on) — rejects a token Cloudflare says is invalid", async () => {
  supabaseMock.reset();
  supabaseMock.queue(true); // rate limit
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-turnstile-secret");
  const restoreFetch = mockFetch(false);
  try {
    const res = await handler(makeRequest({ ...VALID, turnstileToken: "forged" }));
    assertEquals(res.status, 400);
  } finally {
    restoreFetch();
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});

Deno.test("send-contact-form (Turnstile on) — succeeds with a token Cloudflare confirms", async () => {
  supabaseMock.reset();
  Deno.env.set("TURNSTILE_SECRET_KEY", "test-turnstile-secret");
  const restoreFetch = mockFetch(true);
  try {
    supabaseMock.queue(true);                                // rate limit
    supabaseMock.queue([{ username: "admin@artyssn.com" }]); // admins select
    supabaseMock.queue(null);                                // admin_inbox insert

    const res = await handler(makeRequest({ ...VALID, turnstileToken: "real-token" }));
    const json = await res.json();
    assertEquals(res.status, 200);
    assertEquals(json.success, true);
  } finally {
    restoreFetch();
    Deno.env.delete("TURNSTILE_SECRET_KEY");
  }
});
