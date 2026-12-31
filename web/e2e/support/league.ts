import { leagueSetupWords, type STANDINGS_MODES } from "@/words/league-setup";
import { clubEventWords } from "@/words/club-events";
import { manageWords } from "@/words/manage";
import { expect, type Page } from "@playwright/test";

/** For an email nobody has signed in with yet. */
export async function addClubPlayer(manager: Page, name: string, email: string): Promise<void> {
  await manager.goto("/manage");
  await manager.getByLabel(manageWords.name).fill(name);
  await manager.getByLabel(manageWords.email).fill(email);
  await manager.getByRole("button", { name: manageWords.add, exact: true }).click();
  await expect(manager.getByRole("status")).toContainText(name);
}

/**
 * For the tests about creating one. A test that only needs a League asks
 * scenarios.ts for it (ADR-0009).
 *
 * A League a test starts should keep its Stage 1 deadline far off: once it
 * passes, the ladder shows the "held up" banner, and the page would change with
 * the real date. `datesFor("under way")` (scenarios.ts) gives such dates.
 */
export async function createLeague(
  manager: Page,
  name: string,
  type?: string,
  {
    starts = "2026-12-01",
    ends = "2027-03-31",
    stageMonths,
    standings,
  }: { starts?: string; ends?: string; stageMonths?: number; standings?: (typeof STANDINGS_MODES)[number]["label"] } = {},
): Promise<void> {
  await manager.goto("/manage");
  await manager.getByRole("link", { name: clubEventWords.newLeague }).click();
  await expect(manager.getByRole("heading", { name: clubEventWords.newLeague, level: 1 })).toBeVisible();
  await manager.getByLabel(leagueSetupWords.name, { exact: true }).fill(name);
  await manager.getByLabel(leagueSetupWords.starts).fill(starts);
  await manager.getByLabel(leagueSetupWords.ends).fill(ends);
  if (stageMonths) await manager.getByLabel(leagueSetupWords.stageLength, { exact: true }).fill(String(stageMonths));
  if (type) await manager.getByLabel(leagueSetupWords.type).selectOption(type);
  if (standings) await manager.getByRole("group", { name: leagueSetupWords.standings }).getByText(standings).click();
  await manager.getByRole("button", { name: leagueSetupWords.create }).click();
  await expect(manager.getByRole("heading", { name, level: 1 })).toBeVisible();
}
