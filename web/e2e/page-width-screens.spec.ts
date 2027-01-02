import { navigationWords } from "@/words/navigation";
import { FIXTURE_ADMIN } from "../mock-api/fixture";
import { logIn } from "./support/auth";
import { expect, test } from "./support/chromatic";
import { adminLinks, mainNav } from "./support/nav";

// A computer's browser, with the scrollbar a page too short to scroll goes without. Playwright hides them unless told.
test.use({
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
  launchOptions: { args: ["--lang=en-GB"], env: { LANGUAGE: "en_GB" }, ignoreDefaultArgs: ["--hide-scrollbars"] },
});

test("the header and the page stay put, going between short and long pages", async ({ page }, testInfo) => {
  await logIn(page, testInfo, FIXTURE_ADMIN);
  const header = page.locator("header > div").first();
  const start = await header.boundingBox();
  // Every frame, so a shift between two pages counts too.
  await page.evaluate(() => {
    const seen = new Set<number>();
    Object.assign(window, { seen });
    const look = (): void => {
      seen.add(document.querySelector("header > div")!.getBoundingClientRect().left);
      requestAnimationFrame(look);
    };
    look();
  });

  const scrolls = new Set<boolean>();
  for (const name of [...adminLinks, navigationWords.home]) {
    await mainNav(page).getByRole("link", { name }).click();
    await expect(mainNav(page).getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    scrolls.add(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight));
  }

  expect(scrolls, "a page that scrolls, and one that doesn't").toEqual(new Set([true, false]));
  expect(await page.evaluate(() => [...(window as unknown as { seen: Set<number> }).seen])).toEqual([start!.x]);
});
