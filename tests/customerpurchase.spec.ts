import { test, expect } from "@playwright/test";
import { loginAsTestCustomer, clearCart, checkoutQaItem, cancelOrderAsCustomer, SUCCESS_CARD } from "./helpers/checkout";
import { supabaseAdmin, supabaseAnon, env } from "./helpers/supabaseAdmin";

// Guards the two payment-integrity bugs found and fixed in this codebase:
// (1) OrderConfirmationPage used to write status:"paid" client-side based on
//     nothing but URL params — this asserts the order is still "pending" at
//     the exact moment the client lands on the confirmation page.
// (2) A DB trigger (sync_order_status_from_fulfillments) used to grant "paid"
//     the instant an order_fulfillments row was created, regardless of
//     payment outcome — this asserts "paid" only ever appears after the real
//     Stripe webhook has had time to run, with a genuinely completed
//     transaction to back it up.
test("successful checkout: order stays pending until the webhook confirms it, then shows a real paid transaction", async ({ page }) => {
  test.setTimeout(90000);

  await loginAsTestCustomer(page);
  await clearCart(page);
  const orderId = await checkoutQaItem(page, SUCCESS_CARD);

  // try/finally so a failed assertion below still cancels+refunds the order —
  // a genuinely-paid test order left uncleaned would otherwise permanently
  // eat into the QA Test Shop's stock every time this test fails.
  try {
    await page.waitForURL(/order-confirmation/, { timeout: 25000 });

    // Checked immediately on landing — before OrderConfirmationPage's own
    // polling loop has had any chance to run — to catch a regression of the
    // client-side status-forgery bug. Deliberately queried BEFORE waiting for
    // the "Thank You" heading below: that heading only ever renders once the
    // page's own polling has already observed a non-"pending" status, so
    // asserting on it first would make this check trivially pass too late.
    const { data: immediate } = await supabaseAdmin.from("orders").select("status").eq("id", orderId).maybeSingle();
    expect(immediate?.status).toBe("pending");

    // The page's own polling (and the real webhook behind it) should surface
    // "paid" within its ~12s polling window.
    await expect(page.getByRole("heading", { name: "Thank You for Your Order!" })).toBeVisible({ timeout: 15000 });

    const { data: settled } = await supabaseAdmin.from("orders").select("status").eq("id", orderId).maybeSingle();
    expect(settled?.status).toBe("paid");

    const { data: tx } = await supabaseAdmin.from("transactions").select("status").eq("order_id", orderId).maybeSingle();
    expect(tx?.status).toBe("completed");
  } finally {
    await cancelOrderAsCustomer(orderId, env, supabaseAnon);
  }
});
