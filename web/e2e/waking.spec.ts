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

const thePage = (page: Page) => page.getByRole("heading", { level: 1, name: "Privacy notice" });
const warmingUp = (page: Page) => page.getByRole("status").filter({ hasText: "Just warming up." });

test("a page opened while the app can't be reached waits, then opens by itself", async ({ page, context }) => {
  await visit(page);
  await context.setOffline(true);
  await page.goto("/privacy");
  await expect(warmingUp(page)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await context.setOffline(false);
  await expect(thePage(page)).toBeVisible();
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
  await expect(thePage(page)).toBeVisible();
});

test("a page that stays slow once the app is awake still opens", async ({ page, context }) => {
  await visit(page);
  let opened = 0;
  await context.route(/\/privacy$/, async (route) => {
    opened++;
    if (opened === 1) return;
    // Longer than the worker waits before it shows the waiting page.
    await new Promise((resolve) => setTimeout(resolve, 8_000));
    await route.continue();
  });
  await page.goto("/privacy");
  await expect(thePage(page)).toBeVisible({ timeout: 15_000 });
  expect(opened).toBe(2);
});

test("a page the ingress answers for, as the app isn't up, is asked for once more, then shown as it is", async ({ page, context }) => {
  await visit(page);
  let opened = 0;
  await context.route(/\/privacy$/, async (route) => {
    opened++;
    await route.fulfill({ status: 503, contentType: "text/html", body: "<p>Not up</p>" });
  });
  await page.goto("/privacy");
  await expect(page.getByText("Not up")).toBeVisible();
  expect(opened).toBe(2);
});
