import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  formatRelativeTime,
  formatDate,
  formatLongDate,
  formatMonthYear,
  formatShortMonthYear,
  formatMessageTime,
} from "../dateUtils";

describe("formatRelativeTime", () => {
  beforeEach(() => {
    // Fix "now" to a specific moment so tests are deterministic
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-01T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 'just now' for timestamps less than 1 minute ago", () => {
    const thirtySecondsAgo = new Date("2026-07-01T11:59:30Z").toISOString();
    expect(formatRelativeTime(thirtySecondsAgo)).toBe("just now");
  });

  it("returns minutes ago for timestamps within the hour", () => {
    const tenMinutesAgo = new Date("2026-07-01T11:50:00Z").toISOString();
    expect(formatRelativeTime(tenMinutesAgo)).toBe("10m ago");
  });

  it("returns hours ago for timestamps within the day", () => {
    const threeHoursAgo = new Date("2026-07-01T09:00:00Z").toISOString();
    expect(formatRelativeTime(threeHoursAgo)).toBe("3h ago");
  });

  it("returns days ago for timestamps within the week", () => {
    const threeDaysAgo = new Date("2026-06-28T12:00:00Z").toISOString();
    expect(formatRelativeTime(threeDaysAgo)).toBe("3d ago");
  });

  it("returns weeks ago for timestamps within the month", () => {
    const twoWeeksAgo = new Date("2026-06-17T12:00:00Z").toISOString();
    expect(formatRelativeTime(twoWeeksAgo)).toBe("2w ago");
  });

  it("returns formatted date for timestamps older than a month", () => {
    const twoMonthsAgo = new Date("2026-05-01T12:00:00Z").toISOString();
    // Should return a formatted date string, not relative time
    const result = formatRelativeTime(twoMonthsAgo);
    expect(result).toMatch(/May/);
    expect(result).not.toMatch(/ago/);
  });

  it("handles the boundary between 59m and 1h", () => {
    const fiftyNineMinutes = new Date("2026-07-01T11:01:00Z").toISOString();
    expect(formatRelativeTime(fiftyNineMinutes)).toBe("59m ago");

    const sixtyMinutes = new Date("2026-07-01T11:00:00Z").toISOString();
    expect(formatRelativeTime(sixtyMinutes)).toBe("1h ago");
  });
});

describe("formatDate", () => {
  it("formats a date string to short month format", () => {
    expect(formatDate("2026-07-04")).toMatch(/Jul/);
    expect(formatDate("2026-07-04")).toMatch(/2026/);
  });

  it("accepts a Date object", () => {
    const d = new Date("2026-01-15T00:00:00Z");
    expect(formatDate(d)).toMatch(/Jan/);
  });
});

describe("formatLongDate", () => {
  it("formats with the full month name", () => {
    expect(formatLongDate("2026-07-04")).toMatch(/July/);
    expect(formatLongDate("2026-07-04")).toMatch(/2026/);
  });
});

describe("formatMonthYear", () => {
  it("formats with full month name and year, no day", () => {
    const result = formatMonthYear("2026-07-15");
    expect(result).toMatch(/July/);
    expect(result).toMatch(/2026/);
    expect(result).not.toMatch(/15/);
  });
});

describe("formatShortMonthYear", () => {
  it("formats with short month and year, no day", () => {
    const result = formatShortMonthYear("2026-07-15");
    expect(result).toMatch(/Jul/);
    expect(result).toMatch(/2026/);
    expect(result).not.toMatch(/15/);
  });
});

describe("formatMessageTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-01T18:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a time for messages sent earlier today", () => {
    const earlierToday = new Date("2026-07-01T12:00:00Z").toISOString();
    expect(formatMessageTime(earlierToday)).toMatch(/\d{1,2}:\d{2}/);
  });

  it("shows a short date for messages sent on a previous day", () => {
    const yesterday = new Date("2026-06-30T12:00:00Z").toISOString();
    expect(formatMessageTime(yesterday)).toMatch(/Jun/);
  });
});
