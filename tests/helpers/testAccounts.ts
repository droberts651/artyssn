// Dedicated test accounts used across the Playwright suite — never real
// customers/artists, but real accounts on the live Supabase project (no
// separate staging project exists yet — see project_staging_environment in
// memory). The password is never committed: set TEST_CUSTOMER_PASSWORD in
// your local .env (see .env.example) or CI secrets before running these.

const testCustomerPassword = process.env.TEST_CUSTOMER_PASSWORD;
if (!testCustomerPassword) {
  throw new Error(
    "TEST_CUSTOMER_PASSWORD is not set — required to run the Playwright suite. See .env.example."
  );
}

export const TEST_CUSTOMER = {
  email: "test@customer.com",
  password: testCustomerPassword,
};

// "QA Test Shop" — a dedicated artist account kept specifically so tests
// have a stable, known listing to purchase instead of picking "whatever's
// first" out of the live catalog (which drifts as real artists add/remove
// items). Not a secret — just IDs/names, safe to commit.
export const QA_ARTIST_ID = "43b2c985-31a1-48a4-8d23-86c79d3289a2";
export const QA_ITEM_NAME = "QA Test Item — Ceramic Bowl";
