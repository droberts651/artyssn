# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: customerpurchase.spec.ts >> test
- Location: tests\customerpurchase.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Proceed to Payment' })
    - locator resolved to <button disabled class="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 bg-craft-slateblue:text-primary-foreground h-10 px-4 py-2 w-full bg-craft-slateblue hover:bg-craft-slateblue/90 mt-4 text-white">Proceed to Payment</button>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
      - waiting 100ms
    46 × waiting for element to be visible, enabled and stable
       - element is not enabled
     - retrying click action
       - waiting 500ms
  - operation was aborted: Test timeout of 30000ms exceeded.

```

# Page snapshot

```yaml
- generic [ref=e2]:
  - region "Notifications (F8)":
    - list
  - generic [ref=e3]:
    - navigation [ref=e4]:
      - generic [ref=e5]:
        - link [ref=e6] [cursor=pointer]:
          - /url: /
          - img "Artyssn" [ref=e7]
        - generic [ref=e8]:
          - link "Categories" [ref=e9] [cursor=pointer]:
            - /url: /categories
          - link "Artists" [ref=e10] [cursor=pointer]:
            - /url: /artists
          - link "New Arrivals" [ref=e11] [cursor=pointer]:
            - /url: /new-arrivals
          - link "About Us" [ref=e12] [cursor=pointer]:
            - /url: /about-us
        - generic [ref=e13]:
          - button [ref=e14] [cursor=pointer]
          - button [ref=e15] [cursor=pointer]
          - button "2" [ref=e16] [cursor=pointer]
    - main [ref=e18]:
      - generic [ref=e19]:
        - button "Back to Cart" [ref=e20] [cursor=pointer]
        - generic [ref=e21]:
          - generic [ref=e23]:
            - heading "Checkout" [level=1] [ref=e24]
            - generic [ref=e25]:
              - generic [ref=e26]:
                - paragraph [ref=e30]: An item in your cart is no longer available
                - generic [ref=e32]:
                  - generic [ref=e33]:
                    - paragraph [ref=e34]: wood maple
                    - paragraph [ref=e35]: No longer available
                  - button "Remove" [ref=e37] [cursor=pointer]
              - generic [ref=e38]:
                - heading "Contact Information" [level=2] [ref=e39]
                - generic [ref=e40]:
                  - generic [ref=e41]:
                    - text: Full Name
                    - textbox "Full Name" [ref=e42]: test customer
                  - generic [ref=e43]:
                    - text: Email
                    - textbox "Email" [ref=e44]: test@customer.com
                    - paragraph [ref=e45]: Order confirmations and shipping updates will be sent here.
              - generic [ref=e46]:
                - heading "Shipping Address" [level=2] [ref=e47]
                - generic [ref=e48]:
                  - generic [ref=e49]:
                    - text: Address
                    - textbox "Address" [ref=e50]: 2 Longwood Drive
                  - generic [ref=e51]:
                    - generic [ref=e52]:
                      - text: City
                      - textbox "City" [ref=e53]: Andover
                    - generic [ref=e54]:
                      - text: State
                      - combobox "State" [ref=e55] [cursor=pointer]:
                        - generic: Massachusetts
                    - generic [ref=e58]:
                      - text: ZIP Code
                      - textbox "ZIP Code" [active] [ref=e59]: "01810"
              - generic [ref=e60]:
                - heading "Order Notes" [level=2] [ref=e61]
                - generic [ref=e63]:
                  - generic [ref=e64]: Note to My cool store (optional)
                  - textbox "Note to My cool store (optional)" [ref=e65]:
                    - /placeholder: Special requests, personalization details, or questions...
              - generic [ref=e66]:
                - heading "Shipping Speed" [level=2] [ref=e67]
                - generic [ref=e70]:
                  - button "Standard UPSDAP · UPSGroundsaverGreaterThan1lb ~3 days $6.27" [ref=e71] [cursor=pointer]:
                    - generic [ref=e72]: Standard
                    - generic [ref=e73]: UPSDAP · UPSGroundsaverGreaterThan1lb
                    - generic [ref=e74]: ~3 days
                    - generic [ref=e75]: $6.27
                  - button "Faster UPSDAP · Ground ~1 day $7.10" [ref=e76] [cursor=pointer]:
                    - generic [ref=e77]: Faster
                    - generic [ref=e78]: UPSDAP · Ground
                    - generic [ref=e79]: ~1 day
                    - generic [ref=e80]: $7.10
              - button "Proceed to Payment" [disabled]
          - generic [ref=e82]:
            - heading "Order Summary" [level=2] [ref=e83]
            - generic [ref=e84]:
              - generic [ref=e85]:
                - img "wood maple" [ref=e87]
                - generic [ref=e88]:
                  - heading "wood maple" [level=4] [ref=e89]
                  - generic [ref=e90]: "Qty: 1 × $100.00"
                - generic [ref=e91]: $100.00
              - generic [ref=e92]:
                - img "Hand-thrown ceramic vessel — blue-green glaze, coastal inspired" [ref=e94]
                - generic [ref=e95]:
                  - heading "Hand-thrown ceramic vessel — blue-green glaze, coastal inspired" [level=4] [ref=e96]
                  - generic [ref=e97]: "Qty: 1 × $10.00"
                - generic [ref=e98]: $10.00
            - generic [ref=e99]:
              - generic [ref=e100]:
                - generic [ref=e101]: "Subtotal:"
                - generic [ref=e102]: $110.00
              - generic [ref=e103]:
                - generic [ref=e104]: "Shipping:"
                - generic [ref=e105]: $6.27
              - generic [ref=e106]:
                - generic [ref=e107]: "Total:"
                - generic [ref=e108]: $116.27
    - contentinfo [ref=e109]:
      - generic [ref=e110]:
        - generic [ref=e111]:
          - generic [ref=e112]:
            - generic [ref=e113]:
              - img "Artyssn" [ref=e114]
              - heading "Artyssn" [level=3] [ref=e115]
            - paragraph [ref=e116]: A marketplace for independent artists and the people who value what they make.
            - link [ref=e118] [cursor=pointer]:
              - /url: https://instagram.com/artyssnmarket
          - generic [ref=e122]:
            - heading "Quick Links" [level=4] [ref=e123]
            - list [ref=e124]:
              - listitem [ref=e125]:
                - link "Home" [ref=e126] [cursor=pointer]:
                  - /url: /
              - listitem [ref=e127]:
                - link "Browse Categories" [ref=e128] [cursor=pointer]:
                  - /url: /categories
              - listitem [ref=e129]:
                - link "Featured Artists" [ref=e130] [cursor=pointer]:
                  - /url: /artists
              - listitem [ref=e131]:
                - link "New Arrivals" [ref=e132] [cursor=pointer]:
                  - /url: /new-arrivals
              - listitem [ref=e133]:
                - link "About Us" [ref=e134] [cursor=pointer]:
                  - /url: /about-us
          - generic [ref=e135]:
            - heading "Support" [level=4] [ref=e136]
            - list [ref=e137]:
              - listitem [ref=e138]:
                - link "FAQs" [ref=e139] [cursor=pointer]:
                  - /url: /faq
              - listitem [ref=e140]:
                - link "Shipping Policy" [ref=e141] [cursor=pointer]:
                  - /url: /shipping-policy
              - listitem [ref=e142]:
                - link "Returns & Exchanges" [ref=e143] [cursor=pointer]:
                  - /url: /returns-policy
              - listitem [ref=e144]:
                - link "Contact Us" [ref=e145] [cursor=pointer]:
                  - /url: /contact-us
              - listitem [ref=e146]:
                - link "Privacy Policy" [ref=e147] [cursor=pointer]:
                  - /url: /privacy-policy
          - generic [ref=e148]:
            - heading "For Artists" [level=4] [ref=e149]
            - list [ref=e150]:
              - listitem [ref=e151]:
                - link "Sell on Artyssn" [ref=e152] [cursor=pointer]:
                  - /url: /artist/sell
        - paragraph [ref=e154]: © 2026 Artyssn. All rights reserved.
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test('test', async ({ page }) => {
  4  |   await page.goto('https://artyssn.vercel.app/');
  5  |   await page.getByRole('button').nth(1).click();
  6  |   await page.getByRole('link', { name: 'Login / Sign Up' }).click();
  7  |   await page.getByRole('textbox', { name: 'Email Address' }).click();
  8  |   await page.getByRole('textbox', { name: 'Email Address' }).fill('test@customer.com');
  9  |   await page.getByRole('textbox', { name: 'Password' }).click();
  10 |   await page.getByRole('textbox', { name: 'Password' }).fill('password1234');
  11 |   await page.getByRole('button', { name: 'Sign In' }).click();
  12 |   await page.getByRole('link', { name: 'Artists', exact: true }).click();
  13 |   await page.getByRole('link', { name: 'View Shop' }).first().click();
  14 |   await page.getByRole('link', { name: 'View' }).first().click();
  15 |   await page.getByRole('button', { name: 'Buy Now' }).click();
  16 |   await page.getByRole('textbox', { name: 'Full Name' }).click();
  17 |   await page.getByRole('textbox', { name: 'Full Name' }).fill('test customer');
  18 |   await page.getByRole('textbox', { name: 'Address' }).click();
  19 |   await page.getByRole('textbox', { name: 'Address' }).fill('2 Longwood Drive');
  20 |   await page.getByRole('textbox', { name: 'Address' }).press('Tab');
  21 |   await page.getByRole('textbox', { name: 'City' }).fill('Andover');
  22 |   await page.getByRole('textbox', { name: 'City' }).press('Tab');
  23 |   await page.getByRole('combobox', { name: 'State' }).click();
  24 |   await page.getByText('Massachusetts').click();
  25 |   await page.getByRole('textbox', { name: 'ZIP Code' }).click();
  26 |   await page.getByRole('textbox', { name: 'ZIP Code' }).fill('01810');
> 27 |   await page.getByRole('button', { name: 'Proceed to Payment' }).click();
     |                                                                  ^ Error: locator.click: Test timeout of 30000ms exceeded.
  28 |   await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  29 |   await page.getByRole('button', { name: 'Back to Cart' }).click();
  30 |   await page.getByRole('button', { name: '1' }).click();
  31 |   await page.getByRole('button', { name: 'Checkout' }).click();
  32 |   await page.getByRole('textbox', { name: 'Full Name' }).click();
  33 |   await page.getByRole('textbox', { name: 'Full Name' }).fill('test customer');
  34 |   await page.getByRole('textbox', { name: 'Address' }).click();
  35 |   await page.getByRole('textbox', { name: 'Address' }).fill('2 Longwood Drive');
  36 |   await page.getByRole('textbox', { name: 'Address' }).press('Tab');
  37 |   await page.getByRole('textbox', { name: 'City' }).fill('Andover');
  38 |   await page.getByRole('textbox', { name: 'City' }).press('Tab');
  39 |   await page.getByRole('combobox', { name: 'State' }).click();
  40 |   await page.getByText('Massachusetts').click();
  41 |   await page.getByRole('textbox', { name: 'ZIP Code' }).click();
  42 |   await page.getByRole('textbox', { name: 'ZIP Code' }).fill('01810');
  43 |   await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  44 |   await page.getByRole('button', { name: 'Proceed to Payment' }).click();
  45 |   await page
  46 |     .frameLocator('iframe[title="Secure card number input frame"]')
  47 |     .getByPlaceholder('Card number')
  48 |     .fill('4242424242424242');
  49 |   await page
  50 |     .frameLocator('iframe[title="Secure expiration date input frame"]')
  51 |     .getByPlaceholder('MM / YY')
  52 |     .fill('12/34');
  53 |   await page
  54 |     .frameLocator('iframe[title="Secure CVC input frame"]')
  55 |     .getByPlaceholder('CVC')
  56 |     .fill('123');
  57 |   await page.getByRole('button', { name: 'Complete Order' }).click();
  58 |   await page.getByRole('button', { name: 'View My Orders' }).click();
  59 | });
```