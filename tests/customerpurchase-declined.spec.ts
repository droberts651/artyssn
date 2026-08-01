import { test, expect } from "@playwright/test";
import { loginAsTestCustomer, clearCart, checkoutQaItem, DECLINE_CARD } from "./helpers/checkout";
import { supabaseAdmin } from "./helpers/supabaseAdmin";

// This is the exact scenario that originally surfaced two real payment-
// integrity bugs in this codebase: a declined card was ending up marked
// "paid" anyway (see OrderConfirmationPage's old client-side status write,
// and the order_fulfillments trigger that granted "paid" on order creation
// regardless of payment outcome — both fixed). This test locks that in:
// a declined card must show the decline reason, must never redirect to the
// confirmation page, and the order must never reach "paid".
test("declined card: shows the decline reason, stays on checkout, and the order never becomes paid", async ({ page }) => {
  test.setTimeout(60000);

  await loginAsTestCustomer(page);
  await clearCart(page);
  const orderId = await checkoutQaItem(page, DECLINE_CARD);

  // confirmPayment() resolves with an error for a decline — there's no
  // redirect, so the customer stays on /checkout.
  await expect(page.getByText(/your card was declined/i).first()).toBeVisible({ timeout: 15000 });
  await expect(page).toHaveURL(/\/checkout/);

  // The webhook's payment_intent.payment_failed handler is the only thing
  // that should ever move this order out of "pending", and it should land on
  // "payment_failed" (with stock automatically restored) within a few seconds.
  let finalStatus: string | undefined;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const { data } = await supabaseAdmin.from("orders").select("status").eq("id", orderId).maybeSingle();
    finalStatus = data?.status;
    if (finalStatus && finalStatus !== "pending") break;
    await new Promise((r) => setTimeout(r, 1000));
  }

  // The hard guarantee this test exists for: "paid" must never be reachable
  // from a decline. "payment_failed" is the expected happy path for the
  // webhook's own failure handler.
  expect(finalStatus).not.toBe("paid");
  expect(finalStatus).toBe("payment_failed");
});
