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
  - waiting for getByRole('link', { name: 'wood maple' }).first()
    - locator resolved to <a href="/product/b6a550bc-313e-404b-88ed-673f603a9c83">…</a>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <div class="pointer-events-auto flex gap-2">…</div> from <div class="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">…</div> subtree intercepts pointer events
    - retrying click action
    - waiting 20ms
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <div class="pointer-events-auto flex gap-2">…</div> from <div class="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">…</div> subtree intercepts pointer events
  2 × retrying click action
      - waiting 100ms
      - waiting for element to be visible, enabled and stable
      - element is not stable
  47 × retrying click action
       - waiting 500ms
       - waiting for element to be visible, enabled and stable
       - element is visible, enabled and stable
       - scrolling into view if needed
       - done scrolling
       - <div class="pointer-events-auto flex gap-2">…</div> from <div class="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">…</div> subtree intercepts pointer events
  - retrying click action
    - waiting 500ms
    - waiting for element to be visible, enabled and stable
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
          - button [ref=e16] [cursor=pointer]
    - main [ref=e17]:
      - generic [ref=e18]:
        - img "My cool store" [ref=e19]
        - generic [ref=e23]:
          - heading "My cool store" [level=1] [ref=e24]
          - link "Test Artist" [ref=e25] [cursor=pointer]:
            - /url: /artists/1d195bb5-d679-4334-88c3-891ae9147570
      - generic [ref=e27]:
        - heading "Featured items" [level=2] [ref=e29]
        - generic [ref=e30]:
          - generic [ref=e31]:
            - generic [ref=e32]:
              - link [ref=e33] [cursor=pointer]:
                - /url: /product/b6a550bc-313e-404b-88ed-673f603a9c83
                - img "wood maple" [ref=e34]
              - generic [ref=e35]:
                - button [ref=e36] [cursor=pointer]
                - button "Save to wishlist" [ref=e37] [cursor=pointer]
            - generic [ref=e38]:
              - heading [level=3] [ref=e39]:
                - link "wood maple" [ref=e40] [cursor=pointer]:
                  - /url: /product/b6a550bc-313e-404b-88ed-673f603a9c83
              - generic [ref=e41]:
                - generic [ref=e42]: $100.00
                - link "View" [ref=e43] [cursor=pointer]:
                  - /url: /product/b6a550bc-313e-404b-88ed-673f603a9c83
          - generic [ref=e44]:
            - generic [ref=e45]:
              - link [ref=e46] [cursor=pointer]:
                - /url: /product/b0588311-9509-479e-9007-7d10c92aedaf
                - img "Hand-thrown ceramic vessel — blue-green glaze, coastal inspired" [ref=e47]
              - generic [ref=e48]:
                - button [ref=e49] [cursor=pointer]
                - button "Save to wishlist" [ref=e50] [cursor=pointer]
            - generic [ref=e51]:
              - heading [level=3] [ref=e52]:
                - link "Hand-thrown ceramic vessel — blue-green glaze, coastal inspired" [ref=e53] [cursor=pointer]:
                  - /url: /product/b0588311-9509-479e-9007-7d10c92aedaf
              - generic [ref=e54]:
                - generic [ref=e55]: $10.00
                - link "View" [ref=e56] [cursor=pointer]:
                  - /url: /product/b0588311-9509-479e-9007-7d10c92aedaf
          - generic [ref=e57]:
            - generic [ref=e58]:
              - link [ref=e59] [cursor=pointer]:
                - /url: /product/2848fe16-ae94-4a1c-87bc-a10861776c48
                - img "Hand-turned wooden bowl — warm honey oak with natural grain" [ref=e60]
              - generic [ref=e61]:
                - button [ref=e62] [cursor=pointer]
                - button "Save to wishlist" [ref=e63] [cursor=pointer]
            - generic [ref=e64]:
              - heading [level=3] [ref=e65]:
                - link "Hand-turned wooden bowl — warm honey oak with natural grain" [ref=e66] [cursor=pointer]:
                  - /url: /product/2848fe16-ae94-4a1c-87bc-a10861776c48
              - generic [ref=e67]:
                - generic [ref=e68]: $8.00
                - link "View" [ref=e69] [cursor=pointer]:
                  - /url: /product/2848fe16-ae94-4a1c-87bc-a10861776c48
          - generic [ref=e70]:
            - generic [ref=e71]:
              - link [ref=e72] [cursor=pointer]:
                - /url: /product/acb84b96-6c2b-444d-b680-cd55ec8b754d
                - img "another wood bowl" [ref=e73]
              - generic [ref=e74]:
                - button [ref=e75] [cursor=pointer]
                - button "Save to wishlist" [ref=e76] [cursor=pointer]
            - generic [ref=e77]:
              - heading [level=3] [ref=e78]:
                - link "another wood bowl" [ref=e79] [cursor=pointer]:
                  - /url: /product/acb84b96-6c2b-444d-b680-cd55ec8b754d
              - generic [ref=e80]:
                - generic [ref=e81]: $200.00
                - link "View" [ref=e82] [cursor=pointer]:
                  - /url: /product/acb84b96-6c2b-444d-b680-cd55ec8b754d
          - generic [ref=e83]:
            - generic [ref=e84]:
              - link [ref=e85] [cursor=pointer]:
                - /url: /product/a891cd6a-aa57-44a9-898c-b47b4ebb33f6
                - img "wood bowl" [ref=e86]
              - generic [ref=e87]:
                - button [ref=e88] [cursor=pointer]
                - button "Save to wishlist" [ref=e89] [cursor=pointer]
            - generic [ref=e90]:
              - heading [level=3] [ref=e91]:
                - link "wood bowl" [ref=e92] [cursor=pointer]:
                  - /url: /product/a891cd6a-aa57-44a9-898c-b47b4ebb33f6
              - generic [ref=e93]:
                - generic [ref=e94]: $999.00
                - link "View" [ref=e95] [cursor=pointer]:
                  - /url: /product/a891cd6a-aa57-44a9-898c-b47b4ebb33f6
      - generic [ref=e97]:
        - generic [ref=e98]:
          - heading "All Items" [level=2] [ref=e99]
          - generic [ref=e101]: 5 listings
        - generic [ref=e102]:
          - generic [ref=e103]:
            - generic [ref=e104]:
              - link [ref=e105] [cursor=pointer]:
                - /url: /product/b0588311-9509-479e-9007-7d10c92aedaf
                - img "Hand-thrown ceramic vessel — blue-green glaze, coastal inspired" [ref=e106]
              - generic [ref=e107]:
                - button [ref=e108] [cursor=pointer]
                - button "Save to wishlist" [ref=e109] [cursor=pointer]
            - generic [ref=e110]:
              - heading [level=3] [ref=e111]:
                - link "Hand-thrown ceramic vessel — blue-green glaze, coastal inspired" [ref=e112] [cursor=pointer]:
                  - /url: /product/b0588311-9509-479e-9007-7d10c92aedaf
              - generic [ref=e113]:
                - generic [ref=e114]: $10.00
                - link "View" [ref=e115] [cursor=pointer]:
                  - /url: /product/b0588311-9509-479e-9007-7d10c92aedaf
          - generic [ref=e116]:
            - generic [ref=e117]:
              - link [ref=e118] [cursor=pointer]:
                - /url: /product/2848fe16-ae94-4a1c-87bc-a10861776c48
                - img "Hand-turned wooden bowl — warm honey oak with natural grain" [ref=e119]
              - generic [ref=e120]:
                - button [ref=e121] [cursor=pointer]
                - button "Save to wishlist" [ref=e122] [cursor=pointer]
            - generic [ref=e123]:
              - heading [level=3] [ref=e124]:
                - link "Hand-turned wooden bowl — warm honey oak with natural grain" [ref=e125] [cursor=pointer]:
                  - /url: /product/2848fe16-ae94-4a1c-87bc-a10861776c48
              - generic [ref=e126]:
                - generic [ref=e127]: $8.00
                - link "View" [ref=e128] [cursor=pointer]:
                  - /url: /product/2848fe16-ae94-4a1c-87bc-a10861776c48
          - generic [ref=e129]:
            - generic [ref=e130]:
              - link [ref=e131] [cursor=pointer]:
                - /url: /product/acb84b96-6c2b-444d-b680-cd55ec8b754d
                - img "another wood bowl" [ref=e132]
              - generic [ref=e133]:
                - button [ref=e134] [cursor=pointer]
                - button "Save to wishlist" [ref=e135] [cursor=pointer]
            - generic [ref=e136]:
              - heading [level=3] [ref=e137]:
                - link "another wood bowl" [ref=e138] [cursor=pointer]:
                  - /url: /product/acb84b96-6c2b-444d-b680-cd55ec8b754d
              - generic [ref=e139]:
                - generic [ref=e140]: $200.00
                - link "View" [ref=e141] [cursor=pointer]:
                  - /url: /product/acb84b96-6c2b-444d-b680-cd55ec8b754d
          - generic [ref=e142]:
            - generic [ref=e143]:
              - link [ref=e144] [cursor=pointer]:
                - /url: /product/b6a550bc-313e-404b-88ed-673f603a9c83
                - img "wood maple" [ref=e145]
              - generic [ref=e146]:
                - button [ref=e147] [cursor=pointer]
                - button "Save to wishlist" [ref=e148] [cursor=pointer]
            - generic [ref=e149]:
              - heading [level=3] [ref=e150]:
                - link "wood maple" [ref=e151] [cursor=pointer]:
                  - /url: /product/b6a550bc-313e-404b-88ed-673f603a9c83
              - generic [ref=e152]:
                - generic [ref=e153]: $100.00
                - link "View" [ref=e154] [cursor=pointer]:
                  - /url: /product/b6a550bc-313e-404b-88ed-673f603a9c83
          - generic [ref=e155]:
            - generic [ref=e156]:
              - link [ref=e157] [cursor=pointer]:
                - /url: /product/a891cd6a-aa57-44a9-898c-b47b4ebb33f6
                - img "wood bowl" [ref=e158]
              - generic [ref=e159]:
                - button [ref=e160] [cursor=pointer]
                - button "Save to wishlist" [ref=e161] [cursor=pointer]
            - generic [ref=e162]:
              - heading [level=3] [ref=e163]:
                - link "wood bowl" [ref=e164] [cursor=pointer]:
                  - /url: /product/a891cd6a-aa57-44a9-898c-b47b4ebb33f6
              - generic [ref=e165]:
                - generic [ref=e166]: $999.00
                - link "View" [ref=e167] [cursor=pointer]:
                  - /url: /product/a891cd6a-aa57-44a9-898c-b47b4ebb33f6
    - contentinfo [ref=e168]:
      - generic [ref=e169]:
        - generic [ref=e170]:
          - generic [ref=e171]:
            - generic [ref=e172]:
              - img "Artyssn" [ref=e173]
              - heading "Artyssn" [level=3] [ref=e174]
            - paragraph [ref=e175]: A marketplace for independent artists and the people who value what they make.
            - link [ref=e177] [cursor=pointer]:
              - /url: https://instagram.com/artyssnmarket
          - generic [ref=e181]:
            - heading "Quick Links" [level=4] [ref=e182]
            - list [ref=e183]:
              - listitem [ref=e184]:
                - link "Home" [ref=e185] [cursor=pointer]:
                  - /url: /
              - listitem [ref=e186]:
                - link "Browse Categories" [ref=e187] [cursor=pointer]:
                  - /url: /categories
              - listitem [ref=e188]:
                - link "Featured Artists" [ref=e189] [cursor=pointer]:
                  - /url: /artists
              - listitem [ref=e190]:
                - link "New Arrivals" [ref=e191] [cursor=pointer]:
                  - /url: /new-arrivals
              - listitem [ref=e192]:
                - link "About Us" [ref=e193] [cursor=pointer]:
                  - /url: /about-us
          - generic [ref=e194]:
            - heading "Support" [level=4] [ref=e195]
            - list [ref=e196]:
              - listitem [ref=e197]:
                - link "FAQs" [ref=e198] [cursor=pointer]:
                  - /url: /faq
              - listitem [ref=e199]:
                - link "Shipping Policy" [ref=e200] [cursor=pointer]:
                  - /url: /shipping-policy
              - listitem [ref=e201]:
                - link "Returns & Exchanges" [ref=e202] [cursor=pointer]:
                  - /url: /returns-policy
              - listitem [ref=e203]:
                - link "Contact Us" [ref=e204] [cursor=pointer]:
                  - /url: /contact-us
              - listitem [ref=e205]:
                - link "Privacy Policy" [ref=e206] [cursor=pointer]:
                  - /url: /privacy-policy
          - generic [ref=e207]:
            - heading "For Artists" [level=4] [ref=e208]
            - list [ref=e209]:
              - listitem [ref=e210]:
                - link "Sell on Artyssn" [ref=e211] [cursor=pointer]:
                  - /url: /artist/sell
        - paragraph [ref=e213]: © 2026 Artyssn. All rights reserved.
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
> 14 |   await page.getByRole('link', { name: 'wood maple' }).first().click();
     |                                                                ^ Error: locator.click: Test timeout of 30000ms exceeded.
  15 |   await page.goto('https://artyssn.vercel.app/product/b6a550bc-313e-404b-88ed-673f603a9c83');
  16 |   await page.getByRole('button', { name: 'Add to Cart' }).click();
  17 |   await page.getByRole('button', { name: '1' }).click();
  18 |   await page.getByRole('button', { name: 'Checkout' }).click();
  19 |   await page.getByRole('textbox', { name: 'Full Name' }).click();
  20 |   await page.getByRole('textbox', { name: 'Full Name' }).fill('test artist');
  21 |   await page.getByRole('textbox', { name: 'Full Name' }).click();
  22 |   await page.getByRole('textbox', { name: 'Address' }).click();
  23 |   await page.getByRole('textbox', { name: 'Address' }).click();
  24 |   await page.getByRole('textbox', { name: 'Address' }).fill('2 Longwood Drive');
  25 |   await page.getByRole('textbox', { name: 'Address' }).press('Tab');
  26 |   await page.getByRole('textbox', { name: 'City' }).fill('Andover');
  27 |   await page.getByRole('textbox', { name: 'City' }).press('Tab');
  28 |   await page.getByRole('combobox', { name: 'State' }).click();
  29 |   await page.getByText('Massachusetts').click();
  30 |   await page.getByRole('textbox', { name: 'ZIP Code' }).click();
  31 |   await page.getByRole('textbox', { name: 'ZIP Code' }).fill('01810');
  32 |   await page.getByRole('button', { name: 'Proceed to Payment' }).click();
  33 |   await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  34 |   const stripeFrame = page.frameLocator('iframe[name^="__privateStripeFrame"]');
  35 |   await stripeFrame.getByRole('textbox', { name: 'Card number' }).click();
  36 |   await stripeFrame.getByRole('textbox', { name: 'Card number' }).fill('4242 4242 4242 4242');
  37 |   await stripeFrame.getByRole('textbox', { name: 'Expiration date MM / YY' }).click();
  38 |   await stripeFrame.getByRole('textbox', { name: 'Expiration date MM / YY' }).fill('09 / 26');
  39 |   await stripeFrame.getByRole('textbox', { name: 'Security code' }).click();
  40 |   await stripeFrame.getByRole('textbox', { name: 'Security code' }).fill('111');
  41 |   await stripeFrame.getByRole('textbox', { name: 'ZIP code' }).click();
  42 |   await stripeFrame.getByRole('textbox', { name: 'ZIP code' }).fill('01810');
  43 |   await page.goto('https://artyssn.vercel.app/account/orders');
  44 |   await expect(page).toHaveURL(/\/account\/orders$/);
  45 | });
```