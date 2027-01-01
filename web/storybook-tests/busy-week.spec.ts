import { expect, test, type Locator, type Page } from "@playwright/test";
import { pickWords } from "../src/words/controls";
import { courtName } from "../src/words/courts";
import { drawFillWords, socialDrawWords } from "../src/words/social-draw";
import { weekStatsWords } from "../src/words/social-week-stats";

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

test("a round stays open when its last score comes in", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "last-score-comes-in");
  await expect(fold(page, 4)).toHaveCount(0);
  await page.getByRole("button", { name: "Another score comes in" }).click();
  await expect(fold(page, 4)).toHaveAttribute("aria-expanded", "true");
  await expect(courts(page, 4)).toBeVisible();
});

test("hiding a round lets go of a name picked in it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "for-managers");
  await fold(page, 1).click();
  const name = courts(page, 1).getByRole("button", { name: /^Alex Morgan, round 1/ });
  await name.click();
  await expect(name).toHaveAttribute("aria-pressed", "true");
  await fold(page, 1).press("Enter");
  await expect(page.getByRole("button", { name: pickWords.cancel })).toHaveCount(0);
  await expect(fold(page, 1)).toBeFocused();
  await fold(page, 1).press("Enter");
  await expect(name).toHaveAttribute("aria-pressed", "false");
});

test("a round's score buttons are in line, whatever the names above them take", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await open(page, "for-managers");
  const buttons = courts(page, 4).getByRole("button", { name: /^Score/ });
  await expect(buttons).toHaveCount(6);
  const bottoms = await buttons.evaluateAll((all) => all.map((button) => Math.round(button.getBoundingClientRect().bottom)));
  expect(new Set(bottoms).size).toBe(1);
});

test("with every round scored, the last stays open", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "every-round-scored");
  await expect(courts(page, 5)).toBeHidden();
  await expect(courts(page, 6)).toBeVisible();
  await expect(fold(page, 6)).toHaveCount(0);
});

test("filling an empty place in an open round takes focus there, with the first round folded", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "one-place-empty");
  const place = (name: string): Locator =>
    page.getByRole("button", { name: socialDrawWords.place({ name, round: 4, court: courtName(1) }), exact: true });
  await place(socialDrawWords.emptyHint(drawFillWords.tap)).press("Enter");
  await page.getByRole("button", { name: socialDrawWords.waitingName("Vera Lund") }).press("Enter");
  await expect(place("Vera Lund")).toBeFocused();
});

test("a manager's phone shows every round", async ({ page }) => {
  await open(page, "for-managers");
  for (const round of [1, 2, 3, 4, 5, 6]) await expect(courts(page, round)).toBeVisible();
  await expect(fold(page, 1)).toBeHidden();
});

test("a phone's stats never break a name inside a word", async ({ page }) => {
  await open(page, "for-members");
  const names = page.getByRole("table", { name: weekStatsWords.title }).getByRole("rowheader");
  await expect(names).toHaveCount(24);
  await page.evaluate(() => document.fonts.ready);
  const broken = await names.evaluateAll((headers) =>
    headers.flatMap((header) => {
      const text = header.firstChild as Text;
      return [...text.data.matchAll(/[^\s-]+/g)]
        .filter((word) => {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          return range.getClientRects().length > 1;
        })
        .map(([word]) => word);
    }),
  );
  // Wider than any column a phone has room for.
  expect(broken.filter((word) => word !== "Featherstonehaugh")).toEqual([]);
});
