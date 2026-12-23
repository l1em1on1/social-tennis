// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (screens.spec.ts). `test` is e2e/support/chromatic.ts's all the same.
import { expect, test } from "./support/chromatic";
import type { Page } from "@playwright/test";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer, createLeague } from "./support/league";
import { datesFor } from "./support/scenarios";

/** On a Match screen's Subs card: picks a club member by name and saves them as the sub. */
async function nameSub(page: Page, label: string, name: string): Promise<void> {
  const subs = page.getByRole("region", { name: "Subs" });
  // Open already, for one who had to say who can't play first.
  if (!(await subs.getByRole("dialog").isVisible())) await subs.getByRole("button", { name: "Pick a sub" }).click();
  await subs.getByRole("combobox", { name: label }).fill(name);
  await subs.getByRole("option", { name }).click();
  await subs.getByRole("button", { name: "Save the sub" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All set! The sub plays this game now" })).toBeVisible();
}

test("a Player names a sub, who scores the Game for them; subs turned off still play, and can be taken out", async ({
  page,
  browser,
}, testInfo) => {
  // Three sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Subs Ladder");
  const [una, vic, sam] = ["Una Subs", "Vic Subs", "Sam Subs"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `subs-${name.slice(0, 3).toLowerCase()}`),
  }));

  // Una and Vic play the League; Sam is in the Club but not in it. Subs are allowed unless the Manager unticks them.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of [una, vic, sam]) await addClubPlayer(manager, name, email);
  await manager.goto("/manage");
  await manager.getByRole("link", { name: "New league" }).click();
  await expect(manager.getByRole("checkbox", { name: /Subs allowed/ })).toBeChecked();
  await createLeague(manager, league, undefined, datesFor("under way"));
  const leagueUrl = manager.url();
  for (const { name, email } of [una, vic]) {
    await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: "Add to league" }).click();
    await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  await manager.getByRole("link", { name: "Start the league" }).click();
  await manager.getByRole("button", { name: "Confirm and start" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toBeVisible();

  // Una can't make her Game: she picks Sam, who plays it at once.
  await logIn(page, testInfo, una.email);
  await page
    .getByRole("list", { name: "Games to arrange" })
    .getByRole("link", { name: new RegExp(`v ${vic.name}`) })
    .click();
  await expect(page.getByRole("region", { name: "Subs" })).toContainText("Someone from the club can play this game for you.");
  // Read once the Match screen is showing: straight after the click it can still be Home's.
  const matchUrl = page.url();
  await expectNoSeriousA11yViolations(page);

  // While she picks, the Manager turns subs off: her save is refused, and the page says why.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: "Players can bring in a sub" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "No new subs from now on." })).toBeVisible();
  const picking = page.getByRole("region", { name: "Subs" });
  await picking.getByRole("button", { name: "Pick a sub" }).click();
  await picking.getByRole("combobox", { name: "Who's playing for you?" }).fill(sam.name);
  await picking.getByRole("option", { name: sam.name }).click();
  await picking.getByRole("button", { name: "Save the sub" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The league's manager has turned subs off." })).toBeVisible();
  await expect(page.getByRole("list", { name: "Subs", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Subs" })).toHaveCount(0);
  // Allowed again, she names Sam.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: "Players can bring in a sub" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Players can bring in a sub now." })).toBeVisible();
  await page.goto(matchUrl);
  await nameSub(page, "Who's playing for you?", sam.name);
  await expect(page.getByRole("heading", { name: `${sam.name} v ${vic.name}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Subs", exact: true })).toHaveText(`Sub ${sam.name}, sub for ${una.name}`);
  // Sam enters the score now, not Una.
  await expect(page.getByRole("link", { name: "Enter score" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "No score yet" })).toContainText(
    `${sam.name} is playing for ${una.name} in this game, so they enter the score.`,
  );
  // Her Home says so, and owes nothing.
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Games to arrange" })).toContainText(`${sam.name} is playing for you`);
  await expect(page.getByText("no scores owed")).toBeVisible();

  // The Manager turns subs off: Sam still plays, nobody new can be named, and Una can still take Sam out.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: "Players can bring in a sub" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "No new subs from now on." })).toBeVisible();
  await page.goto(matchUrl);
  const subs = page.getByRole("region", { name: "Subs" });
  await expect(subs.getByRole("list", { name: "Subs in this game" })).toHaveText(new RegExp(`${sam.name}, sub for ${una.name}`));
  await expect(subs.getByRole("button", { name: "Pick a sub" })).toHaveCount(0);
  await subs.getByRole("button", { name: `Take out ${sam.name}, sub for ${una.name}` }).click();
  await expect(page.getByRole("status").filter({ hasText: "The sub's out" })).toBeVisible();
  await expect(page.getByRole("heading", { name: `${una.name} v ${vic.name}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Enter score" })).toBeVisible();
  // With subs off and nobody standing in, there's nothing to do here.
  await expect(page.getByRole("region", { name: "Subs" })).toHaveCount(0);

  // Allowed again, the Manager names Sam for Una, from either side's players.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: "Players can bring in a sub" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Players can bring in a sub now." })).toBeVisible();
  await manager.goto(matchUrl);
  await manager.getByRole("button", { name: "Pick a sub" }).click();
  await manager.getByRole("region", { name: "Subs" }).getByRole("radio", { name: una.name }).check();
  await nameSub(manager, "Who's playing instead?", sam.name);
  await managerContext.close();

  // Sam, in no League, has the Game on Home under Standing in, and enters its score.
  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();
  await logIn(samPage, testInfo, sam.email);
  const standingIn = samPage.getByRole("region", { name: "Standing in" });
  await expect(standingIn.getByRole("listitem")).toContainText(`v ${vic.name}`);
  await expect(standingIn.getByRole("listitem")).toContainText(`For ${una.name}`);
  await expect(samPage.getByText("1 score needed")).toBeVisible();
  await expectNoSeriousA11yViolations(samPage);
  // No day agreed yet, so Home offers to arrange it; its score can go in from there all the same.
  await standingIn.getByRole("link", { name: "Arrange game" }).click();
  await samPage.getByRole("link", { name: "Enter score" }).click();
  await expect(samPage.getByRole("heading", { name: "Enter score", level: 1 })).toBeVisible();
  const more = samPage.getByRole("group", { name: `Set, ${sam.name}` }).getByRole("button", { name: "One more" });
  for (let i = 0; i < 6; i++) await more.click();
  await samPage
    .getByRole("group", { name: `Set, ${vic.name}` })
    .getByRole("button", { name: "One more" })
    .click();
  await expect(samPage.getByLabel("Score so far")).toHaveText("6–1");
  await samPage.getByRole("button", { name: "Save score" }).click();
  await expect(samPage.getByRole("status").filter({ hasText: "The score's in, and everyone" })).toBeVisible();
  await expect(samPage.getByRole("region", { name: "Score" })).toContainText(`entered by ${sam.name}`);
  // Scored: who played is settled, so no sub can be named or taken out; the way back is Home, not the ladder.
  await expect(samPage.getByRole("list", { name: "Subs", exact: true })).toHaveText(`Sub ${sam.name}, sub for ${una.name}`);
  await expect(samPage.getByRole("region", { name: "Subs" })).toHaveCount(0);
  await expect(samPage.getByRole("link", { name: "Back to Home" })).toBeVisible();
  await expectNoSeriousA11yViolations(samPage);
  await samContext.close();

  // The win counts to Una, the regular, never to Sam: played 1, won 1, games +5.
  await page.goto(matchUrl);
  await expect(page.getByRole("region", { name: "Subs" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to the ladder" }).click();
  const standings = page
    .getByRole("table", { name: "Division 1 standings" })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([new RegExp(`^1${una.name}110\\+5stays$`), new RegExp(`^2${vic.name}101-5stays$`)]);
});
