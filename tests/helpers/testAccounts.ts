// Dedicated test accounts used across the Playwright suite — never real
// customers/artists. Credentials match the ones already committed in the
// original customerpurchase.spec.ts; this just centralizes them.

export const TEST_CUSTOMER = {
  email: "test@customer.com",
  password: "password1234",
};

// "QA Test Shop" — a dedicated artist account kept specifically so tests
// have a stable, known listing to purchase instead of picking "whatever's
// first" out of the live catalog (which drifts as real artists add/remove
// items). Not a secret — just IDs/names, safe to commit.
export const QA_ARTIST_ID = "43b2c985-31a1-48a4-8d23-86c79d3289a2";
export const QA_ITEM_NAME = "QA Test Item — Ceramic Bowl";
