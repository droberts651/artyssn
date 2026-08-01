import { Page, expect } from "@playwright/test";
import { QA_ARTIST_ID, QA_ITEM_NAME, TEST_CUSTOMER } from "./testAccounts";

export const SUCCESS_CARD = "4242424242424242";
export const DECLINE_CARD = "4000000000000002";

export async function loginAsTestCustomer(page: Page) {
  await page.goto("/");
  await page.getByRole("button").nth(1).click();
  await page.getByRole("link", { name: "Login / Sign Up" }).click();
  await page.getByRole("textbox", { name: "Email Address" }).fill(TEST_CUSTOMER.email);
  await page.getByRole("textbox", { name: "Password" }).fill(TEST_CUSTOMER.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForLoadState("networkidle");
}

// The cart is persisted server-side per user (see cartStore.ts), not just in
// local storage — a prior run that failed partway through (or was
// interrupted) can leave stale items behind, which throws off the qty/total
// assertions in a later run. Clear it before every test that needs a known
// starting cart.
export async function clearCart(page: Page) {
  await page.goto("/cart");
  await page.waitForLoadState("networkidle");
  const clearAllButton = page.getByRole("button", { name: "Clear All" });
  if (await clearAllButton.isVisible().catch(() => false)) {
    await clearAllButton.click();
    await page.waitForTimeout(300);
  }
}

// Buys the single QA Test Shop "Ceramic Bowl" listing, fills shipping and
// card details, and clicks "Complete Order". Returns the order_id captured
// from process-payment's response — the only reliable way to know which
// order to check, since a decline never redirects anywhere the id could be
// read from the URL. Deliberately stops right after the click so the caller
// decides what should happen next (redirect vs. error toast).
export async function checkoutQaItem(page: Page, cardNumber: string): Promise<string> {
  await page.goto(`/artists/${QA_ARTIST_ID}/shop`);
  await page.waitForLoadState("networkidle");
  await page.getByText(QA_ITEM_NAME).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Buy Now" }).click();

  await page.getByRole("textbox", { name: "Full Name" }).fill("test customer");
  await page.getByRole("textbox", { name: "Address" }).fill("2 Longwood Drive");
  await page.getByRole("textbox", { name: "Address" }).press("Tab");
  await page.getByRole("textbox", { name: "City" }).fill("Andover");
  await page.getByRole("textbox", { name: "City" }).press("Tab");
  await page.getByRole("combobox", { name: "State" }).click();
  await page.getByText("Massachusetts").click();
  await page.getByRole("textbox", { name: "ZIP Code" }).fill("01810");

  // Multiple shipping tiers only render as clickable buttons when the group
  // actually has more than one ("choosableGroups") — a single tier is
  // auto-selected with nothing to click. When there IS a choice, "Proceed to
  // Payment" stays disabled until one is explicitly clicked
  // (shippingSelectionPending in CheckoutPage.tsx), so this isn't optional
  // when it's present. "Standard" is always one of the returned tiers
  // (calculate-shipping's baseline), unlike carrier/service names which vary
  // by whatever EasyPost quotes on a given run.
  await page.getByText("Calculating...").waitFor({ state: "hidden", timeout: 20000 }).catch(() => {});
  const standardTierBtn = page.getByRole("button", { name: /^Standard/ }).first();
  if (await standardTierBtn.isVisible().catch(() => false)) {
    await standardTierBtn.click();
  }

  const processPaymentResponse = page.waitForResponse(
    (res) => res.url().includes("/functions/v1/process-payment") && res.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Proceed to Payment" }).click();
  const res = await processPaymentResponse;
  const body = await res.json();
  if (!res.ok() || !body.orderId) {
    throw new Error(`process-payment did not return an order id: ${JSON.stringify(body)}`);
  }
  const orderId: string = body.orderId;

  const paymentFrame = page.frameLocator('iframe[title="Secure payment input frame"]');
  await paymentFrame.getByRole("textbox", { name: "Card number" }).pressSequentially(cardNumber, { delay: 50 });
  await paymentFrame.getByRole("textbox", { name: "Expiration date" }).pressSequentially("1234", { delay: 50 });
  await paymentFrame.getByRole("textbox", { name: "Security code" }).pressSequentially("123", { delay: 50 });
  await paymentFrame.getByRole("textbox", { name: "ZIP code" }).pressSequentially("01810", { delay: 50 });

  // Stripe's Payment Element does async validation after the last keystroke
  // settles (postal code / card checks, risk signals) before isPaymentElementReady
  // flips true — clicking "Complete Order" while it's still false is a silent
  // no-op (handleSubmit returns immediately, no processing state, no error).
  // Wait on the button's actual enabled state rather than a guessed delay.
  const completeOrderBtn = page.getByRole("button", { name: "Complete Order" });
  await expect(completeOrderBtn).toBeEnabled({ timeout: 10000 });
  await completeOrderBtn.click();

  return orderId;
}

// Cancels an order the same way a real customer would (calls the actual
// cancel-order edge function with a real customer auth token) — issues a
// genuine Stripe refund when the charge succeeded, restores stock, and marks
// the order cancelled. Used to clean up after the successful-purchase test
// so repeated runs don't perpetually deplete the QA Test Shop's stock.
export async function cancelOrderAsCustomer(orderId: string, env: { VITE_SUPABASE_URL: string; VITE_SUPABASE_ANON_KEY: string }, supabaseAnon: import("@supabase/supabase-js").SupabaseClient) {
  const { data, error } = await supabaseAnon.auth.signInWithPassword(TEST_CUSTOMER);
  if (error || !data.session) throw new Error(`Could not sign in test customer for cleanup: ${error?.message}`);

  const res = await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/cancel-order`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json",
      apikey: env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ order_id: orderId }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`cancel-order cleanup failed (${res.status}): ${body}`);
  }
}
