export const PLATFORM_FEE_PERCENT = 10;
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
 * @deprecated No longer used by process-payouts. Artyssn's fulfillment model has
 * each artist shipping independently with their own label — there is no scenario
 * where a label cost is genuinely shared across artists. Label cost is now tracked
 * per-artist on order_items.label_cost_cents. Kept here only to avoid breaking
 * existing test coverage; safe to remove in a future cleanup once confirmed unused.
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
 * Falls back to DEFAULT_SHIPPING_CENTS when the provided value is absent
 * or out of the accepted range (0–9999 cents).
 * Zero is valid — it means all items in the order offer free shipping.
 * process-payment must separately verify that shippingCents === 0 is legitimate
 * by checking free_shipping flags on the DB items.
 */
export function resolveShippingCents(shippingCents: number | undefined): number {
  if (typeof shippingCents === "number" && shippingCents >= 0 && shippingCents < 10000) {
    return shippingCents;
  }
  return DEFAULT_SHIPPING_CENTS;
}

/**
 * Resolves the platform fee percent that actually applies to an artist right now.
 * A custom rate that has passed its expiry date reverts to the platform default.
 */
export function resolveArtistFeePercent(
  customFeePercent: number | null | undefined,
  customFeeExpiresAt: string | null | undefined,
): number {
  if (customFeePercent == null) return PLATFORM_FEE_PERCENT;
  if (customFeeExpiresAt && new Date(customFeeExpiresAt) < new Date()) {
    return PLATFORM_FEE_PERCENT; // expired — revert to standard
  }
  return customFeePercent;
}
