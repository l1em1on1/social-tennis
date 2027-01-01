import { defineConfig } from "@playwright/test";

/**
 * Storybook's checks (storybook-tests/): the accessibility of every story of
 * the built Storybook, in light and dark (ADR-0009), drags on the Social
 * list's story, and layouts. At a phone's width, unless a test sets a
 * computer's. Runs in the `storybook` compose service, after
 * `npm run build-storybook`:
 *
 *   docker compose --profile storybook run --rm --no-deps storybook npm run test-storybook
 *
 * A config of its own, not a project of playwright.config.ts: that one needs
 * the e2e stack up, and this one needs no app at all.
 */
const port = 6007;

export default defineConfig({
  testDir: "./storybook-tests",
  outputDir: "test-results/storybook",
  fullyParallel: true,
  // Every core in CI, where this run is the longest step: it only loads static files, so nothing else on the
  // runner needs one. Elsewhere Playwright's default, half of them (Playwright docs, `testConfig.workers`).
  workers: process.env.CI ? "100%" : undefined,
  forbidOnly: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 360, height: 780 },
    // British, as the Club is. `locale` sets the page's language and dates, but a
    // native date or time box follows the browser's own language: hence the flag.
    locale: "en-GB",
    timezoneId: "Europe/London",
    launchOptions: { args: ["--lang=en-GB"], env: { LANGUAGE: "en_GB" } },
  },
  webServer: {
    // Serves the build as it is (Vite docs, `vite preview`).
    command: `npx vite preview --outDir storybook-static --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/iframe.html`,
    reuseExistingServer: false,
  },
});
