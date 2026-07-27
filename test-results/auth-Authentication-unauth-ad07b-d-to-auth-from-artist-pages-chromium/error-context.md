# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> Authentication >> unauthenticated user is redirected to /auth from artist pages
- Location: tests\auth.spec.ts:10:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/artist/dashboard
Call log:
  - navigating to "http://localhost:5173/artist/dashboard", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | // Update these with real test account credentials
  4  | const ARTIST_EMAIL = "artist@test.com";
  5  | const ARTIST_PASSWORD = "testpassword";
  6  | const CUSTOMER_EMAIL = "customer@test.com";
  7  | const CUSTOMER_PASSWORD = "testpassword";
  8  | 
  9  | test.describe("Authentication", () => {
  10 |   test("unauthenticated user is redirected to /auth from artist pages", async ({ page }) => {
> 11 |     await page.goto("/artist/dashboard");
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/artist/dashboard
  12 |     await expect(page).toHaveURL(/\/auth/);
  13 |   });
  14 | 
  15 |   test("unauthenticated user is redirected to /auth from admin pages", async ({ page }) => {
  16 |     await page.goto("/admin");
  17 |     await expect(page).toHaveURL(/\/auth/);
  18 |   });
  19 | 
  20 |   test("customer cannot access artist dashboard", async ({ page }) => {
  21 |     await page.goto("/auth");
  22 |     await page.fill('input[type="email"]', CUSTOMER_EMAIL);
  23 |     await page.fill('input[type="password"]', CUSTOMER_PASSWORD);
  24 |     await page.click('button[type="submit"]');
  25 |     await page.goto("/artist/dashboard");
  26 |     await expect(page).not.toHaveURL(/\/artist\/dashboard/);
  27 |   });
  28 | });
  29 | 
  30 | test.describe("Artist terms gate", () => {
  31 |   test("artist with current terms reaches dashboard", async ({ page }) => {
  32 |     await page.goto("/auth");
  33 |     await page.fill('input[type="email"]', ARTIST_EMAIL);
  34 |     await page.fill('input[type="password"]', ARTIST_PASSWORD);
  35 |     await page.click('button[type="submit"]');
  36 |     await expect(page).toHaveURL(/\/artist\/dashboard/);
  37 |   });
  38 | });
  39 | 
```