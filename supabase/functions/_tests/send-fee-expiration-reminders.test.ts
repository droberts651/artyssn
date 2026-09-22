import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { supabaseMock } from "./mocks/supabase.ts";
import { getHandler } from "./mocks/server.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("SITE_URL", "https://artyssn.com");
Deno.env.set("CRON_SECRET", "test-cron-secret");

await import("../send-fee-expiration-reminders/index.ts");
const handler = getHandler();

const ARTIST_ID = "11111111-1111-1111-1111-111111111111";

function withCronSecret(value: string | undefined, fn: () => Promise<void>): Promise<void> {
  const original = Deno.env.get("CRON_SECRET");
  if (value === undefined) Deno.env.delete("CRON_SECRET"); else Deno.env.set("CRON_SECRET", value);
  return fn().finally(() => {
    if (original === undefined) Deno.env.delete("CRON_SECRET"); else Deno.env.set("CRON_SECRET", original);
  });
}

function makeRequest(bearer = "test-cron-secret"): Request {
  return new Request("https://example.com/send-fee-expiration-reminders", {
    headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
  });
}

let sentEmails: Array<{ to: string; subject: string; html: string }> = [];
function mockFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    if (urlStr.includes("api.resend.com")) {
      const body = JSON.parse((init?.body as string) ?? "{}");
      sentEmails.push({ to: body.to, subject: body.subject, html: body.html });
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  return () => { globalThis.fetch = original; };
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function accountRow(overrides: Record<string, unknown> = {}) {
  return {
    user_id: ARTIST_ID,
    store_name: "Test Shop",
    custom_fee_percent: 10,
    custom_fee_expires_at: daysFromNow(6.5),
    fee_reminder_7day_sent_at: null,
    fee_reminder_2day_sent_at: null,
    fee_reminder_expired_sent_at: null,
    ...overrides,
  };
}

function profileRow(id = ARTIST_ID, name = "Alice Artist", email = "alice@example.com") {
  return { id, full_name: name, username: email };
}

// ─── Auth ───────────────────────────────────────────────────────────────

Deno.test("send-fee-expiration-reminders — fails closed (401) when CRON_SECRET is unset, even with an Authorization header", async () => {
  await withCronSecret(undefined, async () => {
    const res = await handler(makeRequest("whatever-someone-sends"));
    assertEquals(res.status, 401);
  });
});

Deno.test("send-fee-expiration-reminders — rejects the wrong bearer token", async () => {
  await withCronSecret("real-secret", async () => {
    const res = await handler(makeRequest("wrong-secret"));
    assertEquals(res.status, 401);
  });
});

// ─── 7-day stage ────────────────────────────────────────────────────────

Deno.test("send-fee-expiration-reminders — 7-day stage: sends, marks sent, and is not re-sent on a second run", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    supabaseMock.queue([accountRow({ custom_fee_expires_at: daysFromNow(6.5) })]); // artist_accounts
    supabaseMock.queue([profileRow()]);                                            // profiles
    supabaseMock.queue(null);                                                      // stamp update

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.sent7day, 1);
    assertEquals(json.sent2day, 0);
    assertEquals(json.sentExpired, 0);
    assertEquals(sentEmails.length, 1);
    assertEquals(sentEmails[0].to, "alice@example.com");
    assertStringIncludes(sentEmails[0].html, "10%"); // custom rate
    assertStringIncludes(sentEmails[0].html, "15%"); // standard rate, from PLATFORM_FEE_PERCENT

    const update = supabaseMock.updateLog.find((u) => u.table === "artist_accounts");
    assertEquals(update !== undefined, true);
    assertEquals((update!.data as Record<string, unknown>).fee_reminder_7day_sent_at !== null, true);

    // Second run: the DB would no longer return this row once
    // fee_reminder_7day_sent_at is set, but even if it did, the handler's
    // own eligibility check must still skip it.
    sentEmails = [];
    supabaseMock.reset();
    supabaseMock.queue([
      accountRow({ custom_fee_expires_at: daysFromNow(6.5), fee_reminder_7day_sent_at: new Date().toISOString() }),
    ]);

    const res2 = await handler(makeRequest());
    const json2 = await res2.json();
    assertEquals(json2.sent7day, 0);
    assertEquals(sentEmails.length, 0);
  } finally {
    restoreFetch();
  }
});

// ─── 2-day stage ────────────────────────────────────────────────────────

Deno.test("send-fee-expiration-reminders — 2-day stage: sends, marks sent, and is not re-sent on a second run", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    supabaseMock.queue([accountRow({ custom_fee_expires_at: daysFromNow(1.5) })]);
    supabaseMock.queue([profileRow()]);
    supabaseMock.queue(null);

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.sent7day, 0);
    assertEquals(json.sent2day, 1);
    assertEquals(json.sentExpired, 0);
    assertEquals(sentEmails.length, 1);

    const update = supabaseMock.updateLog.find((u) => u.table === "artist_accounts");
    assertEquals((update!.data as Record<string, unknown>).fee_reminder_2day_sent_at !== null, true);

    sentEmails = [];
    supabaseMock.reset();
    supabaseMock.queue([
      accountRow({ custom_fee_expires_at: daysFromNow(1.5), fee_reminder_2day_sent_at: new Date().toISOString() }),
    ]);

    const res2 = await handler(makeRequest());
    const json2 = await res2.json();
    assertEquals(json2.sent2day, 0);
    assertEquals(sentEmails.length, 0);
  } finally {
    restoreFetch();
  }
});

// ─── Expired stage ──────────────────────────────────────────────────────

Deno.test("send-fee-expiration-reminders — expired stage: sends confirmation, marks sent, and is not re-sent on a second run", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    supabaseMock.queue([accountRow({ custom_fee_expires_at: daysFromNow(-0.5) })]);
    supabaseMock.queue([profileRow()]);
    supabaseMock.queue(null);

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.sentExpired, 1);
    assertEquals(sentEmails.length, 1);
    // Confirmation tone, not a warning — the change already took effect.
    assertStringIncludes(sentEmails[0].html, "founding artists");
    assertStringIncludes(sentEmails[0].html, "15%");

    const update = supabaseMock.updateLog.find((u) => u.table === "artist_accounts");
    assertEquals((update!.data as Record<string, unknown>).fee_reminder_expired_sent_at !== null, true);

    sentEmails = [];
    supabaseMock.reset();
    supabaseMock.queue([
      accountRow({ custom_fee_expires_at: daysFromNow(-0.5), fee_reminder_expired_sent_at: new Date().toISOString() }),
    ]);

    const res2 = await handler(makeRequest());
    const json2 = await res2.json();
    assertEquals(json2.sentExpired, 0);
    assertEquals(sentEmails.length, 0);
  } finally {
    restoreFetch();
  }
});

// ─── No custom rate at all ──────────────────────────────────────────────

Deno.test("send-fee-expiration-reminders — an artist with no custom rate is never selected for any stage", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    // Mirrors what the real query returns: artist_accounts.select(...) is
    // filtered with .not("custom_fee_percent", "is", null) and
    // .not("custom_fee_expires_at", "is", null), so an artist on the
    // standard rate never comes back from the DB in the first place.
    supabaseMock.queue([]);

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(res.status, 200);
    assertEquals(json.sent7day, 0);
    assertEquals(json.sent2day, 0);
    assertEquals(json.sentExpired, 0);
    assertEquals(sentEmails.length, 0);
  } finally {
    restoreFetch();
  }
});

Deno.test("send-fee-expiration-reminders — an artist with a custom rate that isn't due for any window yet is left alone", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    supabaseMock.queue([accountRow({ custom_fee_expires_at: daysFromNow(30) })]);

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(json.sent7day, 0);
    assertEquals(json.sent2day, 0);
    assertEquals(json.sentExpired, 0);
    assertEquals(sentEmails.length, 0);
  } finally {
    restoreFetch();
  }
});

// ─── Reset-on-new-expiration integration (Part 1 <-> Part 2) ────────────

Deno.test("send-fee-expiration-reminders — an artist whose reminder columns were reset for a fresh expiration date is eligible again", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    // Simulates AdminArtistsTab.tsx's save action: the admin set a brand-new
    // custom_fee_expires_at, which nulled all three fee_reminder_*_sent_at
    // columns even though this artist had already received all three
    // reminders for their previous expiration date.
    supabaseMock.queue([
      accountRow({
        custom_fee_expires_at: daysFromNow(6.8),
        fee_reminder_7day_sent_at: null,
        fee_reminder_2day_sent_at: null,
        fee_reminder_expired_sent_at: null,
      }),
    ]);
    supabaseMock.queue([profileRow()]);
    supabaseMock.queue(null);

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(json.sent7day, 1);
    assertEquals(sentEmails.length, 1);
  } finally {
    restoreFetch();
  }
});

// ─── Resilience ─────────────────────────────────────────────────────────

Deno.test("send-fee-expiration-reminders — one artist's failed stamp update doesn't block the next artist in the same stage", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    const ARTIST_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const ARTIST_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

    supabaseMock.queue([
      accountRow({ user_id: ARTIST_A, custom_fee_expires_at: daysFromNow(6.5) }),
      accountRow({ user_id: ARTIST_B, custom_fee_expires_at: daysFromNow(6.2) }),
    ]);
    supabaseMock.queue([
      profileRow(ARTIST_A, "Artist A", "a@example.com"),
      profileRow(ARTIST_B, "Artist B", "b@example.com"),
    ]);
    supabaseMock.queue(null, { message: "simulated DB error" }); // A's stamp update fails
    supabaseMock.queue(null);                                    // B's stamp update succeeds

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(res.status, 200);
    // Both got emailed, but only B's send counts as fully complete (stamped).
    assertEquals(sentEmails.length, 2);
    assertEquals(json.sent7day, 1);

    const updates = supabaseMock.updateLog.filter((u) => u.table === "artist_accounts");
    assertEquals(updates.length, 2);
  } finally {
    restoreFetch();
  }
});

Deno.test("send-fee-expiration-reminders — handles all three stages independently in a single run", async () => {
  supabaseMock.reset();
  sentEmails = [];
  const restoreFetch = mockFetch();
  try {
    const ARTIST_7 = "77777777-7777-7777-7777-777777777777";
    const ARTIST_2 = "22222222-2222-2222-2222-222222222222";
    const ARTIST_E = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";

    supabaseMock.queue([
      accountRow({ user_id: ARTIST_7, custom_fee_expires_at: daysFromNow(6.9) }),
      accountRow({ user_id: ARTIST_2, custom_fee_expires_at: daysFromNow(1.1) }),
      accountRow({ user_id: ARTIST_E, custom_fee_expires_at: daysFromNow(-0.9) }),
    ]);
    supabaseMock.queue([
      profileRow(ARTIST_7, "Seven", "seven@example.com"),
      profileRow(ARTIST_2, "Two", "two@example.com"),
      profileRow(ARTIST_E, "Ex", "ex@example.com"),
    ]);
    supabaseMock.queue(null); // 7-day stamp
    supabaseMock.queue(null); // 2-day stamp
    supabaseMock.queue(null); // expired stamp

    const res = await handler(makeRequest());
    const json = await res.json();

    assertEquals(json.sent7day, 1);
    assertEquals(json.sent2day, 1);
    assertEquals(json.sentExpired, 1);
    assertEquals(sentEmails.length, 3);

    const recipients = sentEmails.map((e) => e.to).sort();
    assertEquals(recipients, ["ex@example.com", "seven@example.com", "two@example.com"]);
  } finally {
    restoreFetch();
  }
});
