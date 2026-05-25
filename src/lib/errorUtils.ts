// Converts technical error strings into safe, user-friendly messages.
// Use getErrorMessage() everywhere instead of error.message directly.

type ErrorLike = unknown;

const ERROR_MAP: Array<[RegExp, string]> = [
  // Postgres / Supabase
  [/relation .* does not exist/i,       "A database error occurred. Please try again."],
  [/column .* does not exist/i,         "A database error occurred. Please try again."],
  [/duplicate key value/i,              "This already exists — please check for duplicates."],
  [/violates foreign key/i,             "This action couldn't be completed. A related record is missing."],
  [/violates not-null/i,                "Please fill in all required fields."],
  [/violates check constraint/i,        "One of the values entered is out of range."],
  [/syntax error/i,                     "A database error occurred. Please try again."],
  [/permission denied/i,                "You don't have permission to do that."],
  [/PGRST/i,                            "A database error occurred. Please try again."],

  // Auth / JWT
  [/JWT expired/i,                      "Your session has expired. Please sign in again."],
  [/Invalid JWT/i,                      "Your session is invalid. Please sign in again."],
  [/invalid login credentials/i,        "Invalid email or password. Please try again."],
  [/email not confirmed/i,              "Please confirm your email address before signing in."],

  // Stripe
  [/card_declined/i,                    "Your card was declined. Please try a different payment method."],
  [/insufficient_funds/i,               "Your card has insufficient funds."],
  [/incorrect_cvc/i,                    "Your card's security code is incorrect."],
  [/expired_card/i,                     "Your card has expired. Please use a different card."],
  [/incorrect_number/i,                 "Your card number is invalid."],
  [/processing_error/i,                 "An error occurred processing your card. Please try again."],
  [/Your card was declined/i,           "Your card was declined. Please try a different payment method."],
  [/authentication_required/i,          "Your bank requires additional authentication. Please try again."],

  // Network
  [/failed to fetch/i,                  "Network error. Please check your connection and try again."],
  [/networkerror/i,                     "Network error. Please check your connection and try again."],
  [/load failed/i,                      "Network error. Please check your connection and try again."],

  // Shipping / EasyPost
  [/easypost/i,                         "Shipping service error. Please try again or contact support."],
  [/invalid.*address/i,                 "The shipping address appears to be invalid. Please double-check it."],
  [/undeliverable/i,                    "Shipping to this address is not available."],

  // Storage
  [/The resource already exists/i,      "A file with this name already exists."],
  [/Payload too large/i,                "The file is too large to upload."],

  // AI
  [/Claude API error/i,                 "AI service temporarily unavailable. Please try again."],
  [/malformed (JSON|content)/i,         "AI returned an unexpected response. Please try again."],
  [/anthropic/i,                        "AI service temporarily unavailable. Please try again."],
];

// Patterns that indicate a raw technical message even if no map entry matches
const TECHNICAL_INDICATORS = [
  "relation ", "column ", "constraint", "sqlstate", "pgrst", "pg_", "supabase", "postgres",
];

/**
 * Returns a safe, user-facing error message.
 * Pass an optional `fallback` for operation-specific context, e.g.
 * getErrorMessage(err, "Could not load orders.")
 */
export function getErrorMessage(
  error: ErrorLike,
  fallback = "Something went wrong. Please try again.",
): string {
  if (!error) return fallback;

  const raw = error instanceof Error ? error.message : String(error);
  if (!raw || raw === "[object Object]") return fallback;

  for (const [pattern, friendly] of ERROR_MAP) {
    if (pattern.test(raw)) return friendly;
  }

  // Rate limit message is already user-friendly
  if (/too many requests/i.test(raw)) return raw;

  // If the raw message contains obvious technical jargon, hide it
  if (TECHNICAL_INDICATORS.some((s) => raw.toLowerCase().includes(s))) {
    return fallback;
  }

  // Short messages that look safe to show
  if (raw.length <= 150) return raw;

  return fallback;
}
