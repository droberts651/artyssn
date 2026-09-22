// Pure-function tests for the email templates fixed to escape user-controlled
// content before it reaches another person's inbox — no DB/Stripe mocking
// needed, these just build HTML strings from their input.
import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { customerOrderConfirmationEmail } from "../_shared/customerOrderEmail.ts";
import { artistNewOrderEmail } from "../_shared/artistOrderEmail.ts";
import { customerDeliveryEmail } from "../_shared/customerDeliveryEmail.ts";
import { reviewRequestEmail } from "../_shared/reviewRequestEmail.ts";
import { newApplicationEmail } from "../_shared/newApplicationEmail.ts";
import { performanceFlagEmail } from "../_shared/performanceFlagEmail.ts";
import { overdueShipmentEmail } from "../_shared/overdueShipmentEmail.ts";
import { feeExpirationReminder7DayEmail } from "../_shared/feeExpirationReminder7DayEmail.ts";
import { feeExpirationReminder2DayEmail } from "../_shared/feeExpirationReminder2DayEmail.ts";
import { feeExpirationReminderExpiredEmail } from "../_shared/feeExpirationReminderExpiredEmail.ts";

const PAYLOAD = '<img src=x onerror=alert(1)>';
const ESCAPED = "&lt;img src=x onerror=alert(1)&gt;";

function assertNeverRaw(html: string, label: string) {
  assertEquals(html.includes(PAYLOAD), false, `${label}: raw payload leaked into HTML`);
}

Deno.test("customerOrderConfirmationEmail — escapes artist name, address, and note (all artist/customer-controlled)", () => {
  const html = customerOrderConfirmationEmail({
    orderId: "11111111-1111-1111-1111-111111111111",
    customerName: PAYLOAD,
    items: [{ name: PAYLOAD, quantity: 1, price: 1000 }],
    subtotalCents: 1000,
    shippingCents: 500,
    totalCents: 1500,
    shippingAddress: { name: PAYLOAD, address: PAYLOAD, city: PAYLOAD, state: "CA", zipCode: "12345" },
    artistName: PAYLOAD,
    notes: PAYLOAD,
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "customerOrderConfirmationEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("artistNewOrderEmail — escapes customer name, address, and note (customer-controlled, reaches the artist)", () => {
  const html = artistNewOrderEmail({
    orderId: "11111111-1111-1111-1111-111111111111",
    artistName: "Real Artist",
    customerName: PAYLOAD,
    items: [{ name: "Real Item", quantity: 1, price: 1000 }],
    subtotalCents: 1000,
    shippingCents: 500,
    totalCents: 1500,
    artistEarningsCents: 850,
    shippingAddress: { name: PAYLOAD, address: PAYLOAD, city: PAYLOAD, state: "CA", zipCode: "12345" },
    notes: PAYLOAD,
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "artistNewOrderEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("customerDeliveryEmail — escapes store name and item names (artist-controlled, reaches the customer)", () => {
  const html = customerDeliveryEmail({
    orderId: "11111111-1111-1111-1111-111111111111",
    customerName: "Real Customer",
    artistName: "Real Artist",
    storeName: PAYLOAD,
    items: [{ name: PAYLOAD, quantity: 1 }],
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "customerDeliveryEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("reviewRequestEmail — escapes store name and item name (artist-controlled, reaches the customer)", () => {
  const html = reviewRequestEmail({
    customerName: "Real Customer",
    artistName: "Real Artist",
    storeName: PAYLOAD,
    itemName: PAYLOAD,
    artistId: "11111111-1111-1111-1111-111111111111",
    orderId: "22222222-2222-2222-2222-222222222222",
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "reviewRequestEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("newApplicationEmail — escapes every field (public, unauthenticated form input, reaches an admin)", () => {
  const html = newApplicationEmail({
    fullName: PAYLOAD,
    email: "test@example.com",
    location: PAYLOAD,
    craftType: PAYLOAD,
    craftSummary: PAYLOAD,
    adminUrl: "https://artyssn.com/admin",
  });
  assertNeverRaw(html, "newApplicationEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("performanceFlagEmail — escapes artist name (artist-controlled, reaches an admin)", () => {
  const html = performanceFlagEmail({
    artistName: PAYLOAD,
    artistId: "11111111-1111-1111-1111-111111111111",
    flags: [{ type: "low_rating", metricValue: 2.1, thresholdValue: 3.0 }],
    dashboardUrl: "https://artyssn.com/admin",
  });
  assertNeverRaw(html, "performanceFlagEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("overdueShipmentEmail — escapes shipping address (customer-controlled, reaches the artist)", () => {
  const html = overdueShipmentEmail({
    orderId: "11111111-1111-1111-1111-111111111111",
    artistName: "Real Artist",
    items: [{ name: "Real Item", quantity: 1, price: 1000 }],
    shippingAddress: { name: PAYLOAD, address: PAYLOAD, city: PAYLOAD, state: "CA", zipCode: "12345" },
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "overdueShipmentEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("feeExpirationReminder7DayEmail — escapes artist name (profile-controlled, reaches the artist)", () => {
  const html = feeExpirationReminder7DayEmail({
    artistName: PAYLOAD,
    storeName: null,
    customFeePercent: 10,
    standardFeePercent: 15,
    expiresAt: "2026-10-01T00:00:00.000Z",
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "feeExpirationReminder7DayEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("feeExpirationReminder2DayEmail — escapes artist name (profile-controlled, reaches the artist)", () => {
  const html = feeExpirationReminder2DayEmail({
    artistName: PAYLOAD,
    storeName: null,
    customFeePercent: 10,
    standardFeePercent: 15,
    expiresAt: "2026-10-01T00:00:00.000Z",
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "feeExpirationReminder2DayEmail");
  assertStringIncludes(html, ESCAPED);
});

Deno.test("feeExpirationReminderExpiredEmail — escapes artist name (profile-controlled, reaches the artist)", () => {
  const html = feeExpirationReminderExpiredEmail({
    artistName: PAYLOAD,
    storeName: null,
    previousFeePercent: 10,
    standardFeePercent: 15,
    expiredAt: "2026-10-01T00:00:00.000Z",
    siteUrl: "https://artyssn.com",
  });
  assertNeverRaw(html, "feeExpirationReminderExpiredEmail");
  assertStringIncludes(html, ESCAPED);
});
