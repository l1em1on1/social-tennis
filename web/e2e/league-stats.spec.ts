import { expect, test } from "./support/chromatic";
import { startedLeague } from "./support/scenarios";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { leagueStatsWords as words } from "@/words/league-stats";
import { clubStatsWords } from "@/words/club-stats";

test("league stats show the players behind one match and link back to the ladder", async ({ page }) => {
  const league = await startedLeague({ name: "Summer Singles", players: ["Una Morgan", "Vic Evans"], settled: { recorded: 1 } });
  await league.players[0].signIn(page);
  await page.goto(league.ladderPage);
  await page.getByRole("link", { name: words.title }).click();
  const table = page.getByRole("table", { name: clubStatsWords.table });
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("columnheader", { name: words.record, exact: true })).toBeVisible();
  const winner = table.getByRole("row").nth(1);
  await expect(winner).toContainText("100% won");
  await expect(winner.getByRole("cell", { name: "6–0" })).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);
  expect(await table.evaluate((node) => node.scrollWidth <= node.parentElement!.clientWidth)).toBe(true);
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: words.back(league.name) }).click();
  await expect(page).toHaveURL(league.ladderPage);
});
