export type TaxCategoryKey =
  | 'general'
  | 'clothing'
  | 'art_original'
  | 'art_print'
  | 'jewelry'
  | 'food'
  | 'candle'
  | 'soap_cosmetic'
  | 'home_decor'
  | 'toy_game';

// Stripe Product Tax Codes (PTCs).
// txcd_99999999 = General - Tangible Goods (confirmed in Stripe docs).
// Category-specific codes (clothing: txcd_20010001, soap/cosmetic: txcd_93010000,
// food: txcd_40060003, toy/game: txcd_50020000) are sourced from Stripe's PTC
// registry. Verify against https://docs.stripe.com/tax/tax-codes before enabling
// Stripe Tax — Stripe occasionally reassigns codes.
export const TAX_CATEGORIES: {
  key: TaxCategoryKey;
  label: string;
  description: string;
  stripePtc: string;
}[] = [
  {
    key: 'general',
    label: 'General / Other',
    description: 'Tangible goods not covered by a specific category below',
    stripePtc: 'txcd_99999999',
  },
  {
    key: 'clothing',
    label: 'Clothing & Wearables',
    description: 'Garments, scarves, hats, wearable fiber art — exempt in several states',
    stripePtc: 'txcd_20010001',
  },
  {
    key: 'art_original',
    label: 'Original Artwork',
    description: 'One-of-a-kind paintings, sculptures, drawings, ceramics as art objects',
    // Stripe has no dedicated fine-art PTC; general goods is correct.
    // RI/LA exemptions for original art are handled at the jurisdiction level by Stripe Tax.
    stripePtc: 'txcd_99999999',
  },
  {
    key: 'art_print',
    label: 'Art Prints & Reproductions',
    description: 'Numbered editions, giclées, lithographs, photography prints',
    stripePtc: 'txcd_99999999',
  },
  {
    key: 'jewelry',
    label: 'Jewelry & Accessories',
    description: 'Rings, necklaces, earrings, bracelets — taxable in most states',
    stripePtc: 'txcd_99999999',
  },
  {
    key: 'home_decor',
    label: 'Home Décor & Functional Objects',
    description: 'Bowls, vases, candle holders, wall hangings used in the home',
    stripePtc: 'txcd_99999999',
  },
  {
    key: 'candle',
    label: 'Candles',
    description: 'Candles and wax melts',
    stripePtc: 'txcd_99999999',
  },
  {
    key: 'soap_cosmetic',
    label: 'Soap, Bath & Body',
    description: 'Handmade soap, lotions, bath products — may have reduced rates in some states',
    stripePtc: 'txcd_93010000',
  },
  {
    key: 'food',
    label: 'Food & Edibles',
    description: 'Jams, baked goods, honey, packaged food items — often exempt',
    stripePtc: 'txcd_40060003',
  },
  {
    key: 'toy_game',
    label: 'Toys & Games',
    description: 'Handmade toys, puzzles, games',
    stripePtc: 'txcd_50020000',
  },
];

/** Returns the Stripe PTC string for a given tax category key. */
export function stripePtcForCategory(key: TaxCategoryKey | string): string {
  return TAX_CATEGORIES.find((c) => c.key === key)?.stripePtc ?? 'txcd_99999999';
}
