import { defineConfig } from "@playwright/test";

/**
 * Takes the screenshots of the how-to guides (docs/ui/guide): one story
 * told by the real app and API, over an empty database. Not a test of the app,
 * and not run in CI. How to run it is in docs/ui/README.md.
 *
 * A config of its own: playwright.config.ts's global set-up makes the suite's
 * Club, and the story needs an empty database.
 */
export default defineConfig({
  testDir: "./e2e/guide",
  testMatch: /\.guide\.ts$/,
  outputDir: "/tmp/guide-results",
  forbidOnly: true,
  reporter: [["list"]],
  timeout: 300_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_REAL_URL ?? "http://web-e2e:3000",
    // A step that can't happen fails in seconds, not at the story's own long timeout.
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    viewport: { width: 390, height: 780 },
    // Sharp on a phone, and on a projector.
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
    locale: "en-GB",
    timezoneId: "Europe/London",
    // Date boxes follow the browser's own language, not the page's locale.
    launchOptions: { args: ["--lang=en-GB"], env: { LANGUAGE: "en_GB" } },
  },
});
