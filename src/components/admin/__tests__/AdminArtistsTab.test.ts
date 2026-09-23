// @vitest-environment jsdom
// (importing AdminArtistsTab.tsx transitively imports supabaseClient.ts,
// which reads localStorage at module load time — same reasoning as
// AdminTrafficTab.test.ts's docblock.)
import { describe, it, expect } from "vitest";
import { buildFeeUpdatePayload } from "../AdminArtistsTab";

const OCT_1 = "2026-10-01";
const OCT_1_ISO = new Date(OCT_1).toISOString();
const NOV_1_ISO = new Date("2026-11-01").toISOString();

describe("buildFeeUpdatePayload", () => {
  it("carries the percent through unchanged", () => {
    const payload = buildFeeUpdatePayload(20, OCT_1, OCT_1_ISO);
    expect(payload.custom_fee_percent).toBe(20);
  });

  it("converts a date-only expiry string to an ISO timestamp", () => {
    const payload = buildFeeUpdatePayload(10, OCT_1, null);
    expect(payload.custom_fee_expires_at).toBe(OCT_1_ISO);
  });

  // The exact case this exists to prevent: an admin edits only the fee
  // percentage while the expiration date stays the same. The artist may
  // already have received their 7-day (or 2-day, or expired) reminder for
  // that unchanged deadline — resetting the sent_at columns here would send
  // a duplicate reminder for a date that never moved.
  it("does NOT touch the reminder columns on a percent-only edit against an unchanged expiration date", () => {
    const payload = buildFeeUpdatePayload(12, OCT_1, OCT_1_ISO);
    expect(payload).not.toHaveProperty("fee_reminder_7day_sent_at");
    expect(payload).not.toHaveProperty("fee_reminder_2day_sent_at");
    expect(payload).not.toHaveProperty("fee_reminder_expired_sent_at");
    expect(payload.custom_fee_expires_at).toBe(OCT_1_ISO);
  });

  it("resets all three reminder columns when the expiration date is pushed out to a new date", () => {
    const payload = buildFeeUpdatePayload(12, "2026-11-01", OCT_1_ISO);
    expect(payload.custom_fee_expires_at).toBe(NOV_1_ISO);
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });

  it("resets all three reminder columns when a brand-new expiration is set for the first time", () => {
    const payload = buildFeeUpdatePayload(10, OCT_1, null);
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });

  it("resets all three reminder columns when the expiration is cleared back to no-expiry", () => {
    const payload = buildFeeUpdatePayload(10, "", OCT_1_ISO);
    expect(payload.custom_fee_expires_at).toBeNull();
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });

  it("resets the reminder columns on a re-used expiration date if the rate had been cleared in between", () => {
    // The artist previously had OCT_1 as their expiration and all three
    // reminders fired. An admin then cleared the custom rate entirely
    // (previousExpiresAt is null at that point) and later re-set OCT_1
    // again. Even though the date value is textually the same as before,
    // it's a fresh assignment from the artist's current (null) state, so
    // it must still get its own full set of three reminders.
    const payload = buildFeeUpdatePayload(15, OCT_1, null);
    expect(payload.custom_fee_expires_at).toBe(OCT_1_ISO);
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });

  it("does not reset when neither the old nor new expiration is set", () => {
    const payload = buildFeeUpdatePayload(10, "", null);
    expect(payload.custom_fee_expires_at).toBeNull();
    expect(payload).not.toHaveProperty("fee_reminder_7day_sent_at");
    expect(payload).not.toHaveProperty("fee_reminder_2day_sent_at");
    expect(payload).not.toHaveProperty("fee_reminder_expired_sent_at");
  });

  it("treats equivalent ISO representations of the same instant as unchanged, not just identical strings", () => {
    // previousExpiresAt as it might actually come back from Postgres
    // (offset form) rather than the "Z" form new Date(...).toISOString()
    // always produces — must still compare as the same instant.
    const payload = buildFeeUpdatePayload(12, OCT_1, "2026-10-01T00:00:00+00:00");
    expect(payload).not.toHaveProperty("fee_reminder_7day_sent_at");
    expect(payload).not.toHaveProperty("fee_reminder_2day_sent_at");
    expect(payload).not.toHaveProperty("fee_reminder_expired_sent_at");
  });
});
