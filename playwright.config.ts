import { defineConfig, devices } from "@playwright/test";

// Defaults to testing the live Vercel deployment, since that's what's
// actually being tested day-to-day. Set TEST_TARGET=local to spin up and
// test the local dev server instead (e.g. npx cross-env TEST_TARGET=local
// npx playwright test).
const isLocal = process.env.TEST_TARGET === "local";
const baseURL = isLocal
  ? "http://localhost:5173"
  : (process.env.VERCEL_URL ?? "https://artyssn.vercel.app");

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // Only launch a local dev server when explicitly testing locally —
  // testing the Vercel deployment shouldn't spin anything up.
  ...(isLocal
    ? {
        webServer: {
          command: "npm run dev",
          url: "http://localhost:5173",
          reuseExistingServer: true,
          timeout: 120000,
        },
      }
    : {}),
});
