import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("CRON_SECRET", "test-cron-secret");

const { handler } = await import("../notify-new-listing/index.ts");

const ITEM_ID = "11111111-1111-1111-1111-111111111111";
const ARTIST_ID = "22222222-2222-2222-2222-222222222222";
const FOLLOWER_ID = "33333333-3333-3333-3333-333333333333";

function makeRequest(body: unknown, cronSecret: string | null = "test-cron-secret"): Request {
  return new Request("https://example.com/notify-new-listing", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cronSecret ? { "x-cron-secret": cronSecret } : {}) },
    body: JSON.stringify(body),
  });
}

let sentEmails: Array<{ to: string; html: string; subject: string }> = [];
function mockFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("api.resend.com")) {
      const body = JSON.parse((init?.body as string) ?? "{}");
      sentEmails.push({ to: body.to, html: body.html, subject: body.subject });
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  return () => { globalThis.fetch = original; };
}

const activeBody = {
  record: { id: ITEM_ID, status: "active", artist_id: ARTIST_ID },
  old_record: { status: "draft" },
};

Deno.test("notify-new-listing — rejects a request with no x-cron-secret header", async () => {
  supabaseMock.reset();
  const res = await handler(makeRequest(activeBody, null));
  assertEquals(res.status, 401);
});

Deno.test("notify-new-listing — rejects a request bearing the wrong secret", async () => {
  supabaseMock.reset();
  const res = await handler(makeRequest(activeBody, "wrong-secret"));
  assertEquals(res.status, 401);
});

Deno.test("notify-new-listing — service-role caller: fetches the item fresh, escapes content, notifies followers", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();

  try {
    // Malicious content in the raw webhook payload — must never reach the email.
    const maliciousBody = {
      record: { id: ITEM_ID, status: "active", artist_id: ARTIST_ID, title: "<script>evil</script>", price: 0.01 },
      old_record: { status: "draft" },
    };

    supabaseMock.queue({                                    // items re-fetch by id
      title: "Real Title <b>not injected</b>",
      price: 25,
      image_url: null,
      artist_id: ARTIST_ID,
    });
    supabaseMock.queue({ full_name: "Alice Artist", username: "alice" }); // profiles
    supabaseMock.queue([{ follower_id: FOLLOWER_ID }]);                  // artist_follows
    supabaseMock.queue({ user: { id: FOLLOWER_ID, email: "follower@example.com" } }); // getUserById

    const res = await handler(makeRequest(maliciousBody));
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.sent, 1);
    assertEquals(sentEmails.length, 1);
    assertEquals(sentEmails[0].to, "follower@example.com");
    // The re-fetched (real) title made it through...
    assertStringIncludes(sentEmails[0].html, "Real Title");
    assertStringIncludes(sentEmails[0].html, "&lt;b&gt;not injected&lt;/b&gt;");
    // ...and the payload's forged title never appears at all, escaped or not.
    assertEquals(sentEmails[0].html.includes("<script>evil</script>"), false);
    assertEquals(sentEmails[0].html.includes("evil"), false);
  } finally {
    restoreFetch();
  }
});
