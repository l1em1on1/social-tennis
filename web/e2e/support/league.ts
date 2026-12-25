import { expect, type Page } from "@playwright/test";

/** On Manage: adds a Player to the Club it opens at, for an email nobody has signed in with yet. */
export async function addClubPlayer(manager: Page, name: string, email: string): Promise<void> {
  await manager.goto("/manage");
  await manager.getByLabel("Name (optional)").fill(name);
  await manager.getByLabel("Their email address").fill(email);
  await manager.getByRole("button", { name: "Add", exact: true }).click();
  await expect(manager.getByRole("status")).toContainText(`${name} is in the club`);
}

/**
 * From Manage: creates a League in the Club it opens at with the setup form's
 * defaults (or another Type, other dates, Stages of more months, or another
 * way to rank its Standings), and lands on its page.
 *
 * For the tests about creating one. A test that only needs a League asks
 * scenarios.ts for it (ADR-0009); a spec that still
 * clicks its way to one here moves there when next touched.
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
  }: { starts?: string; ends?: string; stageMonths?: number; standings?: "Bonus points" } = {},
): Promise<void> {
  await manager.goto("/manage");
  await manager.getByRole("link", { name: "New league" }).click();
  await expect(manager.getByRole("heading", { name: "New league", level: 1 })).toBeVisible();
  await manager.getByLabel("Name", { exact: true }).fill(name);
  await manager.getByLabel("Starts").fill(starts);
  await manager.getByLabel("Ends").fill(ends);
  if (stageMonths) await manager.getByLabel("Stage length", { exact: true }).fill(String(stageMonths));
  if (type) await manager.getByLabel("Type").selectOption(type);
  if (standings) await manager.getByRole("group", { name: "Standings" }).getByText(standings).click();
  await manager.getByRole("button", { name: "Create League" }).click();
  await expect(manager.getByRole("heading", { name, level: 1 })).toBeVisible();
}
