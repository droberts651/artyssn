import { describe, it, expect } from "vitest";
import {
  priceToCents,
  platformFeeCents,
  artistPayoutCents,
  labelShareCents,
  payoutEligibleAt,
  resolveShippingCents,
  PLATFORM_FEE_PERCENT,
  PAYOUT_HOLD_DAYS,
  DEFAULT_SHIPPING_CENTS,
} from "../currency";

describe("priceToCents", () => {
  it("handles common prices without floating-point drift", () => {
    // 10.99 * 100 = 1098.9999... without the toFixed guard
    expect(priceToCents(10.99)).toBe(1099);
    expect(priceToCents(19.99)).toBe(1999);
    expect(priceToCents(9.99)).toBe(999);
    expect(priceToCents(0.99)).toBe(99);
  });

  it("handles whole dollar amounts", () => {
    expect(priceToCents(25.0)).toBe(2500);
    expect(priceToCents(100.0)).toBe(10000);
  });

  it("handles minimum and maximum realistic prices", () => {
    expect(priceToCents(0.01)).toBe(1);
    expect(priceToCents(999.99)).toBe(99999);
  });

  it("rounds a third decimal place via toFixed(2) before converting", () => {
    expect(priceToCents(10.994)).toBe(1099); // toFixed → "10.99"
    expect(priceToCents(10.999)).toBe(1100); // toFixed → "11.00"
  });

  it("handles zero price", () => {
    expect(priceToCents(0)).toBe(0);
  });
});

describe("platformFeeCents", () => {
  it("calculates 15% fee by default", () => {
    expect(platformFeeCents(1000)).toBe(150);
    expect(platformFeeCents(2000)).toBe(300);
  });

  it("rounds half-cents rather than truncating", () => {
    // 1001 * 15 / 100 = 150.15 → rounds to 150
    expect(platformFeeCents(1001)).toBe(150);
    // 1007 * 15 / 100 = 151.05 → rounds to 151
    expect(platformFeeCents(1007)).toBe(151);
  });

  it("accepts a custom fee percentage", () => {
    expect(platformFeeCents(1000, 10)).toBe(100);
    expect(platformFeeCents(1000, 0)).toBe(0);
    expect(platformFeeCents(1000, 100)).toBe(1000);
  });

  it("returns 0 on a zero subtotal", () => {
    expect(platformFeeCents(0)).toBe(0);
  });

  it("uses the exported PLATFORM_FEE_PERCENT constant as the default", () => {
    expect(platformFeeCents(1000)).toBe(platformFeeCents(1000, PLATFORM_FEE_PERCENT));
  });
});

describe("artistPayoutCents", () => {
  it("is subtotal minus platform fee", () => {
    expect(artistPayoutCents(1000)).toBe(850);
    expect(artistPayoutCents(2000)).toBe(1700);
  });

  it("equals subtotal when fee is 0%", () => {
    expect(artistPayoutCents(1000, 0)).toBe(1000);
  });

  it("returns 0 on a zero subtotal", () => {
    expect(artistPayoutCents(0)).toBe(0);
  });

  it("platformFeeCents + artistPayoutCents always equals the original subtotal", () => {
    const cases = [333, 999, 1001, 5000, 99999];
    for (const cents of cases) {
      expect(platformFeeCents(cents) + artistPayoutCents(cents)).toBe(cents);
    }
  });
});

describe("labelShareCents", () => {
  it("returns the full label cost when one artist owns all items", () => {
    expect(labelShareCents(100, 1000, 1000)).toBe(100);
  });

  it("splits proportionally between artists", () => {
    // Artist has 600 of 1000 total → 60% of $1.00 label = 60¢
    expect(labelShareCents(100, 600, 1000)).toBe(60);
    // Artist has 400 of 1000 total → 40¢
    expect(labelShareCents(100, 400, 1000)).toBe(40);
  });

  it("rounds fractional cents", () => {
    // 100 * (333/1000) = 33.3 → rounds to 33
    expect(labelShareCents(100, 333, 1000)).toBe(33);
    // 100 * (667/1000) = 66.7 → rounds to 67
    expect(labelShareCents(100, 667, 1000)).toBe(67);
  });

  it("returns 0 when label cost is 0", () => {
    expect(labelShareCents(0, 500, 1000)).toBe(0);
  });

  it("returns 0 when totalItemsCents is 0 (division-by-zero guard)", () => {
    expect(labelShareCents(100, 500, 0)).toBe(0);
  });
});

describe("payoutEligibleAt", () => {
  it("returns a date exactly PAYOUT_HOLD_DAYS days after the given date", () => {
    const base = new Date("2025-01-01T00:00:00.000Z");
    const result = payoutEligibleAt(base);
    const expectedMs = PAYOUT_HOLD_DAYS * 24 * 60 * 60 * 1000;
    expect(result.getTime() - base.getTime()).toBe(expectedMs);
  });

  it("defaults to approximately now + 7 days when no argument is passed", () => {
    const before = Date.now();
    const result = payoutEligibleAt();
    const after = Date.now();
    const sevenDaysMs = PAYOUT_HOLD_DAYS * 24 * 60 * 60 * 1000;
    expect(result.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs);
    expect(result.getTime()).toBeLessThanOrEqual(after + sevenDaysMs);
  });

  it("does not mutate the input date", () => {
    const base = new Date("2025-06-01T12:00:00.000Z");
    const originalTime = base.getTime();
    payoutEligibleAt(base);
    expect(base.getTime()).toBe(originalTime);
  });
});

describe("resolveShippingCents", () => {
  it("passes through a valid shipping amount unchanged", () => {
    expect(resolveShippingCents(500)).toBe(500);
    expect(resolveShippingCents(1)).toBe(1);
    expect(resolveShippingCents(9999)).toBe(9999);
  });

  it("falls back to the default when the value is undefined", () => {
    expect(resolveShippingCents(undefined)).toBe(DEFAULT_SHIPPING_CENTS);
  });

  it("falls back to the default when the value is 0 (free shipping not signalled this way)", () => {
    // Callers cannot signal free shipping by passing 0 — that falls through to the $7 default.
    // Free-shipping items should omit shippingCents entirely or handle it upstream.
    expect(resolveShippingCents(0)).toBe(DEFAULT_SHIPPING_CENTS);
  });

  it("falls back to the default when the value is negative", () => {
    expect(resolveShippingCents(-1)).toBe(DEFAULT_SHIPPING_CENTS);
    expect(resolveShippingCents(-500)).toBe(DEFAULT_SHIPPING_CENTS);
  });

  it("falls back to the default when the value equals or exceeds 10000 cents ($100)", () => {
    expect(resolveShippingCents(10000)).toBe(DEFAULT_SHIPPING_CENTS);
    expect(resolveShippingCents(99999)).toBe(DEFAULT_SHIPPING_CENTS);
  });

  it("DEFAULT_SHIPPING_CENTS is $7.00", () => {
    expect(DEFAULT_SHIPPING_CENTS).toBe(700);
  });
});
