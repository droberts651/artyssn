import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("CRON_SECRET", "test-cron-secret");

const { handler } = await import("../notify-new-message/index.ts");

const MESSAGE_ID = "11111111-1111-1111-1111-111111111111";
const CONVERSATION_ID = "22222222-2222-2222-2222-222222222222";
const ARTIST_ID = "33333333-3333-3333-3333-333333333333";
const CUSTOMER_ID = "44444444-4444-4444-4444-444444444444";

function makeRequest(body: unknown, cronSecret: string | null = "test-cron-secret"): Request {
  return new Request("https://example.com/notify-new-message", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cronSecret ? { "x-cron-secret": cronSecret } : {}) },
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

Deno.test("notify-new-message — rejects a request with no x-cron-secret header", async () => {
  supabaseMock.reset();
  const res = await handler(makeRequest({ record: { id: MESSAGE_ID } }, null));
  assertEquals(res.status, 401);
});

Deno.test("notify-new-message — rejects a request bearing the wrong secret", async () => {
  supabaseMock.reset();
  const res = await handler(makeRequest({ record: { id: MESSAGE_ID } }, "wrong-secret"));
  assertEquals(res.status, 401);
});

Deno.test("notify-new-message — service-role caller: re-fetches the message by id, escapes the body, sends to the real recipient", async () => {
  supabaseMock.reset();
  capturedHtml = null;
  capturedTo = null;
  const restoreFetch = mockFetch();

  try {
    // Forged sender_id/body in the raw webhook payload — an attacker's own
    // conversation, with a made-up sender and a phishing body. None of this
    // should be trusted; the real DB row is what matters.
    const forgedBody = {
      record: {
        id: MESSAGE_ID,
        conversation_id: CONVERSATION_ID,
        sender_id: CUSTOMER_ID, // forged — real row below says the artist sent it
        body: "FORGED — click here to verify your account: http://evil.example",
      },
    };

    supabaseMock.queue({                                     // messages re-fetch by id
      conversation_id: CONVERSATION_ID,
      sender_id: ARTIST_ID,
      body: 'Hey, here is a real message with <script>alert(1)</script> in it',
    });
    supabaseMock.queue({ artist_id: ARTIST_ID, customer_id: CUSTOMER_ID }); // conversations
    supabaseMock.queue({ user: { id: CUSTOMER_ID, email: "customer@example.com" } }); // recipient lookup
    supabaseMock.queue({ full_name: "Alice Artist" });        // sender profile

    const res = await handler(makeRequest(forgedBody));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.ok, true);
    // Recipient resolved from the real row's sender_id (artist), not the forged one.
    assertEquals(capturedTo, "customer@example.com");
    assertStringIncludes(capturedHtml!, "Alice Artist");
    assertStringIncludes(capturedHtml!, "&lt;script&gt;alert(1)&lt;/script&gt;");
    assertEquals(capturedHtml!.includes("<script>alert(1)</script>"), false);
    // The forged body text never appears at all.
    assertEquals(capturedHtml!.includes("FORGED"), false);
    assertEquals(capturedHtml!.includes("evil.example"), false);
  } finally {
    restoreFetch();
  }
});
