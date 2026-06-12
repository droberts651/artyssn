export const PLATFORM_FEE_PERCENT = 15;
export const PAYOUT_HOLD_DAYS = 7;
export const DEFAULT_SHIPPING_CENTS = 700;

/**
 * Converts a decimal price (as stored in DB) to integer cents.
 * Rounds via toFixed(2) first to eliminate floating-point drift —
 * e.g. 10.99 * 100 would otherwise yield 1098.9999... before rounding.
 */
export function priceToCents(price: number): number {
  return Math.round(Number(price.toFixed(2)) * 100);
}

/** Platform fee in cents on a subtotal. */
export function platformFeeCents(subtotalCents: number, feePercent = PLATFORM_FEE_PERCENT): number {
  return Math.round((subtotalCents * feePercent) / 100);
}

/** Artist payout in cents after platform fee is deducted. */
export function artistPayoutCents(subtotalCents: number, feePercent = PLATFORM_FEE_PERCENT): number {
  return subtotalCents - platformFeeCents(subtotalCents, feePercent);
}

/**
 * Artist's proportional share of the shipping label cost.
 * Returns 0 when totalItemsCents is 0 to avoid division by zero.
 */
export function labelShareCents(
  labelCost: number,
  artistItemsCents: number,
  totalItemsCents: number,
): number {
  if (totalItemsCents <= 0) return 0;
  return Math.round(labelCost * (artistItemsCents / totalItemsCents));
}

/**
 * Returns the Date when an order's payout becomes eligible after the hold period.
 * Defaults to 7 days from now.
 */
export function payoutEligibleAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + PAYOUT_HOLD_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Resolves the shipping amount to charge.
 * Falls back to DEFAULT_SHIPPING_CENTS when the provided value is absent,
 * zero, or outside the accepted range (1–9999 cents).
 *
 * Note: shippingCents === 0 is intentionally treated as "not provided" —
 * callers must pass a positive value to override the default.
 */
export function resolveShippingCents(shippingCents: number | undefined): number {
  if (typeof shippingCents === "number" && shippingCents > 0 && shippingCents < 10000) {
    return shippingCents;
  }
  return DEFAULT_SHIPPING_CENTS;
}
