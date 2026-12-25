// Runs in the real project only (playwright.config.ts), which takes no snapshots.
import type { Page, Locator } from "@playwright/test";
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

/** The heading that says the page asked for has opened. */
const thePage = (page: Page): Locator => page.getByRole("heading", { level: 1, name: "Privacy notice" });
/** The word that the app is still starting. */
const warmingUp = (page: Page): Locator => page.getByRole("status").filter({ hasText: "Just warming up." });

test("a page opened offline says so, then opens by itself once back", async ({ page, context }) => {
  await visit(page);
  await context.setOffline(true);
  // Playwright cuts the network, but leaves `navigator.onLine` as it was for a page the worker answers.
  await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { get: () => false }));
  await page.clock.install();
  await page.goto("/privacy");
  await expect(page.getByRole("status")).toHaveText("You look to be offline. We'll open this once you're back.");
  await expectNoSeriousA11yViolations(page);
  // However long that is: only an app that can't be reached is given up on.
  await page.clock.runFor("05:00");

  await context.setOffline(false);
  await expect(thePage(page)).toBeVisible();
  await expect(page).toHaveURL(/\/privacy$/);
});

test("a page that never gets through offers Try again, which opens it", async ({ page, context }) => {
  await visit(page);
  await page.clock.install();
  let up = false;
  await context.route(/\/(privacy|health)$/, (route) => (up ? route.continue() : route.abort()));
  await page.goto("/privacy");
  await expect(warmingUp(page)).toBeVisible();
  await page.clock.runFor("02:10");
  await expect(page.getByRole("status")).toHaveText("We couldn't get through. Check you're online, then tap Try again.");

  up = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(thePage(page)).toBeVisible();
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
