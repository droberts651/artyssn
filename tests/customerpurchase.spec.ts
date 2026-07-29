import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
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
  await page.getByRole('button', { name: 'Proceed to Payment' }).click();
  await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  await page.getByRole('button', { name: 'Back to Cart' }).click();
  await page.getByRole('button', { name: '1' }).click();
  await page.getByRole('button', { name: 'Checkout' }).click();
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
  await page
    .frameLocator('iframe[title="Secure card number input frame"]')
    .getByPlaceholder('Card number')
    .fill('4242424242424242');
  await page
    .frameLocator('iframe[title="Secure expiration date input frame"]')
    .getByPlaceholder('MM / YY')
    .fill('12/34');
  await page
    .frameLocator('iframe[title="Secure CVC input frame"]')
    .getByPlaceholder('CVC')
    .fill('123');
  await page.getByRole('button', { name: 'Complete Order' }).click();
  await page.getByRole('button', { name: 'View My Orders' }).click();
});