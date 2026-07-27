import { test, expect } from "@playwright/test";

// Update these with real test account credentials
const ARTIST_EMAIL = "artist@test.com";
const ARTIST_PASSWORD = "testpassword";
const CUSTOMER_EMAIL = "customer@test.com";
const CUSTOMER_PASSWORD = "testpassword";

test.describe("Authentication", () => {
  test("unauthenticated user is redirected to /auth from artist pages", async ({ page }) => {
    await page.goto("/artist/dashboard");
    await expect(page).toHaveURL(/\/auth/);
  });

  test("unauthenticated user is redirected to /auth from admin pages", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/auth/);
  });

  test("customer cannot access artist dashboard", async ({ page }) => {
    await page.goto("/auth");
    await page.fill('input[type="email"]', CUSTOMER_EMAIL);
    await page.fill('input[type="password"]', CUSTOMER_PASSWORD);
    await page.click('button[type="submit"]');
    await page.goto("/artist/dashboard");
    await expect(page).not.toHaveURL(/\/artist\/dashboard/);
  });
});

test.describe("Artist terms gate", () => {
  test("artist with current terms reaches dashboard", async ({ page }) => {
    await page.goto("/auth");
    await page.fill('input[type="email"]', ARTIST_EMAIL);
    await page.fill('input[type="password"]', ARTIST_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/artist\/dashboard/);
  });
});
