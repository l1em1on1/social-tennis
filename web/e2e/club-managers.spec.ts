import { pageErrorWords } from "@/words/page-errors";
import { manageWords } from "@/words/manage";
import { expect, test } from "./support/chromatic";
import { club, clubManager, clubPlayer, unstartedLeague } from "./support/scenarios";

test.use({ disableAutoSnapshot: true });

test("a manager of one Club can't open another Club's League, whether or not they can see it", async ({ page }) => {
  // A Club of their own to manage, and a League in the suite's Club.
  const own = await club("Zz Elsewhere Tennis Club");
  const elsie = await clubManager(own.id);
  const league = await unstartedLeague({ name: "Other Club's League", players: [] });
  await elsie.signIn(page);

  // Manage is theirs, with their Club alone.
  await page.goto("/manage");
  await expect(page.getByRole("heading", { name: own.name, level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: manageWords.link })).toHaveCount(1);

  // A stranger to that Club: the League isn't there (the API answers 404).
  await page.goto(league.managePage);
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();

  // In that Club as a Player, they can see it but not run it (403): the page says the same.
  await clubPlayer(league.manager, "Elsie Where", elsie.email);
  for (const path of [league.managePage, league.startPage, league.closePage]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: pageErrorWords.missing }), path).toBeVisible();
  }
});
