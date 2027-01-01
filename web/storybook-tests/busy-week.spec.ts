import { expect, test, type Locator, type Page } from "@playwright/test";
import { socialDrawWords } from "../src/words/social-draw";

/** A busy week's draw on a computer, which the stories' own plays never see: they run at a phone's width. */
const open = (page: Page, story: string): Promise<unknown> =>
  page.goto(`/iframe.html?id=socials-socialdrawcard-busy--${story}&viewMode=story`);

const courts = (page: Page, round: number): Locator => page.getByRole("list", { name: socialDrawWords.courts(round) });

const fold = (page: Page, round: number): Locator =>
  page.getByRole("region", { name: new RegExp(`^${socialDrawWords.round(round)}\\b`) }).getByRole("button", {
    name: new RegExp(`^(${socialDrawWords.show}|${socialDrawWords.hide})$`),
  });

test("a member sees six courts in one row", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await open(page, "for-members");

  const cards = courts(page, 1).getByRole("listitem");
  await expect(cards).toHaveCount(6);
  const tops = await cards.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  expect(await cards.evaluateAll((items) => items.every((item) => item.scrollWidth <= item.clientWidth))).toBe(true);
});

test("a manager's finished rounds start folded, and open from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "for-managers");

  await expect(courts(page, 4)).toBeVisible();
  await expect(fold(page, 4)).toHaveCount(0);
  for (const round of [1, 2, 3]) {
    await expect(courts(page, round)).toBeHidden();
    await expect(fold(page, round)).toHaveAttribute("aria-expanded", "false");
  }

  await fold(page, 2).focus();
  await page.keyboard.press("Enter");
  await expect(courts(page, 2)).toBeVisible();
  await expect(fold(page, 2)).toBeFocused();
  await expect(fold(page, 2)).toHaveAttribute("aria-expanded", "true");
  await expect(courts(page, 1)).toBeHidden();

  await page.keyboard.press("Enter");
  await expect(courts(page, 2)).toBeHidden();
});

test("a manager's phone shows every round", async ({ page }) => {
  await open(page, "for-managers");
  for (const round of [1, 2, 3, 4, 5, 6]) await expect(courts(page, round)).toBeVisible();
  await expect(fold(page, 1)).toBeHidden();
});
