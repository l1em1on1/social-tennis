// Runs in the real project only (playwright.config.ts), which takes no snapshots.
import type { Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { expect, test } from "./support/chromatic";

// A browser has service workers only on https or localhost: this lets the e2e network's plain http pass. It takes the
// whole Chromium, as the headless shell the other specs run in ignores the flag.
test.use({
  channel: "chromium",
  launchOptions: { args: [`--unsafely-treat-insecure-origin-as-secure=${process.env.E2E_REAL_URL ?? "http://web-e2e:3000"}`] },
});

/** A first visit, which leaves the browser with the service worker. */
async function visit(page: Page): Promise<void> {
  await page.goto("/login");
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
}

const warmingUp = (page: Page) => page.getByRole("status").filter({ hasText: "Just warming up." });

test("a page opened while the app can't be reached waits, then opens by itself", async ({ page, context }) => {
  await visit(page);
  await context.setOffline(true);
  await page.goto("/privacy");
  await expect(warmingUp(page)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1, name: /privacy/i })).toBeVisible();
  await expect(page).toHaveURL(/\/privacy$/);
});

test("a page that takes too long to answer waits the same way", async ({ page, context }) => {
  await visit(page);
  // As when the app is still starting: the first answer never comes, nor does /health's, until it's awake.
  let awake = false;
  await context.route(/\/(privacy|health)$/, (route) => (awake ? route.continue() : undefined));
  await page.goto("/privacy");
  await expect(warmingUp(page)).toBeVisible();

  awake = true;
  await page.getByRole("status").evaluate(() => location.reload());
  await expect(page.getByRole("heading", { level: 1, name: /privacy/i })).toBeVisible();
});
