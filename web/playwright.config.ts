import type { ChromaticConfig } from "@chromatic-com/playwright";
import { defineConfig } from "@playwright/test";

/**
 * Frontend E2E seam (ADR-0009). Runs inside the `e2e` compose service against
 * the production build of the web app, in two projects; only its API_URL differs (ADR-0009):
 *
 *   mock — web-mock, with the mock API (mock-api/) behind it: fixed data, read
 *          only. It runs the screens' specs, which only look.
 *   real — web-e2e, the real api over the real Postgres. It runs every other
 *          spec: what the app does is tested here.
 *
 * A third project needs neither, nor a browser:
 *
 *   logic — e2e/logic/: what src/lib's pure functions return, called directly.
 *           Its specs import `test` from @playwright/test, not Chromatic's,
 *           which opens a page. On its own it runs without the stack:
 *           `docker compose --profile e2e run --rm --no-deps e2e npx playwright test --project=logic`.
 *
 * Visual review (ADR-0009): specs import `test` and `expect` from
 * e2e/support/chromatic.ts, which wraps @chromatic-com/playwright's and keeps
 * the bottom nav off a long page's content. It writes a DOM archive of the
 * final page of each test marked PICTURED to test-results/chromatic-archives;
 * `npx chromatic --playwright` uploads them. Only the mock project archives: its data is
 * fixed, while the real project's Users and timestamps differ every run.
 * Phones first: a 360px-wide touch viewport, the narrowest the shell supports.
 */
const mockUrl = process.env.E2E_MOCK_URL ?? "http://web-mock:3000";

/** The specs that only look at the fixed data: the mock project's, and Chromatic's. */
const SCREENS = /(screens|manager-pages)\.spec\.ts$/;
const realUrl = process.env.E2E_REAL_URL ?? "http://web-e2e:3000";

/** The specs that call src/lib's functions directly: the logic project's. */
const LOGIC = /[\\/]logic[\\/].*\.spec\.ts$/;

export default defineConfig<ChromaticConfig>({
  testDir: "./e2e",
  globalSetup: "./e2e/support/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // The retry tells a flaky test from a broken one. Either fails the run.
  failOnFlakyTests: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
    trace: "retain-on-failure",
    // British, as the Club is. `locale` sets the page's language and dates, but a
    // native date or time box follows the browser's own language: hence the flag.
    // Chromatic draws the snapshots in its own browsers, which no flag reaches (its
    // `locale` mode is the same emulation), so a date box there reads MM/DD/YYYY.
    locale: "en-GB",
    timezoneId: "Europe/London",
    launchOptions: { args: ["--lang=en-GB"], env: { LANGUAGE: "en_GB" } },
  },
  projects: [
    { name: "mock", testMatch: SCREENS, use: { browserName: "chromium", baseURL: mockUrl } },
    {
      name: "real",
      testIgnore: [SCREENS, LOGIC],
      // Own output dir: Chromatic writes one `<test title>.stories.json` per
      // test under <outputDir>/chromatic-archives, so a shared dir lets this
      // project's empty lists overwrite the mock project's snapshots.
      outputDir: "test-results/real",
      // Only the mock project is snapshotted. A spec's `test.use({ disableAutoSnapshot })` overrides this, so a spec
      // that sets it says `true`, never a computed value.
      use: { browserName: "chromium", baseURL: realUrl, disableAutoSnapshot: true },
    },
    { name: "logic", testMatch: LOGIC, outputDir: "test-results/logic" },
  ],
});
