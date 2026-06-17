import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import {
  DEFAULT_SHIPPING_CENTS,
  artistPayoutCents,
  labelShareCents,
  platformFeeCents,
  priceToCents,
  resolveShippingCents,
} from "../_shared/currency.ts";

Deno.test("priceToCents converts whole-dollar and decimal prices", () => {
  assertEquals(priceToCents(10), 1000);
  assertEquals(priceToCents(10.99), 1099);
  assertEquals(priceToCents(0.01), 1);
  assertEquals(priceToCents(0), 0);
  // toFixed(2) rounds before multiplying, so 99.999 → "100.00" → 10000
  assertEquals(priceToCents(99.999), 10000);
});

Deno.test("platformFeeCents applies 15% fee with rounding", () => {
  assertEquals(platformFeeCents(1000), 150);
  assertEquals(platformFeeCents(0), 0);
  // Math.round(333 * 15 / 100) = Math.round(49.95) = 50
  assertEquals(platformFeeCents(333), 50);
  assertEquals(platformFeeCents(100), 15);
});

Deno.test("artistPayoutCents is subtotal minus platform fee", () => {
  assertEquals(artistPayoutCents(1000), 850);
  assertEquals(artistPayoutCents(100), 85);
  assertEquals(artistPayoutCents(0), 0);
});

Deno.test("labelShareCents allocates proportionally across artists", () => {
  // Single artist receives the full label cost
  assertEquals(labelShareCents(500, 1000, 1000), 500);
  // Two equal artists each get half
  assertEquals(labelShareCents(500, 500, 1000), 250);
  // Proportional: artist with 1/4 of items gets 1/4 of label cost
  assertEquals(labelShareCents(400, 250, 1000), 100);
  // Zero total: safe no-op
  assertEquals(labelShareCents(500, 0, 0), 0);
});

Deno.test("resolveShippingCents returns provided amount or default", () => {
  assertEquals(resolveShippingCents(0), 0);
  assertEquals(resolveShippingCents(599), 599);
  assertEquals(resolveShippingCents(9999), 9999);
  // Exactly 10000 fails the < 10000 check → default
  assertEquals(resolveShippingCents(10000), DEFAULT_SHIPPING_CENTS);
  assertEquals(resolveShippingCents(undefined), DEFAULT_SHIPPING_CENTS);
});
