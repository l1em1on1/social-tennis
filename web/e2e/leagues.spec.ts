import { pickWords, stepperWords } from "@/words/controls";
import { leagueNotices } from "@/words/league-notices";
import { homeWords } from "@/words/home";
import { leagueManagerWords } from "@/words/league-management";
import { LEAGUE_TYPES, STANDINGS_MODES, leagueSetupWords } from "@/words/league-setup";
import { leagueStartWords } from "@/words/league-start";
import { pageErrorWords } from "@/words/page-errors";
import { closeNotices, stageCloseWords } from "@/words/stage-close";
import { clubEventWords } from "@/words/club-events";
import { tieWords } from "@/words/tie-mark";
import { leagueWords } from "@/words/leagues";
import { withdrawalWords } from "@/words/league-withdrawal";
import { availabilityWords } from "@/words/availability";
import { standingsWords } from "@/words/standings";
import { navigationWords, switcherWords } from "@/words/navigation";
import { mainNav } from "./support/nav";
import { gameListWords } from "@/words/game-lists";
import { expect, test } from "./support/chromatic";
import { readFileSync } from "node:fs";
import type { Page, Locator } from "@playwright/test";
import { addAnotherPlayer, logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { expectButtonsApart } from "./support/spacing";
import { cspViolations, recordCspViolations } from "./support/csp";
import { addClubPlayer, createLeague } from "./support/league";
import { inTheDatabase } from "./support/database";
import { club, datesFor, shortDate, startedLeague, unstartedLeague, type Player } from "./support/scenarios";
import { profileWords, usualWeekWords, weekNotices } from "@/words/profiles";
import { gamesOf } from "./support/score";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";
import { arrangeWords, arrangementNotices, gameStatusWords, gameWords, resultWords, scoreHistoryWords, scoreNotices } from "@/words/game";

test("a Manager creates a League; a Player asks to join and is in once approved", async ({ page, browser }, testInfo) => {
  // Three sign-ins and several round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Winter Singles");
  const robin = uniqueName(testInfo, "Robin League");
  const email = personaEmail(testInfo, "leaguer");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, robin, email);
  await createLeague(manager, league);
  await expect(manager.getByRole("status")).toContainText(`${league} is ready`);
  await expect(manager.getByText("One set of 6, tiebreak at 5–5")).toBeVisible();
  await expect(manager.getByText("Divisional · Divisions of 4 · calendar month Stages · Manager closes")).toBeVisible();
  await expectNoSeriousA11yViolations(manager);

  // The Player, signing in with the email the Manager used, finds it to join.
  await logIn(page, testInfo, email);
  await mainNav(page).getByRole("link", { name: navigationWords.leagues }).click();
  await expect(page.getByRole("heading", { name: "Leagues", level: 1 })).toBeVisible();
  const joinable = page.getByRole("region", { name: leagueWords.joinable });
  await joinable.getByRole("button", { name: leagueWords.askLabel(league) }).click();
  const card = joinable.getByRole("region", { name: league });
  await expect(card).toContainText(leagueWords.sent);
  await expect(card.getByRole("button", { name: leagueWords.askLabel(league) })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // The Manager sees it waiting, and approves it. No Rating on requests or players.
  await manager.reload();
  await expect(manager.getByText(/\brating\b/i)).toHaveCount(0);
  await manager.getByRole("button", { name: leagueManagerWords.approve(robin) }).click();
  await expect(manager.getByRole("button", { name: leagueManagerWords.approve(robin) })).toHaveCount(0);
  const players = manager.getByRole("list", { name: leagueManagerWords.inLeague });
  await expect(players).toContainText(robin);
  // A Rating would be a bare number: no element in the row is only digits.
  await expect(players.getByRole("listitem").filter({ hasText: robin }).getByText(/^\d+$/)).toHaveCount(0);
  await managerContext.close();

  await page.reload();
  const mine = page.getByRole("region", { name: `${robin}'s leagues` });
  await expect(mine.getByRole("region", { name: league })).toContainText("Joined");
  // Robin is its one player so far.
  await expect(mine.getByRole("region", { name: league })).toContainText(
    "1 player so far. The ladder shows up once the manager starts the league.",
  );
  await expect(joinable.getByRole("region", { name: league })).toHaveCount(0);
});

test("a Manager picks Bonus points for a League's Standings; a Foursomes League has no choice", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  const league = uniqueName(testInfo, "Bonus Ladder");
  await createLeague(page, league, undefined, { standings: STANDINGS_MODES[1].label });
  await expect(page.getByText("Divisional · Divisions of 4 · Bonus points · calendar month Stages · Manager closes")).toBeVisible();

  // Foursomes always ranks by games won, so the form doesn't ask.
  await page.goto("/manage");
  await page.getByRole("link", { name: clubEventWords.newLeague }).click();
  await expect(page.getByRole("radio", { name: STANDINGS_MODES[0].label })).toBeChecked();
  await page.getByLabel(leagueSetupWords.type).selectOption("Foursomes");
  await expect(page.getByRole("group", { name: leagueSetupWords.standings })).toHaveCount(0);
});

test("a rejected Player sees the outcome; a Manager adds a club member straight in", async ({ page, browser }) => {
  // Both in the Club, neither in the League yet.
  const summer = await unstartedLeague({ name: "Summer Ladder", players: ["Dana League", "Ed League"], in: 0 });
  const league = summer.name;
  const [dana, ed] = summer.players;

  await dana.signIn(page);
  await page.goto("/leagues");
  await page.getByRole("button", { name: leagueWords.askLabel(league) }).click();
  await expect(page.getByRole("region", { name: league })).toContainText(leagueWords.sent);

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await summer.manager.signIn(manager);
  await manager.goto(summer.managePage);
  await manager.getByRole("button", { name: leagueManagerWords.decline(dana.name) }).click();
  await expect(manager.getByRole("list", { name: leagueManagerWords.pastRequests })).toContainText(dana.name);

  // Ed never asked: the Manager puts him in.
  await manager.getByLabel(leagueManagerWords.player, { exact: true }).selectOption({ label: `${ed.name} (${ed.email})` });
  await manager.getByRole("button", { name: leagueManagerWords.add }).click();
  const players = manager.getByRole("list", { name: leagueManagerWords.inLeague });
  await expect(players).toContainText(ed.name);
  await expect(players).not.toContainText(dana.name);

  // Dana, turned down, is added and then removed. Her rejection stays, so the
  // sheet doesn't promise she can ask again, and the end of this test shows she
  // can't.
  await manager.getByLabel(leagueManagerWords.player, { exact: true }).selectOption({ label: `${dana.name} (${dana.email})` });
  await manager.getByRole("button", { name: leagueManagerWords.add }).click();
  await expect(players).toContainText(dana.name);
  await manager.getByRole("button", { name: leagueManagerWords.remove(dana.name) }).click();
  const sheet = manager.getByRole("dialog", { name: leagueManagerWords.confirmRemove(dana.name) });
  await expect(sheet).toContainText("they can't ask again, but you can add them back");
  await sheet.getByRole("button", { name: leagueManagerWords.removeAction }).click();
  await expect(players).not.toContainText(dana.name);
  await expectNoSeriousA11yViolations(manager);
  await managerContext.close();

  await page.reload();
  const card = page.getByRole("region", { name: leagueWords.joinable }).getByRole("region", { name: league });
  await expect(card).toContainText(leagueWords.rejected);
  await expect(card.getByRole("button", { name: leagueWords.askLabel(league) })).toHaveCount(0);
});

test("the League setup form keeps to the rules the API enforces", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto("/manage");
  await page.getByRole("link", { name: clubEventWords.newLeague }).click();

  // Foursomes and Knockout can't be chosen together, either way round.
  const knockout = page.getByRole("radio", { name: leagueSetupWords.knockout });
  await page.getByLabel(leagueSetupWords.type).selectOption("Foursomes");
  await expect(knockout).toBeDisabled();
  await page.getByLabel(leagueSetupWords.type).selectOption("DoublesMix");
  await knockout.check({ force: true });
  await expect(page.getByRole("option", { name: LEAGUE_TYPES.find((option) => option.value === "Foursomes")!.label })).toBeDisabled();

  // Roll mode, and Teams per Division, are a Divisional League's only.
  const divisionSize = page.getByLabel(leagueSetupWords.divisionSize);
  await expect(page.getByRole("group", { name: leagueSetupWords.roll })).toHaveCount(0);
  await expect(divisionSize).toHaveCount(0);
  await page.getByRole("radio", { name: leagueSetupWords.ladder }).check({ force: true });
  await expect(page.getByRole("group", { name: leagueSetupWords.roll })).toBeVisible();
  await expect(divisionSize).toHaveValue("4");
  // Foursomes' Divisions are always 4 Players.
  await page.getByLabel(leagueSetupWords.type).selectOption("Foursomes");
  await expect(divisionSize).toHaveCount(0);
  await page.getByLabel(leagueSetupWords.type).selectOption("DoublesMix");

  // The Match Tiebreak switch only exists for best of three.
  const matchTiebreak = page.getByRole("checkbox", { name: leagueSetupWords.decider });
  await expect(matchTiebreak).toHaveCount(0);
  await page.getByRole("radio", { name: leagueSetupWords.bestOfThree }).check({ force: true });
  await matchTiebreak.check();
  await expect(page.getByText("Best of 3 sets of 6, tiebreak at 5–5, match tiebreak decider")).toBeVisible();
  await page.getByRole("radio", { name: leagueSetupWords.oneSet }).check({ force: true });
  await expect(matchTiebreak).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // The API's refusal shows by the field, and what was typed stays.
  const name = uniqueName(testInfo, "Too Short");
  await page.getByLabel(leagueSetupWords.name, { exact: true }).fill(name);
  await page.getByLabel(leagueSetupWords.starts).fill("2026-12-01");
  await page.getByLabel(leagueSetupWords.ends).fill("2026-12-01");
  await page.getByRole("button", { name: leagueSetupWords.create }).click();
  await expect(page.getByText("The League has to end after it starts.")).toBeVisible();
  await expect(page.getByLabel(leagueSetupWords.name, { exact: true })).toHaveValue(name);
});

test("a Manager renames a League, and its Player sees the new name", async ({ page, browser }, testInfo) => {
  const autumn = await unstartedLeague({ name: "Autumn Ladder", players: ["Kim League"] });
  const league = autumn.name;
  const renamed = uniqueName(testInfo, "Spring Ladder");
  const [kim] = autumn.players;

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await autumn.manager.signIn(manager);
  await manager.goto(autumn.managePage);
  await expect(manager.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(kim.name);

  // A blank name is refused, and the League keeps its name.
  await manager.getByRole("button", { name: leagueManagerWords.renameNamed(league) }).click();
  await manager.getByLabel(leagueManagerWords.name).fill("   ");
  await manager.getByRole("button", { name: leagueManagerWords.save }).click();
  await expect(manager.getByText(leagueNotices.words.refused.name.title)).toBeVisible();
  await expect(manager.getByRole("heading", { name: league, level: 1 })).toBeVisible();

  await manager.getByRole("button", { name: leagueManagerWords.renameNamed(league) }).click();
  await manager.getByLabel(leagueManagerWords.name).fill(renamed);
  await manager.getByRole("button", { name: leagueManagerWords.save }).click();
  await expect(manager.getByRole("heading", { name: renamed, level: 1 })).toBeVisible();
  await expect(manager.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(kim.name);
  await expectNoSeriousA11yViolations(manager);
  await managerContext.close();

  await kim.signIn(page);
  await page.goto("/leagues");
  const mine = page.getByRole("region", { name: `${kim.name}'s leagues` });
  await expect(mine.getByRole("region", { name: renamed })).toContainText("Joined");
  await expect(page.getByRole("region", { name: league })).toHaveCount(0);
});

test("a Manager removes a Player from a League, and they can ask to join again", async ({ page, browser }) => {
  const removal = await unstartedLeague({ name: "Removal Ladder", players: ["Lee League"] });
  const league = removal.name;
  const [lee] = removal.players;

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await removal.manager.signIn(manager);
  await manager.goto(removal.managePage);
  const players = manager.getByRole("list", { name: leagueManagerWords.inLeague });
  await expect(players).toContainText(lee.name);

  await manager.getByRole("button", { name: leagueManagerWords.remove(lee.name) }).click();
  const sheet = manager.getByRole("dialog", { name: leagueManagerWords.confirmRemove(lee.name) });
  await expect(sheet).toContainText("They can ask to join again");
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: leagueManagerWords.removeAction }).click();
  await expect(manager.getByText(leagueManagerWords.empty)).toBeVisible();
  await managerContext.close();

  await lee.signIn(page);
  await page.goto("/leagues");
  const joinable = page.getByRole("region", { name: leagueWords.joinable });
  await expect(joinable.getByRole("button", { name: leagueWords.askLabel(league) })).toBeVisible();
  await expect(page.getByRole("region", { name: `${lee.name}'s leagues` }).getByRole("region", { name: league })).toHaveCount(0);
});

test("a Manager pairs two Players of a doubles League into a team, and each sees their partner", async ({ page, browser }) => {
  // All four in, none paired yet.
  const pairs = await unstartedLeague({
    name: "Pairs Ladder",
    type: "DoublesMix",
    players: ["Ana Pair", "Ben Pair", "Cal Pair", "Dee Pair"],
  });
  const league = pairs.name;
  const [ana, ben, cal, dee] = pairs.players;

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await pairs.manager.signIn(manager);
  await manager.goto(pairs.managePage);
  const unpaired = manager.getByRole("list", { name: leagueManagerWords.singles });
  await expect(unpaired.getByRole("listitem")).toHaveCount(4);

  const pair = async (first: Player, second: Player): Promise<void> => {
    await manager.getByLabel(leagueManagerWords.first).selectOption({ label: first.name });
    await manager.getByLabel(leagueManagerWords.second).selectOption({ label: second.name });
    await manager.getByRole("button", { name: leagueManagerWords.pairTeam }).click();
    await expect(manager.getByRole("list", { name: leagueManagerWords.roster })).toContainText(`${first.name} & ${second.name}`);
  };
  await pair(ana, ben);
  // Two are still without a partner, and the form starts again empty for them.
  await expect(unpaired.getByRole("listitem")).toHaveCount(2);
  await expect(manager.getByLabel(leagueManagerWords.first)).toHaveValue("");
  await expect(manager.getByLabel(leagueManagerWords.second)).toHaveValue("");
  await pair(cal, dee);
  await expect(manager.getByText(leagueManagerWords.allPaired)).toBeVisible();
  await expectNoSeriousA11yViolations(manager);

  // Unpairing puts both back without a partner; then they are paired again.
  await manager.getByRole("button", { name: leagueManagerWords.unpairNamed(`${ana.name} & ${ben.name}`) }).click();
  await expect(unpaired.getByRole("listitem")).toHaveCount(2);
  await pair(ana, ben);
  await managerContext.close();

  await ana.signIn(page);
  await page.goto("/leagues");
  const mine = page.getByRole("region", { name: `${ana.name}'s leagues` });
  await expect(mine.getByRole("region", { name: league })).toContainText(`Partner: ${ben.name}`);
});

test("a Player asks to join a doubles League with a partner, who can take it back; approved, they're a team", async ({ page, browser }) => {
  // Both in the Club, neither in the League yet.
  const partners = await unstartedLeague({ name: "Partners Ladder", type: "DoublesMix", players: ["Eve Asks", "Fin Named"], in: 0 });
  const league = partners.name;
  const [eve, fin] = partners.players;

  // Eve picks Fin by name: typing part of it, then choosing from the list.
  await eve.signIn(page);
  await page.goto("/leagues");
  const evesCard = page.getByRole("region", { name: leagueWords.joinable }).getByRole("region", { name: league });
  const partner = evesCard.getByRole("combobox", { name: leagueWords.partnerLabel });
  const askWithFin = async (): Promise<void> => {
    await partner.pressSequentially(fin.name.slice(0, 9));
    await expect(partner).toHaveAttribute("aria-expanded", "true");
    await evesCard.getByRole("option", { name: fin.name }).click();
    await expect(partner).toHaveValue(fin.name);
    await evesCard.getByRole("button", { name: leagueWords.askLabel(league) }).click();
    await expect(evesCard).toContainText(`You asked with ${fin.name}`);
  };
  await partner.pressSequentially(fin.name.slice(0, 9));
  await expectNoSeriousA11yViolations(page);
  await partner.clear();
  await askWithFin();

  // Fin sees it, and takes it back: they hadn't agreed after all.
  const finContext = await browser.newContext();
  const finPage = await finContext.newPage();
  await fin.signIn(finPage);
  await finPage.goto("/leagues");
  const finsCard = finPage.getByRole("region", { name: leagueWords.joinable }).getByRole("region", { name: league });
  await expect(finsCard).toContainText(`${eve.name} asked to join with you`);
  await expectNoSeriousA11yViolations(finPage);
  await finsCard.getByRole("button", { name: leagueWords.cancelPartner({ name: eve.name, league }) }).click();
  await expect(finsCard.getByRole("button", { name: leagueWords.askLabel(league) })).toBeVisible();

  // Eve may ask again; this time they have agreed, and the Manager approves the pair.
  await page.reload();
  await askWithFin();
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await partners.manager.signIn(manager);
  await manager.goto(partners.managePage);
  await manager
    .getByRole("button", { name: leagueManagerWords.approve(leagueManagerWords.pair({ player: eve.name, partner: fin.name })) })
    .click();
  // Both joined at the request time, so either may be listed first.
  await expect(manager.getByRole("list", { name: leagueManagerWords.roster })).toContainText(
    new RegExp(`${eve.name} & ${fin.name}|${fin.name} & ${eve.name}`),
  );
  await managerContext.close();

  await finPage.reload();
  await expect(finPage.getByRole("region", { name: `${fin.name}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `Partner: ${eve.name}`,
  );
  await finContext.close();
  await page.reload();
  await expect(page.getByRole("region", { name: `${eve.name}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `Partner: ${fin.name}`,
  );
});

test("a named partner sees the request wherever they are, and the Manager is told when the partner is the problem", async ({
  page,
  browser,
}) => {
  // Gus and Kai in without a partner; Ivy asked alone and was turned down; Hal in the Club only.
  const cases = await unstartedLeague({
    name: "Partner Cases",
    type: "DoublesMix",
    players: ["Gus Already In", "Kai Already In", "Ivy Turned Down", "Hal Asks"],
    in: 2,
    rejected: 1,
  });
  const league = cases.name;
  const [gus, kai, ivy, hal] = cases.players;

  // Hal asks with Gus, who is already in the League without a partner.
  await hal.signIn(page);
  await page.goto("/leagues");
  const halsCard = page.getByRole("region", { name: leagueWords.joinable }).getByRole("region", { name: league });
  const askWith = async (partner: Player): Promise<void> => {
    await halsCard.getByRole("combobox", { name: leagueWords.partnerLabel }).pressSequentially(partner.name.slice(0, 9));
    await halsCard.getByRole("option", { name: partner.name }).click();
    await halsCard.getByRole("button", { name: leagueWords.askLabel(league) }).click();
    await expect(halsCard).toContainText(`You asked with ${partner.name}`);
  };
  await askWith(gus);

  // Gus sees it on his own League card, and can take it back.
  const gusContext = await browser.newContext();
  const gusPage = await gusContext.newPage();
  await gus.signIn(gusPage);
  await gusPage.goto("/leagues");
  const gusCard = gusPage.getByRole("region", { name: `${gus.name}'s leagues` }).getByRole("region", { name: league });
  await expect.soft(gusCard).toContainText(`${hal.name} asked to join with you`);
  await expect.soft(gusCard.getByRole("button", { name: leagueWords.cancelPartner({ name: hal.name, league }) })).toBeVisible();
  await gusContext.close();

  // Gus is paired with Kai meanwhile: approving Hal's request says the partner is why.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await cases.manager.signIn(manager);
  await manager.goto(cases.managePage);
  await manager.getByLabel(leagueManagerWords.first).selectOption({ label: gus.name });
  await manager.getByLabel(leagueManagerWords.second).selectOption({ label: kai.name });
  await manager.getByRole("button", { name: leagueManagerWords.pairTeam }).click();
  await expect(manager.getByRole("list", { name: leagueManagerWords.roster })).toContainText(gus.name);
  await manager
    .getByRole("button", { name: leagueManagerWords.approve(leagueManagerWords.pair({ player: hal.name, partner: gus.name })) })
    .click();
  await expect.soft(manager.getByText("One of them already has a partner in this league.")).toBeVisible();
  await managerContext.close();

  // Hal takes it back and asks with Ivy, whose own request was turned down: she sees it too.
  await page.getByRole("button", { name: leagueWords.cancelJoin(league) }).click();
  await askWith(ivy);
  const ivyContext = await browser.newContext();
  const ivyPage = await ivyContext.newPage();
  await ivy.signIn(ivyPage);
  await ivyPage.goto("/leagues");
  const ivysCard = ivyPage.getByRole("region", { name: leagueWords.joinable }).getByRole("region", { name: league });
  await expect(ivysCard).toContainText(leagueWords.rejected);
  await expect.soft(ivysCard).toContainText(`${hal.name} asked to join with you`);
  await ivyContext.close();
  await page.getByRole("button", { name: leagueWords.cancelJoin(league) }).click();
  await expect(halsCard.getByRole("button", { name: leagueWords.askLabel(league) })).toBeVisible();

  // A made-up notice code shows nothing, rather than breaking the page.
  await page.goto("/leagues?notice=join.toString");
  await expect.soft(page.getByRole("heading", { name: "Leagues", level: 1 })).toBeVisible();
});

test("a Manager starts a League, reordering and leaving one out; each Player sees their Division and everyone they play", async ({
  page,
  browser,
}, testInfo) => {
  // Three sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Starting Ladder");
  const players = ["Una Starts", "Vic Starts", "Wes Starts", "Xan Starts"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `starts-${name.slice(0, 3).toLowerCase()}`),
  }));
  const [una, vic, wes, xan] = players;

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  // From the first page: the Start page is reached by links, so its document, and its policy's nonce, are that page's,
  // and dragging puts in styles of its own with that nonce. The recorder goes in as each document loads.
  await recordCspViolations(manager);
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(manager, name, email);
  await createLeague(manager, league, undefined, { starts: "2030-12-01", ends: "2031-03-31" });
  for (const { name, email } of players) {
    await manager.getByLabel(leagueManagerWords.player, { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: leagueManagerWords.add }).click();
    await expect(manager.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(name);
  }

  // Proposed in the order they joined, one Division of 4 (the League's size);
  // Xan moves above Wes, and Wes is left out: a Division of 3, no Bye.
  await manager.getByRole("link", { name: leagueManagerWords.start }).click();
  await expect(manager.getByRole("heading", { name: leagueStartWords.heading(league), level: 1 })).toBeVisible();
  const division = manager.getByRole("list", { name: "Division 1" });
  await expect(division.getByRole("listitem")).toHaveText(players.map(({ name }) => new RegExp(name)));
  // On the card's blue band, keyboard focus shows in the ball's yellow, not the band's own blue.
  for (let presses = 0; presses < 40; presses++) {
    await manager.keyboard.press("Tab");
    if ((await manager.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === leagueStartWords.more) break;
  }
  await expect(manager.getByRole("button", { name: leagueStartWords.more })).toBeFocused();
  const ball = await manager.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--st-ball)";
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  // Polled: a button's colours, its focus ring's too, change over 150ms.
  await expect.poll(() => manager.evaluate(() => getComputedStyle(document.activeElement!).outlineColor)).toBe(ball);

  await manager.getByRole("button", { name: leagueStartWords.more }).click();
  const divisionTwo = manager.getByRole("list", { name: "Division 2" });
  await expect(divisionTwo.getByRole("listitem")).toHaveText([wes, xan].map(({ name }) => new RegExp(name)));
  const ladderRow = (name: string): Locator => manager.getByRole("button", { name: new RegExp(`^${name}, place \\d`) });
  await division.evaluate((list) => list.scrollIntoView({ block: "center" }));
  const from = (await ladderRow(xan.name).boundingBox())!;
  const top = (await ladderRow(una.name).boundingBox())!;
  await manager.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await manager.mouse.down();
  await manager.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 10, { steps: 5 });
  await expect(manager.locator("li[data-dnd-dragging]")).toContainText(xan.name);
  await manager.mouse.move(from.x + from.width / 2, top.y + 4, { steps: 30 });
  await manager.mouse.up();
  await expect(division.getByRole("listitem")).toHaveText([xan, una].map(({ name }) => new RegExp(name)));
  await expect(divisionTwo.getByRole("listitem")).toHaveText([vic, wes].map(({ name }) => new RegExp(name)));
  await expect(manager.getByRole("status").filter({ hasText: `${xan.name} moved up to place 1, Division 1.` })).toBeAttached();
  // A drag isn't a tap: nothing's picked once it's dropped.
  await expect(ladderRow(xan.name)).toHaveAttribute("aria-pressed", "false");
  await expect(manager.getByRole("button", { name: pickWords.cancel, exact: true })).toHaveCount(0);
  expect(await cspViolations(manager), "the page's policy blocked nothing").toEqual([]);

  // By finger, as on a phone: a touch held on Xan's name a moment, then moved down to the bottom, back across the
  // line. Playwright's touchscreen only taps, so the touches go through Chrome's DevTools protocol.
  const touch = await managerContext.newCDPSession(manager);
  const touchAt = async (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number): Promise<void> => {
    await touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  };
  await division.evaluate((list) => list.scrollIntoView({ block: "center" }));
  const finger = (await ladderRow(xan.name).boundingBox())!;
  const bottom = (await ladderRow(wes.name).boundingBox())!;
  const x = finger.x + finger.width / 2;
  const fingerAt = finger.y + finger.height / 2;
  await touchAt("touchStart", x, fingerAt);
  await manager.waitForTimeout(400);
  for (let step = 1; step <= 30; step++) {
    await touchAt("touchMove", x, fingerAt + ((bottom.y + bottom.height - 4 - fingerAt) * step) / 30);
  }
  await touchAt("touchEnd", x, bottom.y + bottom.height - 4);
  await expect(division.getByRole("listitem")).toHaveText([una, vic].map(({ name }) => new RegExp(name)));
  await expect(divisionTwo.getByRole("listitem")).toHaveText([wes, xan].map(({ name }) => new RegExp(name)));
  await expect(manager.getByRole("status").filter({ hasText: `${xan.name} moved down to place 4, Division 2.` })).toBeAttached();

  // A swipe that starts on a name, with no hold, scrolls the page and moves nobody. The screen is made short, so the
  // page has room to scroll back up with Vic in its middle.
  await manager.setViewportSize({ width: 360, height: 400 });
  await ladderRow(vic.name).evaluate((row) => row.scrollIntoView({ block: "center" }));
  const swiped = (await ladderRow(vic.name).boundingBox())!;
  const scrolled = await manager.evaluate(() => window.scrollY);
  expect(scrolled, "the page has room to scroll up").toBeGreaterThan(0);
  await touchAt("touchStart", x, swiped.y + swiped.height / 2);
  for (let step = 1; step <= 10; step++) await touchAt("touchMove", x, swiped.y + swiped.height / 2 + step * 15);
  await touchAt("touchEnd", x, swiped.y + swiped.height / 2 + 150);
  await expect.poll(() => manager.evaluate(() => window.scrollY)).toBeLessThan(scrolled);
  await expect(manager.locator("li[data-dnd-dragging]")).toHaveCount(0);
  await expect(division.getByRole("listitem")).toHaveText([una, vic].map(({ name }) => new RegExp(name)));
  await manager.setViewportSize({ width: 360, height: 780 });

  // Back to one Division; then Xan tapped, and Wes tapped, as a keyboard or a screen reader would: Xan takes Wes's
  // place, and focus follows Xan.
  await manager.getByRole("button", { name: leagueStartWords.fewer }).click();
  await ladderRow(xan.name).click();
  await expect(manager.getByRole("button", { name: pickWords.cancel, exact: true })).toBeVisible();
  await ladderRow(wes.name).click();
  await expect(division.getByRole("listitem")).toHaveText([una, vic, xan, wes].map(({ name }) => new RegExp(name)));
  await expect(ladderRow(xan.name)).toBeFocused();
  await manager.getByRole("button", { name: leagueStartWords.leaveNamed(wes.name) }).click();
  await expect(division.getByRole("listitem")).toHaveText([una, vic, xan].map(({ name }) => new RegExp(name)));
  await expect(manager.getByRole("heading", { name: /Division 1 · 3 Teams · 3 Games/ })).toBeVisible();
  await expect(manager.getByRole("list", { name: leagueStartWords.leftOut })).toContainText(wes.name);
  await expectNoSeriousA11yViolations(manager);
  await manager.getByRole("button", { name: leagueStartWords.submit }).click();

  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toContainText(`${league} has started`);
  await expect(manager.getByText("Stage 1 runs 1 Dec 2030 – 31 Dec 2030.")).toBeVisible();
  const inLeague = manager.getByRole("list", { name: leagueManagerWords.inLeague });
  await expect(inLeague.getByRole("listitem").filter({ hasText: una.name })).toContainText("Division 1");
  await expect(inLeague.getByRole("listitem").filter({ hasText: wes.name })).toContainText(leagueWords.missing);
  await expect(inLeague.getByRole("button", { name: /^Remove/ })).toHaveCount(1);
  await managerContext.close();

  await logIn(page, testInfo, una.email);
  await page.goto("/leagues");
  await expect(page.getByRole("region", { name: `${una.name}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `You play ${vic.name} and ${xan.name}, once each`,
  );

  // The ladder: Una's Division marked, with everyone she plays and its three Games; Wes, left out, nowhere.
  await page.getByRole("link", { name: leagueWords.openLabel(league) }).click();
  await expect(page.getByRole("heading", { name: league, level: 1 })).toBeVisible();
  await expect(page.getByRole("status")).toContainText(`You're in Division 1. You play ${vic.name} and ${xan.name}`);
  const divisionOne = page.getByRole("region", { name: leagueWords.division(1) });
  await expect(divisionOne).toContainText("You");
  await expect(divisionOne.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem")).toHaveText([
    new RegExp(`${una.name} v ${vic.name}`),
    new RegExp(`${una.name} v ${xan.name}`),
    new RegExp(`${vic.name} v ${xan.name}`),
  ]);
  await expect(page.getByRole("list", { name: "Ladder" })).not.toContainText(wes.name);
  await expectNoSeriousA11yViolations(page);

  // Another Player on Una's login, not in this League: switching to them says so, rather than "not on the ladder".
  const ladderPage = page.url();
  const child = uniqueName(testInfo, "Una's Child");
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await addAnotherPlayer(page, child);
  await page.goto(ladderPage);
  await page.getByRole("button", { name: switcherWords.switchPlayer }).click();
  await page.getByRole("dialog", { name: switcherWords.title }).getByRole("button", { name: child }).click();
  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", child);
  await expect(page.getByRole("status")).toContainText(`${child} isn't in this league.`);
  await expect(page.getByText("isn't on the ladder")).toHaveCount(0);

  // Wes, left out, is in the League but off its ladder, and is told so.
  const wesContext = await browser.newContext();
  const wesPage = await wesContext.newPage();
  await logIn(wesPage, testInfo, wes.email);
  await wesPage.goto(ladderPage);
  await expect(wesPage.getByRole("status")).toContainText(`${wes.name} isn't on the ladder this Stage.`);
  await wesContext.close();

  const xanContext = await browser.newContext();
  const xanPage = await xanContext.newPage();
  await logIn(xanPage, testInfo, xan.email);
  await xanPage.goto("/leagues");
  await expect(xanPage.getByRole("region", { name: `${xan.name}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `You play ${una.name} and ${vic.name}, once each`,
  );
  await xanContext.close();
});

test("a Player enters a Game's score set by set, and the League sees it on the Game and the ladder", async ({ page, browser }) => {
  // Three sign-ins and several page loads: over the default timeout on a busy real-API run.
  test.slow();
  // Started last month, so its Game can have been played by now; Una above Vic. Starting it is the test above's.
  const scoring = await startedLeague({ name: "Scoring Ladder", players: ["Una Scores", "Vic Scores"] });
  const league = scoring.name;
  const [una, vic] = scoring.players;

  // Una lands on Home: her Game, still to arrange and owing a score, and the deadline. Nothing's scored, so no standing yet.
  await una.signIn(page);
  await page.goto("/");
  const home = page.getByRole("region", { name: league, exact: true });
  const homeGames = page.getByRole("list", { name: gameListWords.arrange.label });
  await expect(homeGames.getByRole("listitem")).toHaveText([new RegExp(`v ${vic.name}${gameStatusWords.pending}${league}`)]);
  await expect(home).toContainText(`${gameListWords.playBy(1)} ${shortDate(scoring.stage.ends)}`);
  await expect(home.getByText(gameListWords.division(1), { exact: true })).toBeVisible();
  await expect(page.getByText("1 score needed")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // She opens the Game from Home: no score yet, and she can enter it.
  await homeGames.getByRole("link", { name: new RegExp(`v ${vic.name}`) }).click();
  await expect(page.getByRole("heading", { name: `${una.name} v ${vic.name}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: resultWords.none.title })).toContainText(resultWords.none.whoEnters);
  await page.getByRole("link", { name: resultWords.none.enter }).click();

  // One set of 6: 6–3, tapped in, on today's date.
  await expect(page.getByRole("heading", { name: scorePageWords.heading.enter, level: 1 })).toBeVisible();
  const save = page.getByRole("button", { name: scoreFormWords.save.enter });
  await expect(save).toBeDisabled();
  const tap = async (side: string, times: number): Promise<void> => {
    const more = gamesOf(page, side).getByRole("button", { name: stepperWords.more });
    for (let i = 0; i < times; i++) await more.click();
  };
  await tap(una.name, 6);
  await tap(vic.name, 3);
  await expect(page.getByLabel(scoreFormWords.soFar)).toHaveText("6–3");
  await expect(page.getByRole("status")).toHaveText(scoreFormWords.verdict.wins(una.name));
  await expectNoSeriousA11yViolations(page);
  await save.click();

  // Saved: the Match screen shows it, with who entered it, and the ladder has it.
  await expect(page.getByRole("status").filter({ hasText: scoreNotices.words.done.enter })).toBeVisible();
  const score = page.getByRole("region", { name: resultWords.score.title });
  await expect(score.getByRole("row").filter({ has: page.getByRole("rowheader") })).toHaveText([
    new RegExp(`${una.name}.*6`),
    new RegExp(`${vic.name}.*3`),
  ]);
  await expect(score).toContainText(`${una.name} ${resultWords.score.won}`);
  await expect(score).toContainText(resultWords.score.enteredBy(una.name));
  await expect(score).toContainText(gameStatusWords.played);
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: gameWords.back.toLadder }).click();
  const games = page.getByRole("list", { name: gameListWords.divisionGames(1) });
  await expect(games.getByRole("listitem")).toHaveText([new RegExp(`${una.name} v ${vic.name}.*6–3$`)]);
  // The Standings follow: one Division, so nobody moves.
  const standings = page
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([new RegExp(`^1${una.name}110\\+3stays$`), new RegExp(`^2${vic.name}101-3stays$`)]);

  // Vic, the other side, sees the same score, and corrects it to 6–4: the history keeps both.
  const ladderUrl = page.url();
  const vicContext = await browser.newContext();
  const vicPage = await vicContext.newPage();
  await vic.signIn(vicPage);
  await vicPage.goto("/");
  // On Vic's Home it's from his side: a loss, his games first. And his standing, as the ladder ranks him.
  await expect(vicPage.getByRole("list", { name: gameListWords.results.label }).getByRole("listitem")).toHaveText([
    new RegExp(`v ${una.name}${gameStatusWords.played}${league}${gameListWords.lost} 3–6`),
  ]);
  await expect(vicPage.getByRole("region", { name: league, exact: true })).toContainText(`${gameListWords.division(1)} · 2nd of 2`);
  await expect(vicPage.getByText(homeWords.none)).toBeVisible();
  await vicPage.goto(ladderUrl);
  await vicPage
    .getByRole("list", { name: gameListWords.divisionGames(1) })
    .getByRole("link")
    .click();
  await expect(vicPage.getByRole("region", { name: resultWords.score.title })).toContainText(resultWords.score.enteredBy(una.name));
  // Read once the Match screen is showing: straight after the click it can still be the ladder's.
  const matchUrl = vicPage.url();
  await expect(vicPage.getByRole("link", { name: resultWords.none.enter })).toHaveCount(0);
  // Una opens the correction form too, before Vic saves his (ADR-0018).
  await page.goto(matchUrl);
  await page.getByRole("link", { name: resultWords.score.correct }).click();
  await expect(page.getByRole("heading", { name: scorePageWords.heading.correct, level: 1 })).toBeVisible();
  await vicPage.getByRole("link", { name: resultWords.score.correct }).click();
  await expect(vicPage.getByRole("heading", { name: scorePageWords.heading.correct, level: 1 })).toBeVisible();
  await expect(vicPage.getByLabel(scoreFormWords.soFar)).toHaveText("6–3");
  await gamesOf(vicPage, vic.name).getByRole("button", { name: stepperWords.more }).click();
  await expect(vicPage.getByLabel(scoreFormWords.soFar)).toHaveText("6–4");
  await vicPage.getByRole("button", { name: scoreFormWords.save.correct }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: scoreNotices.words.done.correct })).toBeVisible();
  await expect(vicPage.getByRole("list", { name: scoreHistoryWords.label }).getByRole("listitem")).toHaveText([
    new RegExp(
      `${vic.name} ${scoreHistoryWords.did.Corrected} .*6–3 · ${scoreHistoryWords.won(una.name)}.*6–4 · ${scoreHistoryWords.won(una.name)}`,
    ),
    new RegExp(`${una.name} ${scoreHistoryWords.did.Entered}`),
  ]);
  await expectNoSeriousA11yViolations(vicPage);

  // Una's form was opened before Vic's correction: saving it is refused, and the form reopens with Vic's score.
  await gamesOf(page, vic.name).getByRole("button", { name: stepperWords.less }).click();
  await expect(page.getByLabel(scoreFormWords.soFar)).toHaveText("6–2");
  await page.getByRole("button", { name: scoreFormWords.save.correct }).click();
  await expect(page.getByRole("note")).toContainText(scoreFormWords.changed.what);
  await expect(page.getByLabel(scoreFormWords.soFar)).toHaveText("6–4");
  await expect(page.getByRole("button", { name: scoreFormWords.save.correct })).toBeDisabled();
  await expectNoSeriousA11yViolations(page);
  await page.goto(ladderUrl);
  await expect(games.getByRole("listitem")).toHaveText([new RegExp(`${una.name} v ${vic.name}.*6–4$`)]);

  // The Manager closes Stage 1: Vic can't change its score any more, the Manager can still override it.
  const managerAgain = await browser.newContext();
  const managerPage = await managerAgain.newPage();
  await scoring.manager.signIn(managerPage);
  await managerPage.goto(scoring.managePage);
  await managerPage.getByRole("link", { name: stageCloseWords.heading(1) }).click();
  await expect(managerPage.getByRole("heading", { name: stageCloseWords.heading(1), level: 1 })).toBeVisible();
  await managerPage.getByRole("button", { name: stageCloseWords.next(1) }).click();
  await expect(managerPage.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toContainText("Stage 2 runs");

  await vicPage.goto(matchUrl);
  await expect(vicPage.getByRole("note")).toContainText(`${resultWords.score.closed("Stage 1")} ${resultWords.score.closedHint}`);
  await expect(vicPage.getByRole("link", { name: resultWords.score.correct })).toHaveCount(0);

  await managerPage.goto(matchUrl);
  await managerPage.getByRole("link", { name: resultWords.score.override }).click();
  await expect(managerPage.getByRole("heading", { name: scorePageWords.heading.override, level: 1 })).toBeVisible();
  // 6–4 becomes 4–6: Vic's win.
  for (let i = 0; i < 2; i++) {
    await gamesOf(managerPage, una.name).getByRole("button", { name: stepperWords.less }).click();
    await gamesOf(managerPage, vic.name).getByRole("button", { name: stepperWords.more }).click();
  }
  await expect(managerPage.getByLabel(scoreFormWords.soFar)).toHaveText("4–6");
  await managerPage.getByRole("button", { name: scoreFormWords.save.override }).click();
  await expect(managerPage.getByRole("status").filter({ hasText: scoreNotices.words.done.override })).toBeVisible();
  await expect(managerPage.getByRole("list", { name: scoreHistoryWords.label }).getByRole("listitem").first()).toContainText(
    scoreHistoryWords.did.Overridden,
  );
  await expect(managerPage.getByRole("region", { name: resultWords.score.title })).toContainText(`${vic.name} ${resultWords.score.won}`);
  await managerAgain.close();
  await vicContext.close();
});

test.describe("with a Player whose name is one long word", () => {
  test.use({ disableAutoSnapshot: true });

  /** Soft, so that one run names every page that is too wide. */
  async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, `sideways scroll on ${where} at 360px`).toBeLessThanOrEqual(0);
  }

  test("a League's Manager pages keep to a phone's width, before its start and after", async ({ page }) => {
    const players = ["Una Narrow", "OpponentWithAnUnusuallyLongUnbrokenName"];
    const [before, after] = await Promise.all([
      unstartedLeague({ name: "Narrow Ladder", players }),
      startedLeague({ name: "Narrow Ladder", players }),
    ]);

    await before.manager.signIn(page);
    await page.goto(before.managePage);
    await expect(page.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(before.players[1].name);
    await expectNoSidewaysScroll(page, "a League's Manager page");
    await page.goto(before.startPage);
    await expect(page.getByRole("button", { name: leagueStartWords.leaveNamed(before.players[1].name) })).toBeVisible();
    await expectNoSidewaysScroll(page, "the Start page");

    // Another League, started, so another Manager.
    await after.manager.signIn(page);
    await page.goto(after.managePage);
    const long = page
      .getByRole("list", { name: leagueManagerWords.inLeague })
      .getByRole("listitem")
      .filter({ hasText: after.players[1].name });
    await expect(long).toContainText("Division 1");
    await expectNoSidewaysScroll(page, "a started League's Manager page");
  });

  test("Home, the ladder, score entry, the Match screen and Profiles keep to a phone's width", async ({ page, browser }) => {
    const narrow = await startedLeague({ name: "Narrow Ladder", players: ["Una Narrow", "OpponentWithAnUnusuallyLongUnbrokenName"] });
    const league = narrow.name;
    const [una, long] = narrow.players;

    // Home: her Game's opponent wraps inside its card, so nothing is wider than the screen.
    await una.signIn(page);
    await page.goto("/");
    const home = page.getByRole("region", { name: league, exact: true });
    await expect(page.getByRole("list", { name: gameListWords.arrange.label })).toContainText(long.name);
    await expectNoSidewaysScroll(page, "Home");
    // "Your availability": a line of its own below the Stage's deadline, so a phone doesn't break it in two beside it.
    const deadline = (await home.locator("p", { hasText: gameListWords.playBy(1) }).boundingBox())!;
    const availability = (await home.getByRole("link", { name: arrangeWords.yourAvailability }).boundingBox())!;
    expect(availability.y).toBeGreaterThanOrEqual(deadline.y + deadline.height - 1);

    // The ladder: each Division's card is the column's width, not the longest word's.
    await home.getByRole("link", { name: gameListWords.ladder }).click();
    await expect(page.getByRole("heading", { name: league, level: 1 })).toBeVisible();
    const division = (await page.locator('ol[aria-label="Ladder"] > li').first().boundingBox())!;
    const content = await page.getByRole("main").evaluate((main) => {
      const { paddingLeft, paddingRight } = getComputedStyle(main);
      return main.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
    });
    expect(division.width).toBeLessThanOrEqual(content + 1);
    await expectNoSidewaysScroll(page, "the ladder");

    const standings = page.getByRole("table", { name: standingsWords.caption(1) });
    const ladderUrl = page.url();

    // The Match screen, before a score and after the long name's own: it entered and won.
    const longContext = await browser.newContext();
    const longPage = await longContext.newPage();
    await long.signIn(longPage);
    await longPage.goto(ladderUrl);
    await longPage
      .getByRole("list", { name: gameListWords.divisionGames(1) })
      .getByRole("link")
      .click();
    await expect(longPage.getByRole("region", { name: resultWords.none.title })).toBeVisible();
    await expectNoSidewaysScroll(longPage, "the Match screen without a score");
    const matchUrl = longPage.url();
    await longPage.goto(`${matchUrl}/score`);
    const save = longPage.getByRole("button", { name: scoreFormWords.save.enter });
    for (const [side, games] of [
      [una.name, 3],
      [long.name, 6],
    ] as const) {
      const more = gamesOf(longPage, side).getByRole("button", { name: stepperWords.more });
      for (let i = 0; i < games; i++) await more.click();
    }
    await expect(longPage.getByLabel(scoreFormWords.soFar)).toHaveText(/^(3–6|6–3)$/);
    await expectNoSidewaysScroll(longPage, "score entry");
    // Stopped early: the two names side by side, to say who won.
    const stopped = longPage.getByRole("switch", { name: scoreFormWords.retirement.switch });
    await stopped.check();
    await expect(longPage.getByRole("group", { name: scoreFormWords.retirement.whoWon })).toContainText(long.name);
    await expectNoSidewaysScroll(longPage, "score entry for a retirement");
    await stopped.uncheck();
    await save.click();
    await expect(longPage.getByRole("status").filter({ hasText: scoreNotices.words.done.enter })).toBeVisible();
    await expect(longPage.getByRole("region", { name: resultWords.score.title })).toContainText(`${long.name} ${resultWords.score.won}`);
    await expect(longPage.getByRole("list", { name: scoreHistoryWords.label })).toContainText(
      `${long.name} ${scoreHistoryWords.did.Entered}`,
    );
    await expectNoSidewaysScroll(longPage, "the Match screen with a score");

    await longPage.goto("/profiles");
    const editButton = longPage.getByRole("button", { name: profileWords.players.edit.title(long.name) });
    const edit = (await editButton.boundingBox())!;
    const card = (await longPage.locator("section").filter({ has: editButton }).boundingBox())!;
    expect(edit.x + edit.width).toBeLessThanOrEqual(card.x + card.width);
    await expectNoSidewaysScroll(longPage, "Profiles");
    // Your usual week, with a window's two time boxes showing.
    await longPage.getByRole("link", { name: usualWeekWords.title }).click();
    await longPage.getByRole("group", { name: "Monday" }).getByText(usualWeekWords.window).click();
    await expect(longPage.getByLabel(availabilityWords.fromFor("Monday"))).toBeVisible();
    await expectNoSidewaysScroll(longPage, usualWeekWords.title);
    // Your availability in the League, with a picked day open at a time of its own.
    await longPage.goto(`${ladderUrl}/availability`);
    await longPage.locator('input[name="dates"]:not([disabled])').first().locator("xpath=..").click();
    await longPage
      .getByRole("button", { name: /^Change / })
      .first()
      .click();
    await longPage.getByRole("list", { name: availabilityWords.days }).getByText("From – to").first().click();
    await expectNoSidewaysScroll(longPage, "your availability in the League");
    await longContext.close();

    // The ladder again, with its standings filled in.
    await page.goto(ladderUrl);
    await expect(standings.getByRole("row").filter({ hasText: long.name })).toContainText("stays");
    await expectNoSidewaysScroll(page, "the ladder with a score");
  });
});

test("a Manager settles Games nobody scored from the to-do list: records one, marks one not played", async ({ page }) => {
  const settling = await startedLeague({ name: "Settling Ladder", players: ["Ada Settles", "Ben Settles", "Cy Settles"] });
  const [ada, ben, cy] = settling.players;
  const leaguePage = settling.managePage;

  await settling.manager.signIn(page);
  await page.goto(leaguePage);

  // Three Games, none scored: all on the to-do list.
  const toDo = page.getByRole("region", { name: leagueManagerWords.todo }).getByRole("list", { name: leagueManagerWords.unscored });
  await expect(toDo.getByRole("listitem")).toHaveText([
    new RegExp(`${ada.name} v ${ben.name}`),
    new RegExp(`${ada.name} v ${cy.name}`),
    new RegExp(`${ben.name} v ${cy.name}`),
  ]);
  await expectNoSeriousA11yViolations(page);

  // Ada v Ben: the Manager records it.
  // The whole row opens the game, its Division read out.
  const first = toDo.getByRole("listitem").first();
  await first.getByRole("link", { name: `Division 1 ${ada.name} v ${ben.name} Settle`, exact: true }).click({ position: { x: 5, y: 5 } });
  await expect(page.getByRole("button", { name: resultWords.none.markNotPlayed })).toBeVisible();
  await expectButtonsApart(page, "the Match screen, for its manager");
  await page.getByRole("link", { name: resultWords.none.record }).click();
  await expect(page.getByRole("heading", { name: scorePageWords.heading.record, level: 1 })).toBeVisible();
  await expectButtonsApart(page, "score entry");
  const more = gamesOf(page, ada.name).getByRole("button", { name: stepperWords.more });
  for (let i = 0; i < 6; i++) await more.click();
  await page.getByRole("button", { name: scoreFormWords.save.record }).click();
  await expect(page.getByRole("status").filter({ hasText: scoreNotices.words.done.record })).toBeVisible();
  await expect(page.getByRole("region", { name: resultWords.score.title })).toContainText("recorded by a manager");

  // Ada v Cy: marked not played, undone, and marked again.
  await page.goto(leaguePage);
  await toDo.getByRole("listitem").filter({ hasText: cy.name }).first().getByRole("link", { name: leagueManagerWords.settle }).click();
  await page.getByRole("button", { name: resultWords.none.markNotPlayed }).click();
  await expect(page.getByRole("region", { name: resultWords.notPlayed.title })).toBeVisible();
  await page.getByRole("button", { name: resultWords.notPlayed.undo }).click();
  await expect(page.getByRole("region", { name: resultWords.none.title })).toBeVisible();
  await page.getByRole("button", { name: resultWords.none.markNotPlayed }).click();
  await expect(page.getByRole("region", { name: resultWords.notPlayed.title })).toBeVisible();

  // The ladder shows both; only Ben v Cy is left to settle.
  await page.getByRole("link", { name: gameWords.back.toLadder }).click();
  await expect(page.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem")).toHaveText([
    new RegExp(`${ada.name} v ${ben.name}.*6–0$`),
    new RegExp(`${ada.name} v ${cy.name}.*${gameStatusWords.void}`),
    new RegExp(`${ben.name} v ${cy.name}.*${gameListWords.notPlayedYet}`),
  ]);
  await page.goto(leaguePage);
  await expect(toDo.getByRole("listitem")).toHaveText([new RegExp(`${ben.name} v ${cy.name}`)]);
});

test("a Manager closes a Stage: the top goes up, the bottom down, a tie they order, a Team waiting joins, and Stage 2 opens; a score changed meanwhile is caught", async ({
  page,
}) => {
  // Ed waits off the ladder; the rest play in two Divisions of two. Abe beat Bo 6–0; Cat v Di wasn't played, so who
  // goes up from Division 2 is the Manager's to order. Its Stages run a year, so Stage 1's deadline is far off.
  const closing = await startedLeague({
    name: "Closing Ladder",
    players: ["Abe Closes", "Bo Closes", "Cat Closes", "Di Closes", "Ed Closes"],
    divisions: [2, 2],
    leftOut: 1,
    settled: { recorded: 1, notPlayed: 1 },
  });
  const [abe, bo, cat, di, ed] = closing.players;
  const leaguePage = closing.managePage;
  // Stage 2's dates, worked out from Stage 1's: a week later than proposed (the day after Stage 1 ends), about a year.
  const daysAfter = (day: string, days: number): string =>
    new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const nextStarts = daysAfter(closing.stage.ends, 8);
  const nextEnds = daysAfter(nextStarts, 365);

  await closing.manager.signIn(page);
  await page.goto(leaguePage);
  const toDo = page.getByRole("region", { name: leagueManagerWords.todo });
  await expect(toDo.getByRole("list", { name: leagueManagerWords.ties })).toContainText(`Division 2: ${cat.name}, ${di.name}`);

  // The close screen: Abe stays, Bo goes down; the Manager puts Di above Cat, and ticks Ed.
  await toDo.getByRole("link", { name: stageCloseWords.heading(1) }).click();
  await expect(page.getByRole("heading", { name: stageCloseWords.heading(1), level: 1 })).toBeVisible();
  const divisionOne = page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem");
  const divisionTwo = page.getByRole("list", { name: "Division 2 order" }).getByRole("listitem");
  await expect(divisionOne).toHaveText([new RegExp(`${abe.name}.*stays`), new RegExp(`${bo.name}.*▼ to Division 2`)]);
  const orderAndTick = async (): Promise<void> => {
    await page.getByRole("button", { name: `Move ${di.name} up` }).click();
    await expect(divisionTwo).toHaveText([new RegExp(`${di.name}.*▲ to Division 1`), new RegExp(`${cat.name}.*stays`)]);
    await page.getByRole("checkbox", { name: ed.name }).check();
  };
  await orderAndTick();
  // Stage 2 a week later than proposed.
  await page.getByLabel(stageCloseWords.starts).fill(nextStarts);
  await page.getByLabel(stageCloseWords.end).fill(nextEnds);
  await expectNoSeriousA11yViolations(page);

  // Meanwhile Abe v Bo is overridden, in another tab: Bo won it after all.
  const otherTab = await page.context().newPage();
  await otherTab.goto(leaguePage);
  await otherTab.getByRole("link", { name: leagueManagerWords.ladder }).click();
  await otherTab
    .getByRole("list", { name: gameListWords.divisionGames(1) })
    .getByRole("link")
    .click();
  await otherTab.getByRole("link", { name: resultWords.score.override }).click();
  const abeLess = gamesOf(otherTab, abe.name).getByRole("button", { name: stepperWords.less });
  const boMore = gamesOf(otherTab, bo.name).getByRole("button", { name: stepperWords.more });
  for (let i = 0; i < 6; i++) await abeLess.click();
  for (let i = 0; i < 6; i++) await boMore.click();
  await expect(otherTab.getByLabel(scoreFormWords.soFar)).toHaveText("0–6");
  await otherTab.getByRole("button", { name: scoreFormWords.save.override }).click();
  await expect(otherTab.getByRole("status").filter({ hasText: scoreNotices.words.done.override })).toBeVisible();
  await otherTab.close();

  // Closing on what the screen showed is refused; it reloads as things now stand, the order and ticks afresh.
  await page.getByRole("button", { name: stageCloseWords.next(1) }).click();
  await expect(page.getByRole("alert").filter({ hasText: closeNotices.words.refused["standings-changed"].description })).toBeVisible();
  await expect(divisionOne).toHaveText([new RegExp(`${bo.name}.*stays`), new RegExp(`${abe.name}.*▼ to Division 2`)]);
  await expect(page.getByRole("checkbox", { name: ed.name })).not.toBeChecked();
  // The dates don't depend on the scores: they stay as typed.
  await expect(page.getByLabel(stageCloseWords.starts)).toHaveValue(nextStarts);
  await expect(page.getByLabel(stageCloseWords.end)).toHaveValue(nextEnds);
  await orderAndTick();
  // The Manager moves Stage 2's start back into Stage 1, its last day, by mistake: the API refuses it, and both
  // dates keep what they typed.
  await page.getByLabel(stageCloseWords.starts).fill(closing.stage.ends);
  await page.getByRole("button", { name: stageCloseWords.next(1) }).click();
  await expect(page.getByText(/The next Stage starts after this one ends/)).toBeVisible();
  await expect(page.getByLabel(stageCloseWords.starts)).toHaveValue(closing.stage.ends);
  await expect(page.getByLabel(stageCloseWords.end)).toHaveValue(nextEnds);
  await page.getByLabel(stageCloseWords.starts).fill(nextStarts);
  await page.getByRole("button", { name: stageCloseWords.next(1) }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toContainText(
    `Stage 1 is closed, and Stage 2 runs ${shortDate(nextStarts)} – ${shortDate(nextEnds)}.`,
  );

  // Stage 2's ladder: Bo and Di; then Abe, Cat and Ed, each pair with a Game to play.
  await page.getByRole("link", { name: leagueManagerWords.ladder }).click();
  const standings = (n: number): Locator =>
    page
      .getByRole("table", { name: `Division ${n} standings` })
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader") });
  await expect(standings(1)).toHaveText([new RegExp(bo.name), new RegExp(di.name)]);
  await expect(standings(2)).toHaveText([new RegExp(abe.name), new RegExp(cat.name), new RegExp(ed.name)]);
  await expect(page.getByRole("list", { name: gameListWords.divisionGames(2) }).getByRole("listitem")).toHaveCount(3);
});

test("a Manager moves a Team to another Division mid-Stage, not a withdrawn one, and can't leave a Division with one playing", async ({
  page,
}) => {
  // Two Divisions: Al and Bea, then Cy, Di and Em. Di v Em, the last Game, isn't going to be played. Its Stage runs a
  // year, so its deadline is far off.
  const moving = await startedLeague({
    name: "Moving Ladder",
    players: ["Al Moves", "Bea Moves", "Cy Moves", "Di Moves", "Em Moves"],
    divisions: [2, 3],
    settled: { notPlayed: 1 },
  });
  const [al, bea, cy, di, em] = moving.players;
  // The one marked not played must be Di v Em: on any other, the check on Em's return would pass and prove nothing.
  const voided = moving.games.filter((game) => game.settled === "not played");
  expect(voided.map((game) => game.sides.map((side) => side[0].players[0].name))).toEqual([[di.name, em.name]]);
  const leaguePage = moving.managePage;

  // Em moves up: the bottom of Division 1, playing Al and Bea.
  await moving.manager.signIn(page);
  await page.goto(leaguePage);
  const move = page.getByRole("region", { name: leagueManagerWords.moveTeam });
  const moveTo = async (team: string, from: number, to: number): Promise<void> => {
    await move.getByLabel(leagueManagerWords.team).selectOption({ label: leagueManagerWords.inDivision({ team, division: from }) });
    await move.getByLabel(leagueManagerWords.destination).selectOption({ label: leagueManagerWords.division(to) });
    await move.getByRole("button", { name: leagueManagerWords.move }).click();
  };
  await moveTo(em.name, 2, 1);
  await expect(move.getByRole("status")).toContainText(`${em.name} is in Division 1 now`);
  await expectNoSeriousA11yViolations(page);

  // Division 2 has two left: Di can't leave it.
  await moveTo(di.name, 2, 1);
  await expect(move.getByRole("alert")).toContainText("That would leave its Division with one Team still playing.");

  // Em goes back: a new Game against Di, waiting for a score, not the one marked not played.
  await moveTo(em.name, 1, 2);
  await expect(move.getByRole("status")).toContainText(`${em.name} is in Division 2 now`);
  await page.getByRole("link", { name: leagueManagerWords.ladder }).click();
  await expect(page.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem")).toHaveText([
    new RegExp(`${al.name} v ${bea.name}`),
  ]);
  await expect(page.getByRole("list", { name: gameListWords.divisionGames(2) }).getByRole("listitem")).toHaveText([
    new RegExp(`${cy.name} v ${di.name}.*${gameListWords.notPlayedYet}`),
    new RegExp(`${cy.name} v ${em.name}.*${gameListWords.notPlayedYet}`),
    new RegExp(`${di.name} v ${em.name}.*${gameListWords.notPlayedYet}`),
  ]);

  // A withdrawn Team stays in its place until the close. Em withdraws in another tab while this one has her
  // picked: the move is refused in words of its own, and then she isn't offered.
  await page.goto(leaguePage);
  await move.getByLabel(leagueManagerWords.team).selectOption({ label: leagueManagerWords.inDivision({ team: em.name, division: 2 }) });
  await move.getByLabel(leagueManagerWords.destination).selectOption({ label: leagueManagerWords.division(1) });
  const otherTab = await page.context().newPage();
  await otherTab.goto(leaguePage);
  const emRow = otherTab.getByRole("list", { name: leagueManagerWords.inLeague }).getByRole("listitem").filter({ hasText: em.name });
  await emRow.getByRole("button", { name: leagueManagerWords.withdrawNamed(em.name) }).click();
  await otherTab.getByRole("button", { name: leagueManagerWords.leave }).click();
  await expect(emRow).toContainText(withdrawalWords.withdrawn);
  await otherTab.close();
  await move.getByRole("button", { name: leagueManagerWords.move }).click();
  await expect(move.getByRole("alert")).toContainText("That Team has withdrawn, so it stays where it is until the Stage closes.");
  await expect(move.getByLabel(leagueManagerWords.team).locator("option", { hasText: em.name })).toHaveCount(0);
  await expect(move.getByLabel(leagueManagerWords.team).locator("option", { hasText: di.name })).toHaveCount(1);

  // Em doesn't count toward the two a Division keeps: Di can't leave Cy the only one still playing.
  await moveTo(di.name, 2, 1);
  await expect(move.getByRole("alert")).toContainText("That would leave its Division with one Team still playing.");
});

test("a Player can't open a Manager's League pages", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await page.goto("/manage/leagues/new");
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();
});

test("a Manager starts a Foursomes League in Divisions of 4, and each Player banks their pair's games", async ({ page }, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Foursomes");
  const players = ["Ann Four", "Bob Four", "Cat Four", "Dan Four", "Eve Four"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `four-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [ann, bob, cat, dan, eve] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  await createLeague(page, league, "Foursomes", datesFor("under way"));
  for (const { name, email } of players) {
    await page.getByLabel(leagueManagerWords.player, { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: leagueManagerWords.add }).click();
    await expect(page.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(name);
  }

  // Five: one Division of 4, and Eve below it, to leave out before it can start.
  await page.getByRole("link", { name: leagueManagerWords.start }).click();
  await expect(page.getByRole("list", { name: "Division 1" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: /Not in a Division · leave out 1, or add 3 more/ })).toBeVisible();
  const confirm = page.getByRole("button", { name: leagueStartWords.submit });
  await expect(confirm).toBeDisabled();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: leagueStartWords.leaveNamed(eve.name) }).click();
  await confirm.click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();
  // Nobody moves Division mid-Stage in Foursomes.
  await expect(page.getByRole("region", { name: leagueManagerWords.moveTeam })).toHaveCount(0);

  // The ladder: 3 Games of rotating pairs.
  await page.getByRole("link", { name: leagueManagerWords.ladder }).click();
  const games = page.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem");
  await expect(games).toHaveText([
    new RegExp(`^${ann.name} & ${bob.name} v ${cat.name} & ${dan.name}`),
    new RegExp(`^${ann.name} & ${cat.name} v ${bob.name} & ${dan.name}`),
    new RegExp(`^${ann.name} & ${dan.name} v ${bob.name} & ${cat.name}`),
  ]);

  // Ann and Dan win 6–3: each of them banks 6, Bob and Cat 3.
  await games.nth(2).getByRole("link").click();
  await expect(page.getByRole("heading", { name: `${ann.name} & ${dan.name} v ${bob.name} & ${cat.name}`, level: 1 })).toBeVisible();
  await page.getByRole("link", { name: resultWords.none.record }).click();
  const tap = async (side: string, times: number): Promise<void> => {
    const more = gamesOf(page, side).getByRole("button", { name: stepperWords.more });
    for (let i = 0; i < times; i++) await more.click();
  };
  await tap(`${ann.name} & ${dan.name}`, 6);
  await tap(`${bob.name} & ${cat.name}`, 3);
  await page.getByRole("button", { name: scoreFormWords.save.record }).click();
  await expect(page.getByRole("status").filter({ hasText: scoreNotices.words.done.record })).toBeVisible();
  await page.getByRole("link", { name: gameWords.back.toLadder }).click();
  const standings = page
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([
    new RegExp(`^=1${ann.name}16`),
    new RegExp(`^=1${dan.name}16`),
    new RegExp(`^=3${bob.name}13`),
    new RegExp(`^=3${cat.name}13`),
  ]);
  await expect(page.getByText(/^Ranked by games banked/)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // The Manager's to-do names the other two Games by their pairs; the first pair wins each 6–0.
  await page.goto(leaguePage);
  const unscored = page.getByRole("region", { name: leagueManagerWords.todo }).getByRole("list", { name: leagueManagerWords.unscored });
  for (const [winners, losers] of [
    [`${ann.name} & ${bob.name}`, `${cat.name} & ${dan.name}`],
    [`${ann.name} & ${cat.name}`, `${bob.name} & ${dan.name}`],
  ]) {
    await unscored
      .getByRole("listitem")
      .filter({ hasText: `${winners} v ${losers}` })
      .getByRole("link", { name: leagueManagerWords.settle })
      .click();
    await page.getByRole("link", { name: resultWords.none.record }).click();
    await tap(winners, 6);
    await page.getByRole("button", { name: scoreFormWords.save.record }).click();
    await expect(page.getByRole("status").filter({ hasText: scoreNotices.words.done.record })).toBeVisible();
    await page.goto(leaguePage);
  }

  // The close screen gives each Player's games banked: Ann 6+6+6, Bob 6+0+3, Cat 0+6+3, Dan 0+0+6. One Division: nobody moves.
  await page
    .getByRole("region", { name: leagueManagerWords.todo })
    .getByRole("link", { name: stageCloseWords.heading(1) })
    .click();
  await expect(page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem")).toHaveText([
    new RegExp(`${ann.name}.*18 games`),
    new RegExp(`${bob.name}.*9 games`),
    new RegExp(`${cat.name}.*9 games`),
    new RegExp(`${dan.name}.*6 games`),
  ]);
  await expectNoSeriousA11yViolations(page);
});

test("Foursomes Players level for last say who goes down, and the close screen keeps it", async ({ page, browser }) => {
  // Two Divisions of 4, every Game recorded by the Manager: the first place's pair wins each 6–0. Ann and Eve 18; Bob,
  // Cat and Dan level for last on 6, which sends one down.
  const ties = await startedLeague({
    name: "Foursomes Ties",
    type: "Foursomes",
    players: ["Ann Tie", "Bob Tie", "Cat Tie", "Dan Tie", "Eve Tie", "Fay Tie", "Gus Tie", "Hal Tie"],
    divisions: [4, 4],
    settled: { recorded: 6 },
  });
  const [, bob, cat, dan] = ties.players;

  // Cat, one of the three, says Bob goes down, though ladder order would send Dan.
  const catContext = await browser.newContext();
  const catPage = await catContext.newPage();
  await cat.signIn(catPage);
  await catPage.goto(ties.ladderPage);
  const ask = catPage.getByRole("group", { name: tieWords.legend({ direction: tieWords.down, division: 1 }) });
  await expect(ask).toContainText(`${bob.name}, ${cat.name} and ${dan.name} are level on games.`);
  await expectNoSeriousA11yViolations(catPage);
  await ask.getByRole("radio", { name: bob.name }).check();
  await catPage.getByRole("button", { name: tieWords.save }).click();
  await expect(catPage.getByText(`${cat.name} said ${bob.name} goes down.`)).toBeVisible();
  const standings = catPage
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: catPage.getByRole("rowheader") });
  await expect(standings.last()).toHaveText(new RegExp(`${bob.name}.*▼ down`));
  await catContext.close();

  // The Manager's close screen keeps their order, Bob last, and says so; nothing holds the Stage now.
  await ties.manager.signIn(page);
  await page.goto(ties.managePage);
  await page
    .getByRole("region", { name: leagueManagerWords.todo })
    .getByRole("link", { name: stageCloseWords.heading(1) })
    .click();
  await expect(page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem").last()).toHaveText(
    new RegExp(`${bob.name}.*6 games · the players say down`),
  );
});

test("two Players say when they're free, see the time that suits both, and agree the Date, start time and court", async ({
  page,
  browser,
}) => {
  // Three sign-ins and several page loads: over the default timeout on a busy real-API run.
  test.slow();
  // Its one Stage is the next December wholly ahead: every day of it is still to come, whenever this runs, and on
  // Greenwich time, so 19:00 there is 19:00 UTC in a calendar file.
  const arranging = await startedLeague({ name: "Arranging", players: ["Una Arr", "Vic Arr"], stage: "to come" });
  const league = arranging.name;
  const [una, vic] = arranging.players;
  const ladder = arranging.ladderPage;

  // The days they pick: the Stage's first Tuesday, and the four after it, all in December.
  const first = new Date(`${arranging.stage.starts}T00:00:00Z`);
  const dayAfter = (days: number): Date => new Date(first.getTime() + (((2 - first.getUTCDay() + 7) % 7) + days) * 86_400_000);
  const [tue, wed, thu, fri, sat] = [0, 1, 2, 3, 4].map(dayAfter);
  /** As the calendar labels a day's box: "Thursday 12 December". */
  const named = (day: Date): string => day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  /** As the list of days and the Game say it: "Thu 12 Dec". */
  const short = (day: Date): string =>
    day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const isoThu = thu.toISOString().slice(0, 10);

  // The day's box is visually hidden: a person taps the day it labels.
  const tick = (who: Page, day: string): Promise<void> => who.getByRole("checkbox", { name: day }).locator("xpath=..").click();
  // A listed day's own window, behind its "Change".
  const ownTime = async (who: Page, day: string, from: string, to: string): Promise<void> => {
    await who.getByRole("button", { name: availabilityWords.editDay(day) }).click();
    await who.getByRole("group", { name: day }).getByText("From – to").click();
    await who.getByLabel(availabilityWords.fromFor(day)).fill(from);
    await who.getByLabel(availabilityWords.toFor(day)).fill(to);
  };
  const save = async (who: Page): Promise<void> => {
    // Its own answer, not just "Got it!": after the first save that's on the page already, so a second save would
    // seem done at once, and what follows (a reload) could cut it short.
    const answered = who.waitForResponse(
      (response) => response.request().method() === "POST" && "next-action" in response.request().headers(),
    );
    await who.getByRole("button", { name: availabilityWords.save }).click();
    await answered;
    await expect(who.getByRole("status").filter({ hasText: "Got it!" })).toBeVisible();
  };
  const days = (who: Page): Locator => who.getByRole("list", { name: availabilityWords.days }).getByRole("listitem");

  // Una's default times, on her profile: Thursday evenings. They don't make any day free.
  const unaContext = await browser.newContext();
  const unaPage = await unaContext.newPage();
  await una.signIn(unaPage);
  await unaPage.goto("/profiles");
  await unaPage.getByRole("link", { name: usualWeekWords.title }).click();
  await expect(unaPage.getByRole("heading", { name: usualWeekWords.title, level: 1 })).toBeVisible();
  await unaPage.getByRole("group", { name: "Thursday" }).getByText(usualWeekWords.window).click();
  await unaPage.getByLabel(availabilityWords.fromFor("Thursday")).fill("18:00");
  await unaPage.getByLabel(availabilityWords.toFor("Thursday")).fill("22:00");
  await unaPage.getByRole("button", { name: usualWeekWords.submit }).click();
  await expect(unaPage.getByRole("status").filter({ hasText: weekNotices.words.done.saved })).toBeVisible();
  await expectNoSeriousA11yViolations(unaPage);

  // She picks the Tuesday and the Thursday: each takes its default.
  await unaPage.goto(`${ladder}/availability`);
  await expect(unaPage.getByRole("heading", { name: availabilityWords.title, level: 1 })).toBeVisible();
  await expect(unaPage.getByText("Mon–Wed any time · Thu 18:00–22:00 · Fri–Sun any time")).toBeVisible();
  await expect(days(unaPage)).toHaveCount(0);
  await tick(unaPage, named(tue));
  await tick(unaPage, named(thu));
  await expect(days(unaPage)).toHaveText([new RegExp(`^${short(tue)} · any time usual`), new RegExp(`^${short(thu)} · 18:00–22:00 usual`)]);
  await save(unaPage);
  // Saved, the page starts afresh from what was saved; a second save there keeps it, and a day's own time
  // survives its row being folded away.
  await tick(unaPage, named(wed));
  await ownTime(unaPage, named(wed), "09:00", "11:00");
  await unaPage.getByRole("button", { name: availabilityWords.doneDay(named(wed)) }).click();
  await save(unaPage);
  await unaPage.reload();
  await expect(days(unaPage)).toHaveText([
    new RegExp(`^${short(tue)} · any time usual`),
    new RegExp(`^${short(wed)} · 09:00–11:00 changed`),
    new RegExp(`^${short(thu)} · 18:00–22:00 usual`),
  ]);
  await expectNoSeriousA11yViolations(unaPage);

  // Vic: a window that ends before it starts saves nothing, and the day says so.
  const vicContext = await browser.newContext();
  const vicPage = await vicContext.newPage();
  await vic.signIn(vicPage);
  await vicPage.goto(`${ladder}/availability`);
  await tick(vicPage, named(sat));
  await ownTime(vicPage, named(sat), "20:00", "18:00");
  await vicPage.getByRole("button", { name: availabilityWords.save }).click();
  await expect(vicPage.getByLabel(availabilityWords.toFor(named(sat)))).toHaveAccessibleDescription(availabilityWords.problem.order);
  // The message moves the button as it shows, and the press still reaches it.
  await expect(vicPage.getByLabel(availabilityWords.toFor(named(sat)))).toBeFocused();
  await vicPage.reload();
  await expect(vicPage.getByRole("checkbox", { name: named(sat) })).not.toBeChecked();
  // He picks the Thursday from 19:00 to 23:00, and the Friday at his default, any time.
  await tick(vicPage, named(thu));
  await ownTime(vicPage, named(thu), "19:00", "23:00");
  await tick(vicPage, named(fri));
  await save(vicPage);

  // Vic opens their Game: the Thursday suits both from 19:00 to 22:00, and the form starts there.
  await vicPage.goto(ladder);
  await vicPage
    .getByRole("list", { name: gameListWords.divisionGames(1) })
    .getByRole("link")
    .click();
  const when = vicPage.getByRole("region", { name: arrangeWords.title });
  await expect(when.getByRole("list", { name: arrangeWords.shared.title }).getByRole("listitem")).toHaveText([
    `${short(thu)}, 19:00–22:00`,
  ]);
  await expect(when.getByLabel(arrangeWords.date.label)).toHaveValue(isoThu);
  await expect(when.getByLabel(arrangeWords.start.label)).toHaveValue("19:00");
  // A date needs a start time; tapping a day fills in both.
  await when.getByLabel(arrangeWords.date.label).fill("");
  await when.getByRole("button", { name: `${short(thu)}, 19:00–22:00` }).click();
  await expect(when.getByLabel(arrangeWords.date.label)).toHaveValue(isoThu);
  await when.getByLabel(arrangeWords.start.label).fill("");
  await when.getByRole("button", { name: arrangeWords.save }).click();
  await expect(vicPage.getByRole("alert").filter({ hasText: arrangementNotices.words.refused.time })).toBeVisible();
  // A court note with a semicolon and a comma, which a calendar file must escape.
  await vicPage.getByRole("region", { name: arrangeWords.title }).getByLabel(arrangeWords.court.label).fill("6; astro, back");
  await vicPage.getByRole("region", { name: arrangeWords.title }).getByRole("button", { name: arrangeWords.save }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: arrangementNotices.words.done.arranged })).toBeVisible();
  await expect(vicPage.getByRole("region", { name: arrangeWords.title }).getByRole("note")).toHaveText(
    `${arrangeWords.agreedFor(`${short(thu)}, 19:00 · 6; astro, back`)}, ${arrangeWords.setBy(vic.name)}`,
  );
  await expectNoSeriousA11yViolations(vicPage);
  const vicGame = vicPage.url();

  // The calendar file: an hour from 19:00 on the Thursday (GMT, so the same in UTC), named for both, at the court.
  const [download] = await Promise.all([
    vicPage.waitForEvent("download"),
    vicPage.getByRole("link", { name: arrangeWords.addToCalendar }).click(),
  ]);
  const calendar = readFileSync((await download.path())!, "utf8");
  expect(download.suggestedFilename()).toBe(`game-${isoThu}.ics`);
  const thuInUtc = isoThu.replaceAll("-", "");
  expect(calendar).toContain(`DTSTART:${thuInUtc}T190000Z\r\nDTEND:${thuInUtc}T200000Z\r\n`);
  expect(calendar).toContain(`SUMMARY:${gameWords.calendar.title([una.name, vic.name])}\r\n`);
  expect(calendar).toContain("LOCATION:6\\; astro\\, back\r\n");
  // Every line within 75 octets; the description, folded, reads whole once unfolded.
  expect(calendar.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  const description = gameWords.calendar.description({ league, club: "Riverside Tennis Club", division: 1, stage: 1 });
  expect(calendar.replaceAll("\r\n ", "")).toContain(`DESCRIPTION:${description.replaceAll(",", "\\,")}\r\n`);

  // Una sees it on Home and on the ladder.
  await unaPage.goto("/");
  await expect(unaPage.getByRole("list", { name: gameListWords.play.label })).toContainText(
    `${league}${arrangeWords.agreedFor(`${short(thu)}, 19:00 · 6; astro, back`)}`,
  );
  await unaPage.goto(ladder);
  await expect(unaPage.getByRole("list", { name: gameListWords.divisionGames(1) })).toContainText(
    arrangeWords.agreedFor(`${short(thu)}, 19:00 · 6; astro, back`),
  );
  await unaContext.close();

  // Vic clears the date: nothing is agreed now, and the message says so.
  await vicPage.getByRole("region", { name: arrangeWords.title }).getByLabel(arrangeWords.date.label).fill("");
  await vicPage.getByRole("region", { name: arrangeWords.title }).getByLabel(arrangeWords.start.label).fill("");
  await vicPage.getByRole("region", { name: arrangeWords.title }).getByRole("button", { name: arrangeWords.change }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: arrangementNotices.words.done.unarranged })).toBeVisible();
  await expect(
    vicPage.getByRole("region", { name: arrangeWords.title }).getByRole("link", { name: arrangeWords.addToCalendar }),
  ).toHaveCount(0);

  // While Vic still has the form open, the Manager marks the Game not played: Vic's change is refused, in words about arranging.
  await arranging.manager.signIn(page);
  await page.goto(vicGame);
  await page.getByRole("button", { name: resultWords.none.markNotPlayed }).click();
  await expect(page.getByRole("region", { name: resultWords.notPlayed.title })).toBeVisible();
  await vicPage.getByRole("region", { name: arrangeWords.title }).getByRole("button", { name: arrangeWords.save }).click();
  await expect(vicPage.getByRole("alert").filter({ hasText: arrangementNotices.words.refused["not-played"] })).toBeVisible();
  await vicContext.close();
});

test("a Player asks to leave and takes it back, a Manager declines one and accepts another, withdraws a Team directly, and the close takes both off the ladder", async ({
  page,
  browser,
}) => {
  // Three sign-ins and several page loads: over the default timeout on a busy real-API run.
  test.slow();
  const leaving = await startedLeague({ name: "Leaving Ladder", players: ["Una Leaves", "Vic Leaves", "Wes Leaves", "Xan Leaves"] });
  const league = leaving.name;
  const [una, vic, wes, xan] = leaving.players;
  const leaguePage = leaving.managePage;

  // Vic asks to leave from his card on Leagues, takes it back, and asks again.
  const vicContext = await browser.newContext();
  const vicPage = await vicContext.newPage();
  await vic.signIn(vicPage);
  await vicPage.goto("/leagues");
  const vicCard = vicPage.getByRole("region", { name: league });
  const ask = async (): Promise<void> => {
    await vicCard.getByRole("button", { name: withdrawalWords.ask }).click();
    await expect(vicPage.getByRole("dialog", { name: withdrawalWords.title(league) })).toContainText("until Stage 1 closes");
    await vicPage.getByRole("button", { name: withdrawalWords.askLabel(league) }).click();
    await expect(vicCard.getByText(withdrawalWords.pending)).toBeVisible();
  };
  await ask();
  await expectNoSeriousA11yViolations(vicPage);
  await vicCard.getByRole("button", { name: withdrawalWords.cancel(league) }).click();
  await expect(vicCard.getByRole("button", { name: withdrawalWords.ask })).toBeVisible();
  await ask();

  // Wes asks too; the Manager declines his, and Wes sees it.
  const wesContext = await browser.newContext();
  const wesPage = await wesContext.newPage();
  await wes.signIn(wesPage);
  await wesPage.goto("/leagues");
  const wesCard = wesPage.getByRole("region", { name: league });
  await wesCard.getByRole("button", { name: withdrawalWords.ask }).click();
  await wesPage.getByRole("button", { name: withdrawalWords.askLabel(league) }).click();
  await expect(wesCard.getByText(withdrawalWords.pending)).toBeVisible();

  await leaving.manager.signIn(page);
  await page.goto(leaguePage);
  const requests = page.getByRole("list", { name: leagueManagerWords.leaveRequests }).getByRole("listitem");
  await expect(requests).toHaveText([new RegExp(vic.name), new RegExp(wes.name)]);
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: leagueManagerWords.declineLeaving(wes.name) }).click();
  await expect(requests).toHaveText([new RegExp(vic.name)]);
  await wesPage.reload();
  await expect(wesCard.getByText(/A manager kept you in on/)).toBeVisible();
  await wesContext.close();

  // The Manager approves Vic's, after a sheet that says what follows, and withdraws Xan directly.
  await page.getByRole("button", { name: `${leagueManagerWords.agree} ${leagueManagerWords.leavingNamed(vic.name)}` }).click();
  await expect(page.getByRole("dialog", { name: leagueManagerWords.confirmLeaving(vic.name) })).toContainText(
    leagueManagerWords.holdsPlace({ team: vic.name, stage: 1 }),
  );
  await page.getByRole("button", { name: leagueManagerWords.approveLeaving(vic.name) }).click();
  await expect(page.getByRole("list", { name: leagueManagerWords.leaveRequests })).toHaveCount(0);
  const playerRow = (name: string): Locator =>
    page.getByRole("list", { name: leagueManagerWords.inLeague }).getByRole("listitem").filter({ hasText: name });
  await expect(playerRow(vic.name)).toContainText(withdrawalWords.withdrawn);
  await playerRow(xan.name)
    .getByRole("button", { name: leagueManagerWords.withdrawNamed(xan.name) })
    .click();
  await page.getByRole("button", { name: leagueManagerWords.leave }).click();
  await expect(playerRow(xan.name)).toContainText(withdrawalWords.withdrawn);
  await expect(playerRow(una.name).getByRole("button", { name: leagueManagerWords.withdrawNamed(una.name) })).toBeVisible();
  await expect(playerRow(vic.name).getByRole("button", { name: leagueManagerWords.withdrawNamed(vic.name) })).toHaveCount(0);

  // Vic's card says he has left; on the ladder he's marked, and his Games say why they won't be played.
  await vicPage.reload();
  await expect(vicCard.getByText(/You left this league on .*Your place stays on the ladder until Stage 1 closes/)).toBeVisible();
  await page.getByRole("link", { name: leagueManagerWords.ladder }).click();
  const standings = page
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings.filter({ hasText: vic.name })).toContainText(withdrawalWords.withdrawn);
  await expect(standings.filter({ hasText: una.name })).not.toContainText(withdrawalWords.withdrawn);
  await page
    .getByRole("list", { name: gameListWords.divisionGames(1) })
    .getByRole("link", { name: new RegExp(`${una.name} v ${vic.name}|${vic.name} v ${una.name}`) })
    .click();
  await expect(page.getByRole("note").filter({ hasText: gameWords.leftTheLeague([vic.name]) })).toBeVisible();
  await expect(page.getByRole("region", { name: resultWords.none.title })).toContainText(gameStatusWords.withdrawn);
  await expect(page.getByText(resultWords.none.playBy)).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // The Manager marks every Game left not played, then closes: Vic and Xan leave, nobody else moves.
  await page.goto(leaguePage);
  const toDo = page.getByRole("region", { name: leagueManagerWords.todo });
  for (let left = 6; left > 0; left--) {
    await toDo.getByRole("link", { name: leagueManagerWords.settle }).first().click();
    await page.getByRole("button", { name: resultWords.none.markNotPlayed }).click();
    await expect(page.getByRole("region", { name: resultWords.notPlayed.title })).toBeVisible();
    await page.goto(leaguePage);
  }
  await toDo.getByRole("link", { name: stageCloseWords.heading(1) }).click();
  const order = page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem");
  await expect(order.filter({ hasText: vic.name })).toContainText("leaves");
  await expect(order.filter({ hasText: xan.name })).toContainText("leaves");
  await page.getByRole("button", { name: stageCloseWords.next(1) }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toBeVisible();
  await page.getByRole("link", { name: leagueManagerWords.ladder }).click();
  await expect(standings).toHaveText([new RegExp(una.name), new RegExp(wes.name)]);
  // On the Manager page, Vic stays as he was: Withdrawn, with nothing to press.
  await page.goto(leaguePage);
  await expect(playerRow(vic.name)).toContainText(withdrawalWords.withdrawn);
  await expect(playerRow(vic.name).getByRole("button")).toHaveCount(0);
  await vicPage.reload();
  await expect(vicCard.getByText(/You left this league on .*Results you've played stay\./)).toBeVisible();
  await vicContext.close();
});

test("at the close, a Player waiting for a place takes a withdrawn Team's place, not a joiner's too", async ({ page }) => {
  // Dee waits off the ladder; Abe, Bo and Cy play in one Division. Cy, at its bottom, has withdrawn, and every Game is
  // marked not played.
  const replacing = await startedLeague({
    name: "Replacing Ladder",
    players: ["Abe Replaced", "Bo Replaced", "Cy Replaced", "Dee Replaced"],
    leftOut: 1,
    withdrawn: 1,
    settled: { notPlayed: 3 },
  });
  const [abe, bo, cy, dee] = replacing.players;

  // On the close screen, Dee can join at the bottom or take Cy's place, not both.
  await replacing.manager.signIn(page);
  await page.goto(replacing.closePage);
  const place = page.getByLabel(`${cy.name}'s place`);
  await expect(place).toHaveValue("");
  await page.getByRole("checkbox", { name: dee.name }).check();
  await expect(place.getByRole("option", { name: dee.name })).toBeDisabled();
  await page.getByRole("checkbox", { name: dee.name }).uncheck();
  await place.selectOption({ label: dee.name });
  await expect(page.getByRole("checkbox", { name: dee.name })).toBeDisabled();
  await expect(page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem").filter({ hasText: cy.name })).toContainText(
    "replaced",
  );
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: stageCloseWords.next(1) }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toBeVisible();

  // Stage 2: Dee in Cy's place, at the bottom where Cy was; nobody else moved.
  await page.getByRole("link", { name: leagueManagerWords.ladder }).click();
  const standings = page
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([new RegExp(abe.name), new RegExp(bo.name), new RegExp(dee.name)]);
});

test("the Leagues page and a League's entry list say the day of a request and of a joining where the Club is", async ({
  page,
  browser,
}) => {
  // A Club in Auckland, 13 hours ahead of UTC in January, when London is on UTC: an evening there in UTC is the next
  // morning where the Club is, so a day cut from the instant in UTC (or London) is a day early.
  const auckland = await club("Zz Auckland Tennis Club", "Pacific/Auckland");
  const league = await unstartedLeague({ club: auckland.id, name: "Kiwi Ladder", players: ["Ana Kiwi", "Ben Kiwi"], in: 1, asked: 1 });
  const [ana, ben] = league.players;
  // No route sets when, and the API's clock is the system's: the instants are set straight in the database.
  const joined = 'UPDATE "LeagueParticipants" SET "JoinedAt" = $3 WHERE "LeagueId" = $1 AND "PlayerId" = $2';
  const asked = 'UPDATE "LeagueJoinRequests" SET "RequestedAt" = $3 WHERE "LeagueId" = $1 AND "PlayerId" = $2';
  expect(await inTheDatabase(joined, [league.id, ana.playerId, "2026-01-09T22:00:00Z"])).toBe(1);
  expect(await inTheDatabase(asked, [league.id, ben.playerId, "2026-01-14T23:30:00Z"])).toBe(1);

  // Ben's Leagues page: the 15th, not the 14th.
  await ben.signIn(page);
  await page.goto("/leagues");
  await expect(page.getByRole("region", { name: league.name })).toContainText("You asked on 15 Jan 2026.");

  // The entry list: Ben asked on the 15th, Ana joined on the 10th.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await league.manager.signIn(manager);
  await manager.goto(league.managePage);
  const bensRequest = manager
    .getByRole("region", { name: leagueManagerWords.requests })
    .getByRole("listitem")
    .filter({ hasText: ben.name });
  await expect(bensRequest).toContainText("Asked 15 Jan 2026");
  await expect(
    manager.getByRole("list", { name: leagueManagerWords.inLeague }).getByRole("listitem").filter({ hasText: ana.name }),
  ).toContainText("Joined 10 Jan 2026");
  await managerContext.close();
});
