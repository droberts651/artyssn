import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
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

let sentEmails: Array<{ to: string; html: string; replyTo?: string; subject: string }> = [];
function mockFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("api.resend.com")) {
      const body = JSON.parse((init?.body as string) ?? "{}");
      sentEmails.push({ to: body.to, html: body.html, replyTo: body.reply_to, subject: body.subject });
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  return () => { globalThis.fetch = original; };
}

const VALID = { name: "Jane Doe", email: "jane@example.com", subject: "A question", message: "Hello there" };

Deno.test("send-contact-form — rejects a message over the length limit", async () => {
  supabaseMock.reset();
  supabaseMock.queue(true); // rate limit
  const res = await handler(makeRequest({ ...VALID, message: "x".repeat(5001) }));
  assertEquals(res.status, 400);
  const json = await res.json();
  assertStringIncludes(JSON.stringify(json.details), "message");
});

Deno.test("send-contact-form — rejects a name over the length limit", async () => {
  supabaseMock.reset();
  supabaseMock.queue(true); // rate limit
  const res = await handler(makeRequest({ ...VALID, name: "x".repeat(101) }));
  assertEquals(res.status, 400);
});

Deno.test("send-contact-form — rejects a malformed email instead of trusting it as replyTo", async () => {
  supabaseMock.reset();
  supabaseMock.queue(true); // rate limit
  const res = await handler(makeRequest({ ...VALID, email: "not-an-email" }));
  assertEquals(res.status, 400);
});

Deno.test("send-contact-form — rejects an empty/missing field", async () => {
  supabaseMock.reset();
  supabaseMock.queue(true); // rate limit
  const res = await handler(makeRequest({ name: "", email: VALID.email, subject: VALID.subject, message: VALID.message }));
  assertEquals(res.status, 400);
});

Deno.test("send-contact-form — escapes a forged HTML message before it reaches an admin's inbox", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();

  try {
    const payload = {
      name: '<img src=x onerror=alert(1)>',
      email: "attacker@example.com",
      subject: "Reset your password",
      message: '<a href="https://evil.example/phish">Click to reset your Supabase password</a>',
    };

    supabaseMock.queue(true);                                     // rate limit
    supabaseMock.queue([{ username: "admin@artyssn.com" }]);      // admins select
    supabaseMock.queue(null);                                     // admin_inbox insert

    const res = await handler(makeRequest(payload));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.success, true);
    assertEquals(sentEmails.length, 1);
    assertEquals(sentEmails[0].to, "admin@artyssn.com");
    assertEquals(sentEmails[0].replyTo, "attacker@example.com");

    const html = sentEmails[0].html;
    assertEquals(html.includes("<img src=x onerror=alert(1)>"), false);
    assertEquals(html.includes('<a href="https://evil.example/phish">'), false);
    assertStringIncludes(html, "&lt;img src=x onerror=alert(1)&gt;");
    assertStringIncludes(html, "&lt;a href=&quot;https://evil.example/phish&quot;&gt;");
  } finally {
    restoreFetch();
  }
});
