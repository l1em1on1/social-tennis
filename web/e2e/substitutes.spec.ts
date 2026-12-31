import { homeWords } from "@/words/home";
import { leagueManagerWords } from "@/words/league-management";
import { leagueSetupWords } from "@/words/league-setup";
import { leagueStartWords } from "@/words/league-start";
import { clubEventWords } from "@/words/club-events";
import { standingsWords } from "@/words/standings";
import { gameListWords } from "@/words/game-lists";
import { expect, test } from "./support/chromatic";
import type { Page } from "@playwright/test";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer, createLeague } from "./support/league";
import { datesFor } from "./support/scenarios";
import { gamesOf } from "./support/score";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";
import { gameWords, resultWords, scoreNotices, subNotices, subWords } from "@/words/game";
import { stepperWords } from "@/words/controls";

async function nameSub(page: Page, label: string, name: string): Promise<void> {
  const subs = page.getByRole("region", { name: subWords.label });
  // Open already for one who had to say who can't play first.
  if (!(await subs.getByRole("dialog").isVisible())) await subs.getByRole("button", { name: subWords.pick }).click();
  await subs.getByRole("combobox", { name: label }).fill(name);
  await subs.getByRole("option", { name }).click();
  await subs.getByRole("button", { name: subWords.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: subNotices.words.done.named })).toBeVisible();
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
  await manager.getByRole("link", { name: clubEventWords.newLeague }).click();
  await expect(manager.getByRole("checkbox", { name: leagueSetupWords.subs })).toBeChecked();
  await createLeague(manager, league, undefined, datesFor("under way"));
  const leagueUrl = manager.url();
  for (const { name, email } of [una, vic]) {
    await manager.getByLabel(leagueManagerWords.player, { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: leagueManagerWords.add }).click();
    await expect(manager.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(name);
  }
  await manager.getByRole("link", { name: leagueManagerWords.start }).click();
  await manager.getByRole("button", { name: leagueStartWords.submit }).click();
  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toBeVisible();

  // Una can't make her Game: she picks Sam, who plays it at once.
  await logIn(page, testInfo, una.email);
  await page
    .getByRole("list", { name: gameListWords.arrange.label })
    .getByRole("link", { name: new RegExp(`v ${vic.name}`) })
    .click();
  await expect(page.getByRole("region", { name: subWords.label })).toContainText(subWords.intro.forYou);
  // Read once the Match screen is showing: straight after the click it can still be Home's.
  const matchUrl = page.url();
  await expectNoSeriousA11yViolations(page);

  // While she picks, the Manager turns subs off: her save is refused, and the page says why.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: leagueManagerWords.allowSubs }).click();
  await expect(manager.getByRole("status").filter({ hasText: "No new subs from now on." })).toBeVisible();
  const picking = page.getByRole("region", { name: subWords.label });
  await picking.getByRole("button", { name: subWords.pick }).click();
  await picking.getByRole("combobox", { name: subWords.who.forYou }).fill(sam.name);
  await picking.getByRole("option", { name: sam.name }).click();
  await picking.getByRole("button", { name: subWords.submit }).click();
  await expect(page.getByRole("alert").filter({ hasText: subNotices.words.refused["substitutes-off"] })).toBeVisible();
  await expect(page.getByRole("list", { name: subWords.label, exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: subWords.label })).toHaveCount(0);
  // Allowed again, she names Sam.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: leagueManagerWords.allowSubs }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Players can bring in a sub now." })).toBeVisible();
  await page.goto(matchUrl);
  await nameSub(page, subWords.who.forYou, sam.name);
  await expect(page.getByRole("heading", { name: `${sam.name} v ${vic.name}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: subWords.label, exact: true })).toHaveText(
    `${subWords.badge} ${sam.name}, ${subWords.subFor(una.name)}`,
  );
  // Sam enters the score now, not Una.
  await expect(page.getByRole("link", { name: resultWords.none.enter })).toHaveCount(0);
  await expect(page.getByRole("region", { name: resultWords.none.title })).toContainText(
    resultWords.none.subEnters({ substitute: sam.name, player: una.name }),
  );
  // Her Home says so, and owes nothing.
  await page.goto("/");
  await expect(page.getByRole("list", { name: gameListWords.arrange.label })).toContainText(gameListWords.playingForYou(sam.name));
  await expect(page.getByText(homeWords.none)).toBeVisible();

  // The Manager turns subs off: Sam still plays, nobody new can be named, and Una can still take Sam out.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: leagueManagerWords.allowSubs }).click();
  await expect(manager.getByRole("status").filter({ hasText: "No new subs from now on." })).toBeVisible();
  await page.goto(matchUrl);
  const subs = page.getByRole("region", { name: subWords.label });
  await expect(subs.getByRole("list", { name: subWords.named })).toHaveText(new RegExp(`${sam.name}, ${subWords.subFor(una.name)}`));
  await expect(subs.getByRole("button", { name: subWords.pick })).toHaveCount(0);
  await subs.getByRole("button", { name: subWords.takeOut.label({ substitute: sam.name, replaced: una.name }) }).click();
  await expect(page.getByRole("status").filter({ hasText: subNotices.words.done.removed })).toBeVisible();
  await expect(page.getByRole("heading", { name: `${una.name} v ${vic.name}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: resultWords.none.enter })).toBeVisible();
  // With subs off and nobody standing in, there's nothing to do here.
  await expect(page.getByRole("region", { name: subWords.label })).toHaveCount(0);

  // Allowed again, the Manager names Sam for Una, from either side's players.
  await manager.goto(leagueUrl);
  await manager.getByRole("switch", { name: leagueManagerWords.allowSubs }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Players can bring in a sub now." })).toBeVisible();
  await manager.goto(matchUrl);
  await manager.getByRole("button", { name: subWords.pick }).click();
  await manager.getByRole("region", { name: subWords.label }).getByRole("radio", { name: una.name }).check();
  await nameSub(manager, subWords.who.instead, sam.name);
  await managerContext.close();

  // Sam, in no League, has the Game on Home under Standing in, and enters its score.
  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();
  await logIn(samPage, testInfo, sam.email);
  const standingIn = samPage.getByRole("region", { name: gameListWords.standingIn.title });
  await expect(standingIn.getByRole("listitem")).toContainText(`v ${vic.name}`);
  await expect(standingIn.getByRole("listitem")).toContainText(gameListWords.forPlayer(una.name));
  await expect(samPage.getByText("1 score needed")).toBeVisible();
  await expectNoSeriousA11yViolations(samPage);
  // No day agreed yet, so Home offers to arrange it; its score can go in from there all the same.
  await standingIn.getByRole("link", { name: gameListWords.arrangeGame }).click();
  await samPage.getByRole("link", { name: resultWords.none.enter }).click();
  await expect(samPage.getByRole("heading", { name: scorePageWords.heading.enter, level: 1 })).toBeVisible();
  const more = gamesOf(samPage, sam.name).getByRole("button", { name: stepperWords.more });
  for (let i = 0; i < 6; i++) await more.click();
  await gamesOf(samPage, vic.name).getByRole("button", { name: stepperWords.more }).click();
  await expect(samPage.getByLabel(scoreFormWords.soFar)).toHaveText("6–1");
  await samPage.getByRole("button", { name: scoreFormWords.save.enter }).click();
  await expect(samPage.getByRole("status").filter({ hasText: scoreNotices.words.done.enter })).toBeVisible();
  await expect(samPage.getByRole("region", { name: resultWords.score.title })).toContainText(resultWords.score.enteredBy(sam.name));
  // Scored: who played is settled, so no sub can be named or taken out; the way back is Home, not the ladder.
  await expect(samPage.getByRole("list", { name: subWords.label, exact: true })).toHaveText(
    `${subWords.badge} ${sam.name}, ${subWords.subFor(una.name)}`,
  );
  await expect(samPage.getByRole("region", { name: subWords.label })).toHaveCount(0);
  await expect(samPage.getByRole("link", { name: gameWords.back.toHome })).toBeVisible();
  await expectNoSeriousA11yViolations(samPage);
  await samContext.close();

  // The win counts to Una, the regular, never to Sam: played 1, won 1, games +5.
  await page.goto(matchUrl);
  await expect(page.getByRole("region", { name: subWords.label })).toHaveCount(0);
  await page.getByRole("link", { name: gameWords.back.toLadder }).click();
  const standings = page
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([new RegExp(`^1${una.name}110\\+5stays$`), new RegExp(`^2${vic.name}101-5stays$`)]);
});
