import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  test.setTimeout(60000);

  await page.goto('https://artyssn.vercel.app/');
  await page.getByRole('button').nth(1).click();
  await page.getByRole('link', { name: 'Login / Sign Up' }).click();
  await page.getByRole('textbox', { name: 'Email Address' }).click();
  await page.getByRole('textbox', { name: 'Email Address' }).fill('test@customer.com');
  await page.getByRole('textbox', { name: 'Password' }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill('password1234');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.getByRole('link', { name: 'Artists', exact: true }).click();
  await page.getByRole('link', { name: 'View Shop' }).first().click();
  await page.getByRole('link', { name: 'View' }).first().click();
  await page.getByRole('button', { name: 'Buy Now' }).click();
  await page.getByRole('textbox', { name: 'Full Name' }).click();
  await page.getByRole('textbox', { name: 'Full Name' }).fill('test customer');
  await page.getByRole('textbox', { name: 'Address' }).click();
  await page.getByRole('textbox', { name: 'Address' }).fill('2 Longwood Drive');
  await page.getByRole('textbox', { name: 'Address' }).press('Tab');
  await page.getByRole('textbox', { name: 'City' }).fill('Andover');
  await page.getByRole('textbox', { name: 'City' }).press('Tab');
  await page.getByRole('combobox', { name: 'State' }).click();
  await page.getByText('Massachusetts').click();
  await page.getByRole('textbox', { name: 'ZIP Code' }).click();
  await page.getByRole('textbox', { name: 'ZIP Code' }).fill('01810');
  await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  await page.getByRole('button', { name: 'Proceed to Payment' }).click();

  const paymentFrame = page.frameLocator('iframe[title="Secure payment input frame"]');
  await paymentFrame.getByRole('textbox', { name: 'Card number' }).pressSequentially('4242424242424242', { delay: 50 });
  await paymentFrame.getByRole('textbox', { name: 'Expiration date' }).pressSequentially('1234', { delay: 50 });
  await paymentFrame.getByRole('textbox', { name: 'Security code' }).pressSequentially('123', { delay: 50 });
  await paymentFrame.getByRole('textbox', { name: 'ZIP code' }).pressSequentially('01810', { delay: 50 });

  // Stripe's Payment Element does async validation after the last keystroke settles
  // (postal code / card checks, risk signals) before it's actually ready to confirm.
  // Clicking Complete Order immediately after typing can land in that gap: the click
  // registers but nothing happens (no "Processing...", no confirm API call, no error) —
  // seen repeatedly when this test ran back-to-back with no pause here.
  await page.waitForTimeout(1000);

  await page.getByRole('button', { name: 'Complete Order' }).click();
  await page.getByRole('button', { name: 'View My Orders' }).click();
});