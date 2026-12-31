import { leagueManagerWords } from "@/words/league-management";
import { partnerNotices, partnerWords } from "@/words/league-partners";
import { leagueStartWords } from "@/words/league-start";
import { stageCloseWords } from "@/words/stage-close";
import { withdrawalWords } from "@/words/league-withdrawal";
import { gameListWords } from "@/words/game-lists";
import { expect, test } from "./support/chromatic";
import type { Browser, BrowserContext, Page, TestInfo } from "@playwright/test";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer, createLeague } from "./support/league";
import { datesFor } from "./support/scenarios";
import { gamesOf } from "./support/score";
import { scoreFormWords } from "@/words/score-entry";
import { resultWords } from "@/words/game";
import { stepperWords } from "@/words/controls";

async function fitsAPhone(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

interface Someone {
  name: string;
  email: string;
}

interface StartedDoubles {
  league: string;
  ann: Someone;
  bob: Someone;
  cat: Someone;
  dan: Someone;
  gus: Someone;
  manager: Page;
  managerContext: BrowserContext;
  leagueUrl: string;
}

/**
 * Ann & Bob over Cat & Dan in one Division, and Gus in the Club but not the
 * League. Its Stage runs a year, so its deadline is far off, and another Stage
 * follows it.
 */
async function startedDoubles(browser: Browser, testInfo: TestInfo, label: string): Promise<StartedDoubles> {
  const league = uniqueName(testInfo, label);
  const [ann, bob, cat, dan, gus] = ["Ann", "Bob", "Cat", "Dan", "Gus"].map((first) => ({
    name: uniqueName(testInfo, `${first} ${label}`),
    email: personaEmail(testInfo, `${label.slice(0, 4).toLowerCase()}-${first.toLowerCase()}`),
  }));
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of [ann, bob, cat, dan, gus]) await addClubPlayer(manager, name, email);
  await createLeague(manager, league, "DoublesMix", datesFor("under way"));
  const leagueUrl = manager.url();
  for (const { name, email } of [ann, bob, cat, dan]) {
    await manager.getByLabel(leagueManagerWords.player, { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: leagueManagerWords.add }).click();
    await expect(manager.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(name);
  }
  for (const [first, second] of [
    [ann.name, bob.name],
    [cat.name, dan.name],
  ]) {
    await manager.getByLabel(leagueManagerWords.first).selectOption({ label: first });
    await manager.getByLabel(leagueManagerWords.second).selectOption({ label: second });
    await manager.getByRole("button", { name: leagueManagerWords.pairTeam }).click();
    await expect(manager.getByRole("list", { name: leagueManagerWords.roster })).toContainText(`${first} & ${second}`);
  }
  await manager.getByRole("link", { name: leagueManagerWords.start }).click();
  await manager.getByRole("button", { name: leagueStartWords.submit }).click();
  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  return { league, ann, bob, cat, dan, gus, manager, managerContext, leagueUrl };
}

test("a Manager says a doubles partner leaves at the close, the Player reads it, then the Manager names the new partner", async ({
  page,
  browser,
}, testInfo) => {
  // Two sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const { league, ann, bob, gus, manager, managerContext, leagueUrl } = await startedDoubles(browser, testInfo, "Swap");

  // Bob leaves at the close: the Team plays on with subs until then.
  const teamName = `${ann.name} & ${bob.name}`;
  await manager.getByRole("button", { name: partnerWords.trigger(teamName) }).click();
  const sheet = manager.getByRole("dialog", { name: partnerWords.change(teamName) });
  await sheet.getByRole("radio", { name: bob.name }).check();
  await sheet.getByRole("radio", { name: new RegExp(partnerWords.close) }).check();
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: partnerWords.saveLater(bob.name) }).click();
  await expect(manager.getByRole("status").filter({ hasText: partnerNotices.words.done.leaving })).toBeVisible();
  await expect(manager.getByRole("list", { name: leagueManagerWords.roster })).toContainText(partnerWords.leaving(bob.name));
  const waiting = manager.getByRole("list", { name: stageCloseWords.leavingList });
  await expect(waiting).toContainText(partnerWords.leaves({ name: bob.name, teamName }));

  // Bob reads it on his Leagues page; only a manager can take it back.
  await logIn(page, testInfo, bob.email);
  await page.goto("/leagues");
  const bobsLeague = page.getByRole("region", { name: league });
  await expect(bobsLeague).toContainText("Leaving at the close");
  await expect(bobsLeague).toContainText(`You leave this league when Stage 1 closes. Until then, you and ${ann.name} play on`);

  // The Manager names Gus, who takes Bob's place now.
  await manager.goto(leagueUrl);
  await waiting.getByRole("button", { name: stageCloseWords.partner }).click();
  const naming = manager.getByRole("dialog", { name: partnerWords.replace(bob.name) });
  await naming.getByLabel(partnerWords.newPartner, { exact: true }).selectOption({ label: `${gus.name} · ${gus.email}` });
  await naming.getByRole("button", { name: partnerWords.submit }).click();
  await expect(manager.getByRole("status").filter({ hasText: partnerNotices.words.done.swapped })).toBeVisible();
  await expect(manager.getByRole("list", { name: leagueManagerWords.roster })).toContainText(`${ann.name} & ${gus.name}`);
  await expect(manager.getByRole("list", { name: leagueManagerWords.inLeague })).not.toContainText(bob.name);
  await expect(manager.getByRole("list", { name: stageCloseWords.leavingList })).toHaveCount(0);

  // Bob has left the League.
  await page.goto("/leagues");
  await expect(page.getByRole("region", { name: league })).not.toContainText("Leaving at the close");
  await managerContext.close();
});

test("a Manager keeps a Team whose Player asked to leave, the ladder keeps the Game they played, and the close screen takes a leaving back", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const { league, ann, bob, cat, dan, gus, manager, managerContext, leagueUrl } = await startedDoubles(browser, testInfo, "Keep");
  const annBob = `${ann.name} & ${bob.name}`;
  const catDan = `${cat.name} & ${dan.name}`;
  const ladderUrl = leagueUrl.replace("/manage/leagues/", "/leagues/");

  // Ann & Bob beat Cat & Dan, 6–0, recorded by the Manager.
  await manager.goto(ladderUrl);
  await manager
    .getByRole("list", { name: gameListWords.divisionGames(1) })
    .getByRole("link", { name: new RegExp(`^${annBob} v ${catDan}`) })
    .click();
  await manager.getByRole("link", { name: resultWords.none.record }).click();
  const more = gamesOf(manager, annBob).getByRole("button", { name: stepperWords.more });
  for (let i = 0; i < 6; i++) await more.click();
  await manager.getByRole("button", { name: scoreFormWords.save.record }).click();
  await expect(manager.getByRole("region", { name: resultWords.score.title })).toContainText("recorded by a manager");

  // Bob asks to leave; the Manager keeps the Team with Gus instead.
  await logIn(page, testInfo, bob.email);
  await page.goto("/leagues");
  await page.getByRole("region", { name: league }).getByRole("button", { name: withdrawalWords.ask }).click();
  await page.getByRole("button", { name: withdrawalWords.askLabel(league) }).click();
  await expect(page.getByRole("region", { name: league }).getByText(withdrawalWords.pending)).toBeVisible();
  await manager.goto(leagueUrl);
  // Approve, Decline and Keep the team on one request.
  await fitsAPhone(manager);
  await manager.getByRole("button", { name: leagueManagerWords.keepTeam }).click();
  const keep = manager.getByRole("dialog", { name: partnerWords.change(annBob) });
  // It's Bob's request, so it's Bob who leaves.
  await expect(keep.getByRole("group", { name: partnerWords.who(annBob) })).toHaveCount(0);
  await keep.getByLabel(partnerWords.newPartner, { exact: true }).selectOption({ label: `${gus.name} · ${gus.email}` });
  await keep.getByRole("button", { name: partnerWords.submit }).click();
  await expect(manager.getByRole("status").filter({ hasText: partnerNotices.words.done.swapped })).toBeVisible();
  await expect(manager.getByRole("button", { name: leagueManagerWords.keepTeam })).toHaveCount(0);

  // The ladder: the Team is Ann & Gus now, and the Game played still says Ann & Bob.
  await manager.goto(ladderUrl);
  await expect(manager.getByRole("list", { name: gameListWords.divisionGames(1) })).toContainText(`${annBob} v ${catDan}`);
  await expect(manager.getByRole("list", { name: "Ladder" })).toContainText(`${ann.name} & ${gus.name}`);

  // Dan leaves at the close; on the close screen the Manager takes it back, and the close form follows.
  await manager.goto(leagueUrl);
  await manager.getByRole("button", { name: partnerWords.trigger(catDan) }).click();
  const change = manager.getByRole("dialog", { name: partnerWords.change(catDan) });
  await change.getByRole("radio", { name: dan.name }).check();
  await change.getByRole("radio", { name: new RegExp(partnerWords.close) }).check();
  await change.getByRole("button", { name: partnerWords.saveLater(dan.name) }).click();
  await expect(manager.getByRole("list", { name: stageCloseWords.leavingList })).toContainText(
    partnerWords.leaves({ name: dan.name, teamName: catDan }),
  );
  // The Team's row with its badges and buttons.
  await fitsAPhone(manager);
  await manager.getByRole("link", { name: stageCloseWords.heading(1) }).click();
  const leaving = manager.getByRole("region", { name: stageCloseWords.leaving });
  await expect(leaving).toContainText(partnerWords.leaves({ name: dan.name, teamName: catDan }));
  await expect(manager.getByRole("button", { name: /^Close Stage 1/ })).toHaveCount(0);
  await expectNoSeriousA11yViolations(manager);
  await leaving.getByRole("button", { name: stageCloseWords.partner }).click();
  await manager
    .getByRole("dialog", { name: partnerWords.replace(dan.name) })
    .getByRole("button", { name: partnerWords.undo(dan.name) })
    .click();
  await expect(manager.getByRole("status").filter({ hasText: partnerNotices.words.done.stays })).toBeVisible();
  await expect(manager.getByRole("heading", { name: stageCloseWords.heading(1), level: 1 })).toBeVisible();
  await expect(manager.getByRole("region", { name: stageCloseWords.leaving })).toHaveCount(0);
  await expect(manager.getByRole("button", { name: /^Close Stage 1/ })).toBeVisible();
  await managerContext.close();
});
