import { defineConfig, devices } from "@playwright/test";
import { loadEnv } from "vite";

// Playwright doesn't load .env files on its own — reuse Vite's loader
// (already a dependency, same one the app itself uses) so TEST_CUSTOMER_PASSWORD
// and friends work from the same .env/.env.local a `npm run dev` session
// already reads, instead of needing a second env-loading story.
Object.assign(process.env, loadEnv("development", process.cwd(), ""));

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
