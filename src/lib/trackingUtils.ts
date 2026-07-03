/**
 * Validates tracking numbers for the three carriers Artyssn supports.
 *
 * Formats accepted:
 *   USPS  — 20 or 22 digits, typically starting with 94/92/93/70/77
 *   UPS   — "1Z" followed by exactly 16 alphanumeric characters (18 chars total)
 *   FedEx — 12, 15, or 20 digits
 */
export const TRACKING_REGEX = /^(1Z[A-Z0-9]{16}|[0-9]{12}|[0-9]{15}|[0-9]{20}|[0-9]{22})$/i;

export function isValidTrackingNumber(value: string): boolean {
  return TRACKING_REGEX.test(value.trim());
}

export function trackingValidationMessage(): string {
  return "Enter a valid USPS, UPS, or FedEx tracking number (USPS: 20–22 digits · UPS: starts with 1Z, 18 characters · FedEx: 12, 15, or 20 digits)";
}
