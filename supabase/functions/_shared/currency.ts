// Shared financial calculations — identical to src/lib/currency.ts.
// Keep both files in sync; the Deno runtime cannot import from src/.

export const PLATFORM_FEE_PERCENT = 15;
export const PAYOUT_HOLD_DAYS = 7;
export const DEFAULT_SHIPPING_CENTS = 700;

export function priceToCents(price: number): number {
  return Math.round(Number(price.toFixed(2)) * 100);
}

export function platformFeeCents(subtotalCents: number, feePercent = PLATFORM_FEE_PERCENT): number {
  return Math.round((subtotalCents * feePercent) / 100);
}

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

export function payoutEligibleAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + PAYOUT_HOLD_DAYS * 24 * 60 * 60 * 1000);
}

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
