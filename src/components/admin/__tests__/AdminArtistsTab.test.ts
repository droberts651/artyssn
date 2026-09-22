// @vitest-environment jsdom
// (importing AdminArtistsTab.tsx transitively imports supabaseClient.ts,
// which reads localStorage at module load time — same reasoning as
// AdminTrafficTab.test.ts's docblock.)
import { describe, it, expect } from "vitest";
import { buildFeeUpdatePayload } from "../AdminArtistsTab";

describe("buildFeeUpdatePayload", () => {
  it("always resets all three fee reminder columns to null, even when only the percent changes", () => {
    const payload = buildFeeUpdatePayload(12, "2026-10-01");
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });

  it("carries the percent through unchanged", () => {
    const payload = buildFeeUpdatePayload(20, "2026-10-01");
    expect(payload.custom_fee_percent).toBe(20);
  });

  it("converts a date-only expiry string to an ISO timestamp", () => {
    const payload = buildFeeUpdatePayload(10, "2026-10-01");
    expect(payload.custom_fee_expires_at).toBe(new Date("2026-10-01").toISOString());
  });

  it("stores null expiry when no date is given, still resetting the reminder columns", () => {
    const payload = buildFeeUpdatePayload(10, "");
    expect(payload.custom_fee_expires_at).toBeNull();
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });

  it("resets the reminder columns on a re-used expiration date (same date as before)", () => {
    // Simulates an admin re-setting the same custom_fee_expires_at after all
    // three reminders already fired for it — this is the exact scenario the
    // reset exists for: without it, the stale sent_at values would silently
    // skip the artist's new round of reminders.
    const reusedExpiry = "2026-10-01";
    const payload = buildFeeUpdatePayload(15, reusedExpiry);
    expect(payload.custom_fee_expires_at).toBe(new Date(reusedExpiry).toISOString());
    expect(payload.fee_reminder_7day_sent_at).toBeNull();
    expect(payload.fee_reminder_2day_sent_at).toBeNull();
    expect(payload.fee_reminder_expired_sent_at).toBeNull();
  });
});
