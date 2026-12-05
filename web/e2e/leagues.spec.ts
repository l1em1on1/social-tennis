// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (screens.spec.ts, #234). `test` is e2e/support/chromatic.ts's all the same.
import { expect, test } from "./support/chromatic";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { addAnotherPlayer, logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { expectButtonsApart } from "./support/spacing";
import { cspViolations, recordCspViolations } from "./support/csp";
import { addClubPlayer, createLeague } from "./support/league";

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
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Leagues" }).click();
  await expect(page.getByRole("heading", { name: "Leagues", level: 1 })).toBeVisible();
  const joinable = page.getByRole("region", { name: "You can join" });
  await joinable.getByRole("button", { name: `Ask to join ${league}` }).click();
  const card = joinable.getByRole("region", { name: league });
  await expect(card).toContainText("Request sent");
  await expect(card.getByRole("button", { name: `Ask to join ${league}` })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // The Manager sees it waiting, and approves it. No Rating on requests or players (#161).
  await manager.reload();
  await expect(manager.getByText(/\brating\b/i)).toHaveCount(0);
  await manager.getByRole("button", { name: `Approve ${robin}` }).click();
  await expect(manager.getByRole("button", { name: `Approve ${robin}` })).toHaveCount(0);
  const players = manager.getByRole("list", { name: "Players in the league" });
  await expect(players).toContainText(robin);
  // A participant's Rating was a bare number beside "Remove": no element in the row is only digits.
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
  await createLeague(page, league, undefined, { standings: "Bonus points" });
  await expect(page.getByText("Divisional · Divisions of 4 · Bonus points · calendar month Stages · Manager closes")).toBeVisible();

  // Foursomes always ranks by games won (#14), so the form doesn't ask.
  await page.goto("/manage");
  await page.getByRole("link", { name: "New league" }).first().click();
  await expect(page.getByRole("radio", { name: "Standard" })).toBeChecked();
  await page.getByLabel("Type").selectOption("Foursomes");
  await expect(page.getByRole("group", { name: "Standings" })).toHaveCount(0);
});

test("a rejected Player sees the outcome; a Manager adds a club member straight in", async ({ page, browser }, testInfo) => {
  // Three sign-ins and several round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Summer Ladder");
  const dana = uniqueName(testInfo, "Dana League");
  const ed = uniqueName(testInfo, "Ed League");
  const danaEmail = personaEmail(testInfo, "rejected");
  const edEmail = personaEmail(testInfo, "added");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, dana, danaEmail);
  await addClubPlayer(manager, ed, edEmail);
  await createLeague(manager, league);
  const leagueUrl = manager.url();

  await logIn(page, testInfo, danaEmail);
  await page.goto("/leagues");
  await page.getByRole("button", { name: `Ask to join ${league}` }).click();
  await expect(page.getByRole("region", { name: league })).toContainText("Request sent");

  await manager.goto(leagueUrl);
  await manager.getByRole("button", { name: `Reject ${dana}` }).click();
  await expect(manager.getByRole("list", { name: "Rejected requests" })).toContainText(dana);

  // Ed never asked: the Manager puts him in.
  await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${ed} (${edEmail})` });
  await manager.getByRole("button", { name: "Add to league" }).click();
  const players = manager.getByRole("list", { name: "Players in the league" });
  await expect(players).toContainText(ed);
  await expect(players).not.toContainText(dana);

  // Dana, turned down, is added and then removed. Her rejection stays, so the
  // sheet doesn't promise she can ask again (#168's review), and the end of
  // this test shows she can't.
  await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${dana} (${danaEmail})` });
  await manager.getByRole("button", { name: "Add to league" }).click();
  await expect(players).toContainText(dana);
  await manager.getByRole("button", { name: `Remove ${dana}` }).click();
  const sheet = manager.getByRole("dialog", { name: `Remove ${dana}?` });
  await expect(sheet).toContainText("they can't ask again, but you can add them back");
  await sheet.getByRole("button", { name: "Remove from league" }).click();
  await expect(players).not.toContainText(dana);
  await expectNoSeriousA11yViolations(manager);
  await managerContext.close();

  await page.reload();
  const card = page.getByRole("region", { name: "You can join" }).getByRole("region", { name: league });
  await expect(card).toContainText("Not accepted");
  await expect(card.getByRole("button", { name: `Ask to join ${league}` })).toHaveCount(0);
});

test("the League setup form keeps to the rules the API enforces", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto("/manage");
  await page.getByRole("link", { name: "New league" }).first().click();

  // Foursomes and Knockout can't be chosen together, either way round.
  const knockout = page.getByRole("radio", { name: "Knockout" });
  await page.getByLabel("Type").selectOption("Foursomes");
  await expect(knockout).toBeDisabled();
  await page.getByLabel("Type").selectOption("DoublesMix");
  await knockout.check({ force: true });
  await expect(page.getByRole("option", { name: "Foursomes" })).toBeDisabled();

  // Roll mode, and Teams per Division (ADR-0031), are a Divisional League's only.
  const divisionSize = page.getByLabel("Teams per Division");
  await expect(page.getByRole("group", { name: "When a Stage ends" })).toHaveCount(0);
  await expect(divisionSize).toHaveCount(0);
  await page.getByRole("radio", { name: "Divisional ladder" }).check({ force: true });
  await expect(page.getByRole("group", { name: "When a Stage ends" })).toBeVisible();
  await expect(divisionSize).toHaveValue("4");
  // Foursomes' Divisions are always 4 Players.
  await page.getByLabel("Type").selectOption("Foursomes");
  await expect(divisionSize).toHaveCount(0);
  await page.getByLabel("Type").selectOption("DoublesMix");

  // The Match Tiebreak switch only exists for best of three.
  const matchTiebreak = page.getByRole("checkbox", { name: /Match tiebreak decider/ });
  await expect(matchTiebreak).toHaveCount(0);
  await page.getByRole("radio", { name: "Best of 3" }).check({ force: true });
  await matchTiebreak.check();
  await expect(page.getByText("Best of 3 sets of 6, tiebreak at 5–5, match tiebreak decider")).toBeVisible();
  await page.getByRole("radio", { name: "One set" }).check({ force: true });
  await expect(matchTiebreak).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // The API's refusal shows by the field, and what was typed stays.
  const name = uniqueName(testInfo, "Too Short");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Starts").fill("2026-12-01");
  await page.getByLabel("Ends").fill("2026-12-01");
  await page.getByRole("button", { name: "Create League" }).click();
  await expect(page.getByText("The League has to end after it starts.")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name);
});

test("a Manager renames a League, and its Player sees the new name", async ({ page, browser }, testInfo) => {
  // Two sign-ins and several round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Autumn Ladder");
  const renamed = uniqueName(testInfo, "Spring Ladder");
  const kim = uniqueName(testInfo, "Kim League");
  const email = personaEmail(testInfo, "renamed");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, kim, email);
  await createLeague(manager, league);
  await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${kim} (${email})` });
  await manager.getByRole("button", { name: "Add to league" }).click();
  await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(kim);

  // A blank name is refused, and the League keeps its name.
  await manager.getByRole("button", { name: `Rename ${league}` }).click();
  await manager.getByLabel("League name").fill("   ");
  await manager.getByRole("button", { name: "Save name" }).click();
  await expect(manager.getByText("That name didn't save")).toBeVisible();
  await expect(manager.getByRole("heading", { name: league, level: 1 })).toBeVisible();

  await manager.getByRole("button", { name: `Rename ${league}` }).click();
  await manager.getByLabel("League name").fill(renamed);
  await manager.getByRole("button", { name: "Save name" }).click();
  await expect(manager.getByRole("heading", { name: renamed, level: 1 })).toBeVisible();
  await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(kim);
  await expectNoSeriousA11yViolations(manager);
  await managerContext.close();

  await logIn(page, testInfo, email);
  await page.goto("/leagues");
  const mine = page.getByRole("region", { name: `${kim}'s leagues` });
  await expect(mine.getByRole("region", { name: renamed })).toContainText("Joined");
  await expect(page.getByRole("region", { name: league })).toHaveCount(0);
});

test("a Manager removes a Player from a League, and they can ask to join again", async ({ page, browser }, testInfo) => {
  // Two sign-ins and several round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Removal Ladder");
  const lee = uniqueName(testInfo, "Lee League");
  const email = personaEmail(testInfo, "removed");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, lee, email);
  await createLeague(manager, league);
  await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${lee} (${email})` });
  await manager.getByRole("button", { name: "Add to league" }).click();
  const players = manager.getByRole("list", { name: "Players in the league" });
  await expect(players).toContainText(lee);

  await manager.getByRole("button", { name: `Remove ${lee}` }).click();
  const sheet = manager.getByRole("dialog", { name: `Remove ${lee}?` });
  await expect(sheet).toContainText("They can ask to join again");
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: "Remove from league" }).click();
  await expect(manager.getByText("No players yet")).toBeVisible();
  await managerContext.close();

  await logIn(page, testInfo, email);
  await page.goto("/leagues");
  const joinable = page.getByRole("region", { name: "You can join" });
  await expect(joinable.getByRole("button", { name: `Ask to join ${league}` })).toBeVisible();
  await expect(page.getByRole("region", { name: `${lee}'s leagues` }).getByRole("region", { name: league })).toHaveCount(0);
});

test("a Manager pairs two Players of a doubles League into a team, and each sees their partner", async ({ page, browser }, testInfo) => {
  // Two sign-ins and several round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Pairs Ladder");
  const ana = uniqueName(testInfo, "Ana Pair");
  const ben = uniqueName(testInfo, "Ben Pair");
  const cal = uniqueName(testInfo, "Cal Pair");
  const dee = uniqueName(testInfo, "Dee Pair");
  const anaEmail = personaEmail(testInfo, "pair-ana");
  const benEmail = personaEmail(testInfo, "pair-ben");
  const calEmail = personaEmail(testInfo, "pair-cal");
  const deeEmail = personaEmail(testInfo, "pair-dee");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  const players = [
    [ana, anaEmail],
    [ben, benEmail],
    [cal, calEmail],
    [dee, deeEmail],
  ];
  for (const [name, email] of players) await addClubPlayer(manager, name, email);
  await createLeague(manager, league, "DoublesMix");
  for (const [name, email] of players) {
    await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: "Add to league" }).click();
    await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  const unpaired = manager.getByRole("list", { name: "Players without a partner" });
  await expect(unpaired.getByRole("listitem")).toHaveCount(4);

  const pair = async (first: string, second: string) => {
    await manager.getByLabel("First player").selectOption({ label: first });
    await manager.getByLabel("Second player").selectOption({ label: second });
    await manager.getByRole("button", { name: "Pair as a team" }).click();
    await expect(manager.getByRole("list", { name: "Teams in the league" })).toContainText(`${first} & ${second}`);
  };
  await pair(ana, ben);
  // Two are still without a partner, and the form starts again empty for them.
  await expect(unpaired.getByRole("listitem")).toHaveCount(2);
  await expect(manager.getByLabel("First player")).toHaveValue("");
  await expect(manager.getByLabel("Second player")).toHaveValue("");
  await pair(cal, dee);
  await expect(manager.getByText("Everyone in the league has a partner.")).toBeVisible();
  await expectNoSeriousA11yViolations(manager);

  // Unpairing puts both back without a partner; then they are paired again.
  await manager.getByRole("button", { name: `Unpair ${ana} & ${ben}` }).click();
  await expect(unpaired.getByRole("listitem")).toHaveCount(2);
  await pair(ana, ben);
  await managerContext.close();

  await logIn(page, testInfo, anaEmail);
  await page.goto("/leagues");
  const mine = page.getByRole("region", { name: `${ana}'s leagues` });
  await expect(mine.getByRole("region", { name: league })).toContainText(`Partner: ${ben}`);
});

test("a Player asks to join a doubles League with a partner, who can take it back; approved, they're a team", async ({
  page,
  browser,
}, testInfo) => {
  // Three sign-ins and several round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Partners Ladder");
  const eve = uniqueName(testInfo, "Eve Asks");
  const fin = uniqueName(testInfo, "Fin Named");
  const eveEmail = personaEmail(testInfo, "asks-eve");
  const finEmail = personaEmail(testInfo, "named-fin");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, eve, eveEmail);
  await addClubPlayer(manager, fin, finEmail);
  await createLeague(manager, league, "DoublesMix");
  const leaguePage = manager.url();

  // Eve picks Fin by name: typing part of it, then choosing from the list.
  await logIn(page, testInfo, eveEmail);
  await page.goto("/leagues");
  const evesCard = page.getByRole("region", { name: "You can join" }).getByRole("region", { name: league });
  const partner = evesCard.getByRole("combobox", { name: "Partner (optional)" });
  const askWithFin = async () => {
    await partner.pressSequentially(fin.slice(0, 9));
    await expect(partner).toHaveAttribute("aria-expanded", "true");
    await evesCard.getByRole("option", { name: fin }).click();
    await expect(partner).toHaveValue(fin);
    await evesCard.getByRole("button", { name: `Ask to join ${league}` }).click();
    await expect(evesCard).toContainText(`You asked with ${fin}`);
  };
  await partner.pressSequentially(fin.slice(0, 9));
  await expectNoSeriousA11yViolations(page);
  await partner.clear();
  await askWithFin();

  // Fin sees it, and takes it back: they hadn't agreed after all.
  const finContext = await browser.newContext();
  const finPage = await finContext.newPage();
  await logIn(finPage, testInfo, finEmail);
  await finPage.goto("/leagues");
  const finsCard = finPage.getByRole("region", { name: "You can join" }).getByRole("region", { name: league });
  await expect(finsCard).toContainText(`${eve} asked to join with you`);
  await expectNoSeriousA11yViolations(finPage);
  await finsCard.getByRole("button", { name: `Take back ${eve}'s request to join ${league} with you` }).click();
  await expect(finsCard.getByRole("button", { name: `Ask to join ${league}` })).toBeVisible();

  // Eve may ask again; this time they have agreed, and the Manager approves the pair.
  await page.reload();
  await askWithFin();
  await manager.goto(leaguePage);
  await manager.getByRole("button", { name: `Approve ${eve} with ${fin}` }).click();
  // Both joined at the request time, so either may be listed first.
  await expect(manager.getByRole("list", { name: "Teams in the league" })).toContainText(new RegExp(`${eve} & ${fin}|${fin} & ${eve}`));
  await managerContext.close();

  await finPage.reload();
  await expect(finPage.getByRole("region", { name: `${fin}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `Partner: ${eve}`,
  );
  await finContext.close();
  await page.reload();
  await expect(page.getByRole("region", { name: `${eve}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `Partner: ${fin}`,
  );
});

test("a named partner sees the request wherever they are, and the Manager is told when the partner is the problem", async ({
  page,
  browser,
}, testInfo) => {
  // Four sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Partner Cases");
  const hal = uniqueName(testInfo, "Hal Asks");
  const gus = uniqueName(testInfo, "Gus Already In");
  const kai = uniqueName(testInfo, "Kai Already In");
  const ivy = uniqueName(testInfo, "Ivy Turned Down");
  const halEmail = personaEmail(testInfo, "cases-hal");
  const gusEmail = personaEmail(testInfo, "cases-gus");
  const ivyEmail = personaEmail(testInfo, "cases-ivy");
  const kaiEmail = personaEmail(testInfo, "cases-kai");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const [name, email] of [
    [hal, halEmail],
    [gus, gusEmail],
    [kai, kaiEmail],
    [ivy, ivyEmail],
  ])
    await addClubPlayer(manager, name, email);
  await createLeague(manager, league, "DoublesMix");
  const leaguePage = manager.url();
  for (const [name, email] of [
    [gus, gusEmail],
    [kai, kaiEmail],
  ]) {
    await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: "Add to league" }).click();
    await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }

  // Ivy asks alone and is turned down.
  const ivyContext = await browser.newContext();
  const ivyPage = await ivyContext.newPage();
  await logIn(ivyPage, testInfo, ivyEmail);
  await ivyPage.goto("/leagues");
  const ivysCard = ivyPage.getByRole("region", { name: "You can join" }).getByRole("region", { name: league });
  await ivysCard.getByRole("button", { name: `Ask to join ${league}` }).click();
  await expect(ivysCard).toContainText("Request sent");
  await manager.goto(leaguePage);
  await manager.getByRole("button", { name: `Reject ${ivy}` }).click();
  await expect(manager.getByRole("list", { name: "Rejected requests" })).toContainText(ivy);

  // Hal asks with Gus, who is already in the League without a partner.
  await logIn(page, testInfo, halEmail);
  await page.goto("/leagues");
  const halsCard = page.getByRole("region", { name: "You can join" }).getByRole("region", { name: league });
  const askWith = async (partner: string) => {
    await halsCard.getByRole("combobox", { name: "Partner (optional)" }).pressSequentially(partner.slice(0, 9));
    await halsCard.getByRole("option", { name: partner }).click();
    await halsCard.getByRole("button", { name: `Ask to join ${league}` }).click();
    await expect(halsCard).toContainText(`You asked with ${partner}`);
  };
  await askWith(gus);

  // Gus sees it on his own League card, and can take it back.
  const gusContext = await browser.newContext();
  const gusPage = await gusContext.newPage();
  await logIn(gusPage, testInfo, gusEmail);
  await gusPage.goto("/leagues");
  const gusCard = gusPage.getByRole("region", { name: `${gus}'s leagues` }).getByRole("region", { name: league });
  await expect.soft(gusCard).toContainText(`${hal} asked to join with you`);
  await expect.soft(gusCard.getByRole("button", { name: `Take back ${hal}'s request to join ${league} with you` })).toBeVisible();
  await gusContext.close();

  // Gus is paired with Kai meanwhile: approving Hal's request says the partner is why.
  await manager.goto(leaguePage);
  await manager.getByLabel("First player").selectOption({ label: gus });
  await manager.getByLabel("Second player").selectOption({ label: kai });
  await manager.getByRole("button", { name: "Pair as a team" }).click();
  await expect(manager.getByRole("list", { name: "Teams in the league" })).toContainText(gus);
  await manager.getByRole("button", { name: `Approve ${hal} with ${gus}` }).click();
  await expect.soft(manager.getByText("One of them already has a partner in this league.")).toBeVisible();
  await managerContext.close();

  // Hal takes it back and asks with Ivy, whose own request was turned down: she sees it too.
  await page.getByRole("button", { name: `Take back the request to join ${league}` }).click();
  await askWith(ivy);
  await ivyPage.reload();
  await expect(ivysCard).toContainText("Not accepted");
  await expect.soft(ivysCard).toContainText(`${hal} asked to join with you`);
  await ivyContext.close();
  // Taken back again, so the snapshot of this page carries no ask date.
  await page.getByRole("button", { name: `Take back the request to join ${league}` }).click();
  await expect(halsCard.getByRole("button", { name: `Ask to join ${league}` })).toBeVisible();

  // A made-up error code shows nothing, rather than breaking the page.
  await page.goto("/leagues?error=toString");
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
  // and dragging puts in styles of its own with that nonce (#53). The recorder goes in as each document loads.
  await recordCspViolations(manager);
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(manager, name, email);
  await createLeague(manager, league, undefined, { starts: "2030-12-01", ends: "2031-03-31" });
  for (const { name, email } of players) {
    await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: "Add to league" }).click();
    await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }

  // Proposed in the order they joined, one Division of 4 (the League's size);
  // Xan moves above Wes, and Wes is left out: a Division of 3, no Bye (ADR-0031).
  await manager.getByRole("link", { name: "Start the league" }).click();
  await expect(manager.getByRole("heading", { name: `Start ${league}`, level: 1 })).toBeVisible();
  const division = manager.getByRole("list", { name: "Division 1" });
  await expect(division.getByRole("listitem")).toHaveText(players.map(({ name }) => new RegExp(name)));
  // On the card's blue band, keyboard focus shows in the ball's yellow, not the band's own blue (#257 review).
  for (let presses = 0; presses < 40; presses++) {
    await manager.keyboard.press("Tab");
    if ((await manager.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "More Divisions") break;
  }
  await expect(manager.getByRole("button", { name: "More Divisions" })).toBeFocused();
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

  // Sorted as a Social week's list is (#357): two Divisions of 2, and Xan, last, dragged by mouse to the top, across
  // the line: the Divisions keep their sizes, so Vic goes down to Division 2. The mouse works on what's on the screen,
  // so the ladder is brought to its middle first, clear of the nav fixed to its foot.
  await manager.getByRole("button", { name: "More Divisions" }).click();
  const divisionTwo = manager.getByRole("list", { name: "Division 2" });
  await expect(divisionTwo.getByRole("listitem")).toHaveText([wes, xan].map(({ name }) => new RegExp(name)));
  const ladderRow = (name: string) => manager.getByRole("button", { name: new RegExp(`^${name}, place \\d`) });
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
  await expect(manager.getByRole("button", { name: "Cancel", exact: true })).toHaveCount(0);
  expect(await cspViolations(manager), "the page's policy blocked nothing").toEqual([]);

  // By finger, as on a phone: a touch held on Xan's name a moment, then moved down to the bottom, back across the
  // line. Playwright's touchscreen only taps, so the touches go through Chrome's DevTools protocol.
  const touch = await managerContext.newCDPSession(manager);
  const touchAt = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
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
  await manager.getByRole("button", { name: "Fewer Divisions" }).click();
  await ladderRow(xan.name).click();
  await expect(manager.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await ladderRow(wes.name).click();
  await expect(division.getByRole("listitem")).toHaveText([una, vic, xan, wes].map(({ name }) => new RegExp(name)));
  await expect(ladderRow(xan.name)).toBeFocused();
  await manager.getByRole("button", { name: `Leave out ${wes.name}` }).click();
  await expect(division.getByRole("listitem")).toHaveText([una, vic, xan].map(({ name }) => new RegExp(name)));
  await expect(manager.getByRole("heading", { name: /Division 1 · 3 Teams · 3 Games/ })).toBeVisible();
  await expect(manager.getByRole("list", { name: "Left out" })).toContainText(wes.name);
  await expectNoSeriousA11yViolations(manager);
  await manager.getByRole("button", { name: "Confirm and start" }).click();

  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toContainText(`${league} has started`);
  await expect(manager.getByText("Stage 1 runs 1 Dec 2030 – 31 Dec 2030.")).toBeVisible();
  const inLeague = manager.getByRole("list", { name: "Players in the league" });
  await expect(inLeague.getByRole("listitem").filter({ hasText: una.name })).toContainText("Division 1");
  await expect(inLeague.getByRole("listitem").filter({ hasText: wes.name })).toContainText("Not on the ladder");
  await expect(inLeague.getByRole("button", { name: /^Remove/ })).toHaveCount(1);
  await managerContext.close();

  await logIn(page, testInfo, una.email);
  await page.goto("/leagues");
  await expect(page.getByRole("region", { name: `${una.name}'s leagues` }).getByRole("region", { name: league })).toContainText(
    `Division 1 You play ${vic.name} and ${xan.name}, once each.`,
  );

  // The ladder: Una's Division marked, with everyone she plays and its three Games; Wes, left out, nowhere.
  await page.getByRole("link", { name: `Open the ladder of ${league}` }).click();
  await expect(page.getByRole("heading", { name: league, level: 1 })).toBeVisible();
  await expect(page.getByRole("status")).toContainText(`You're in Division 1. You play ${vic.name} and ${xan.name}`);
  const divisionOne = page.getByRole("region", { name: "Division 1" });
  await expect(divisionOne).toContainText("You");
  await expect(divisionOne.getByRole("list", { name: "Division 1 Games" }).getByRole("listitem")).toHaveText([
    new RegExp(`${una.name} v ${vic.name}`),
    new RegExp(`${una.name} v ${xan.name}`),
    new RegExp(`${vic.name} v ${xan.name}`),
  ]);
  await expect(page.getByRole("list", { name: "Ladder" })).not.toContainText(wes.name);
  await expectNoSeriousA11yViolations(page);

  // Another Player on Una's login, not in this League: switching to them says so, rather than "not on the ladder".
  const ladderPage = page.url();
  const child = uniqueName(testInfo, "Una's Child");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Profiles" }).click();
  await addAnotherPlayer(page, child);
  await page.goto(ladderPage);
  await page.getByRole("button", { name: /switch player/ }).click();
  await page.getByRole("dialog", { name: "Play as" }).getByRole("button", { name: child }).click();
  await expect(page.getByTestId("acting-player")).toHaveText(child);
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
    `Division 1 You play ${una.name} and ${vic.name}, once each.`,
  );
  await xanContext.close();
});

test("a Player enters a Game's score set by set, and the League sees it on the Game and the ladder", async ({
  page,
  browser,
}, testInfo) => {
  // Three sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Scoring Ladder");
  const [una, vic] = ["Una Scores", "Vic Scores"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `scores-${name.slice(0, 3).toLowerCase()}`),
  }));

  // A League that started on 1 November 2026, so its Games can have been played by now.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of [una, vic]) await addClubPlayer(manager, name, email);
  // Its Stage runs a year, so its deadline is far off (see createLeague).
  await createLeague(manager, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of [una, vic]) {
    await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: "Add to league" }).click();
    await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  await manager.getByRole("link", { name: "Start the league" }).click();
  await manager.getByRole("button", { name: "Confirm and start" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  await managerContext.close();

  // Una lands on Home (#42): her Game, owing a score, and the deadline.
  await logIn(page, testInfo, una.email);
  const home = page.getByRole("region", { name: league, exact: true });
  const homeGames = home.getByRole("list", { name: `Your games in ${league}` });
  await expect(homeGames.getByRole("listitem")).toHaveText([new RegExp(`v ${vic.name}.*Score needed`)]);
  await expect(home).toContainText("Stage 1 · play by 31 Oct 2027");
  await expect(page.getByText("1 score needed")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // She opens the Game from Home: no score yet, and she can enter it.
  await homeGames.getByRole("link", { name: new RegExp(`v ${vic.name}`) }).click();
  await expect(page.getByRole("heading", { name: `${una.name} v ${vic.name}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "No score yet" })).toContainText("Whoever plays can enter the score.");
  await page.getByRole("link", { name: "Enter score" }).click();

  // One set of 6: 6–3, tapped in, on today's date.
  await expect(page.getByRole("heading", { name: "Enter score", level: 1 })).toBeVisible();
  const save = page.getByRole("button", { name: "Save score" });
  await expect(save).toBeDisabled();
  const tap = async (side: string, times: number) => {
    const more = page.getByRole("group", { name: `Set, ${side}` }).getByRole("button", { name: "One more" });
    for (let i = 0; i < times; i++) await more.click();
  };
  await tap(una.name, 6);
  await tap(vic.name, 3);
  await expect(page.getByLabel("Score so far")).toHaveText("6–3");
  await expect(page.getByRole("status")).toHaveText(`${una.name} wins`);
  await expectNoSeriousA11yViolations(page);
  await save.click();

  // Saved: the Match screen shows it, with who entered it, and the ladder has it.
  await expect(page.getByRole("status").filter({ hasText: "The score's in, and everyone" })).toBeVisible();
  const score = page.getByRole("region", { name: "Score" });
  await expect(score.getByRole("row").filter({ has: page.getByRole("rowheader") })).toHaveText([
    new RegExp(`${una.name}.*6`),
    new RegExp(`${vic.name}.*3`),
  ]);
  await expect(score).toContainText(`${una.name} won`);
  await expect(score).toContainText(`entered by ${una.name}`);
  await expect(score).toContainText("Played");
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: "Back to the ladder" }).click();
  const games = page.getByRole("list", { name: "Division 1 Games" });
  await expect(games.getByRole("listitem")).toHaveText([new RegExp(`${una.name} v ${vic.name}.*6–3.*Played`)]);
  // The Standings follow (#10): one Division, so nobody moves.
  const standings = page
    .getByRole("table", { name: "Division 1 standings" })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([new RegExp(`^1${una.name}110\\+3stays$`), new RegExp(`^2${vic.name}101-3stays$`)]);

  // Vic, the other side, sees the same score, and corrects it to 6–4: the history keeps both.
  const ladderUrl = page.url();
  const vicContext = await browser.newContext();
  const vicPage = await vicContext.newPage();
  await logIn(vicPage, testInfo, vic.email);
  // On Vic's Home it's from his side: a loss, his games first.
  await expect(
    vicPage
      .getByRole("region", { name: league, exact: true })
      .getByRole("list", { name: `Your games in ${league}` })
      .getByRole("listitem"),
  ).toHaveText([new RegExp(`v ${una.name}.*Lost 3–6.*Played`)]);
  await expect(vicPage.getByText("no scores owed")).toBeVisible();
  await vicPage.goto(ladderUrl);
  await vicPage.getByRole("list", { name: "Division 1 Games" }).getByRole("link").click();
  await expect(vicPage.getByRole("region", { name: "Score" })).toContainText(`entered by ${una.name}`);
  // Read once the Match screen is showing: straight after the click it can still be the ladder's.
  const matchUrl = vicPage.url();
  await expect(vicPage.getByRole("link", { name: "Enter score" })).toHaveCount(0);
  // Una opens the correction form too, before Vic saves his (ADR-0018).
  await page.goto(matchUrl);
  await page.getByRole("link", { name: "Correct the score" }).click();
  await expect(page.getByRole("heading", { name: "Correct the score", level: 1 })).toBeVisible();
  await vicPage.getByRole("link", { name: "Correct the score" }).click();
  await expect(vicPage.getByRole("heading", { name: "Correct the score", level: 1 })).toBeVisible();
  await expect(vicPage.getByLabel("Score so far")).toHaveText("6–3");
  await vicPage
    .getByRole("group", { name: `Set, ${vic.name}` })
    .getByRole("button", { name: "One more" })
    .click();
  await expect(vicPage.getByLabel("Score so far")).toHaveText("6–4");
  await vicPage.getByRole("button", { name: "Save correction" }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: "The score's corrected" })).toBeVisible();
  await expect(vicPage.getByRole("list", { name: "Changes to the score" }).getByRole("listitem")).toHaveText([
    new RegExp(`${vic.name} corrected it .*6–3 · ${una.name} won.*6–4 · ${una.name} won`),
    new RegExp(`${una.name} entered it`),
  ]);
  await expectNoSeriousA11yViolations(vicPage);

  // Una's form was opened before Vic's correction: saving it is refused, and the form reopens with Vic's score.
  await page
    .getByRole("group", { name: `Set, ${vic.name}` })
    .getByRole("button", { name: "One less" })
    .click();
  await expect(page.getByLabel("Score so far")).toHaveText("6–2");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByRole("note")).toContainText("Someone changed this score while you had it open.");
  await expect(page.getByLabel("Score so far")).toHaveText("6–4");
  await expect(page.getByRole("button", { name: "Save correction" })).toBeDisabled();
  await expectNoSeriousA11yViolations(page);
  // The form shows today's date, so the page Chromatic snapshots ends on the ladder instead.
  await page.goto(ladderUrl);
  await expect(games.getByRole("listitem")).toHaveText([new RegExp(`${una.name} v ${vic.name}.*6–4.*Played`)]);

  // The Manager closes Stage 1 (#10): Vic can't change its score any more, the Manager can still override it.
  const leagueId = new URL(ladderUrl).pathname.split("/").pop();
  const managerAgain = await browser.newContext();
  const managerPage = await managerAgain.newPage();
  await logIn(managerPage, testInfo, personaEmail(testInfo, "manager"));
  await managerPage.goto(`/manage/leagues/${leagueId}`);
  await managerPage.getByRole("link", { name: "Close Stage 1" }).click();
  await expect(managerPage.getByRole("heading", { name: "Close Stage 1", level: 1 })).toBeVisible();
  await managerPage.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(managerPage.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toContainText("Stage 2 runs");

  await vicPage.goto(matchUrl);
  await expect(vicPage.getByRole("note")).toContainText("Stage 1 is closed. This score can't be changed any more.");
  await expect(vicPage.getByRole("link", { name: "Correct the score" })).toHaveCount(0);

  await managerPage.goto(matchUrl);
  await managerPage.getByRole("link", { name: "Override score (manager)" }).click();
  await expect(managerPage.getByRole("heading", { name: "Override the score", level: 1 })).toBeVisible();
  // 6–4 becomes 4–6: Vic's win.
  for (let i = 0; i < 2; i++) {
    await managerPage
      .getByRole("group", { name: `Set, ${una.name}` })
      .getByRole("button", { name: "One less" })
      .click();
    await managerPage
      .getByRole("group", { name: `Set, ${vic.name}` })
      .getByRole("button", { name: "One more" })
      .click();
  }
  await expect(managerPage.getByLabel("Score so far")).toHaveText("4–6");
  await managerPage.getByRole("button", { name: "Save override" }).click();
  await expect(managerPage.getByRole("status").filter({ hasText: "Your override's in" })).toBeVisible();
  await expect(managerPage.getByRole("list", { name: "Changes to the score" }).getByRole("listitem").first()).toContainText("overrode it");
  await expect(managerPage.getByRole("region", { name: "Score" })).toContainText(`${vic.name} won`);
  await managerAgain.close();
  await vicContext.close();
});

test.describe("with a Player whose name is one long word", () => {
  // The name is the test's own; the pages have their snapshots elsewhere.
  test.use({ disableAutoSnapshot: true });

  /** Soft, so that one run names every page that is too wide. */
  async function expectNoSidewaysScroll(page: Page, where: string) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, `sideways scroll on ${where} at 360px`).toBeLessThanOrEqual(0);
  }

  test("Home, the ladder, score entry, the Match screen, Profiles and a League's Manager pages keep to a phone's width", async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    const league = uniqueName(testInfo, "Narrow Ladder");
    const una = { name: uniqueName(testInfo, "Una Narrow"), email: personaEmail(testInfo, "narrow-una") };
    const long = {
      name: uniqueName(testInfo, "OpponentWithAnUnusuallyLongUnbrokenName"),
      email: personaEmail(testInfo, "narrow-long"),
    };

    const managerContext = await browser.newContext();
    const manager = await managerContext.newPage();
    await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
    for (const { name, email } of [una, long]) await addClubPlayer(manager, name, email);
    // Its Stage runs a year, so its deadline is far off (see createLeague).
    await createLeague(manager, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
    for (const { name, email } of [una, long]) {
      await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
      await manager.getByRole("button", { name: "Add to league" }).click();
      await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
    }
    await expectNoSidewaysScroll(manager, "a League's Manager page");
    await manager.getByRole("link", { name: "Start the league" }).click();
    await expect(manager.getByRole("button", { name: `Leave out ${long.name}` })).toBeVisible();
    await expectNoSidewaysScroll(manager, "the Start page");
    await manager.getByRole("button", { name: "Confirm and start" }).click();
    await expect(manager.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
    await expectNoSidewaysScroll(manager, "a started League's Manager page");
    await managerContext.close();

    // Home: her Game's opponent wraps inside the card, so nothing is wider than the screen.
    await logIn(page, testInfo, una.email);
    const home = page.getByRole("region", { name: league, exact: true });
    await expect(home).toContainText(long.name);
    await expectNoSidewaysScroll(page, "Home");
    // "Your availability" (#276): a line of its own below the Stage's deadline, so a phone doesn't break it in two beside it.
    const deadline = (await home.locator("p", { hasText: "play by" }).boundingBox())!;
    const availability = (await home.getByRole("link", { name: "Your availability" }).boundingBox())!;
    expect(availability.y).toBeGreaterThanOrEqual(deadline.y + deadline.height - 1);

    // The ladder: each Division's card is the column's width, not the longest word's.
    await home.getByRole("link", { name: "Ladder" }).click();
    await expect(page.getByRole("heading", { name: league, level: 1 })).toBeVisible();
    const division = (await page.locator('ol[aria-label="Ladder"] > li').first().boundingBox())!;
    const content = await page.getByRole("main").evaluate((main) => {
      const { paddingLeft, paddingRight } = getComputedStyle(main);
      return main.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
    });
    expect(division.width).toBeLessThanOrEqual(content + 1);
    await expectNoSidewaysScroll(page, "the ladder");

    const standings = page.getByRole("table", { name: "Division 1 standings" });
    const ladderUrl = page.url();

    // The Match screen, before a score and after the long name's own: it entered and won.
    const longContext = await browser.newContext();
    const longPage = await longContext.newPage();
    await logIn(longPage, testInfo, long.email);
    await longPage.goto(ladderUrl);
    await longPage.getByRole("list", { name: "Division 1 Games" }).getByRole("link").click();
    await expect(longPage.getByRole("region", { name: "No score yet" })).toBeVisible();
    await expectNoSidewaysScroll(longPage, "the Match screen without a score");
    const matchUrl = longPage.url();
    await longPage.goto(`${matchUrl}/score`);
    const save = longPage.getByRole("button", { name: "Save score" });
    for (const [side, games] of [
      [una.name, 3],
      [long.name, 6],
    ] as const) {
      const more = longPage.getByRole("group", { name: `Set, ${side}` }).getByRole("button", { name: "One more" });
      for (let i = 0; i < games; i++) await more.click();
    }
    await expect(longPage.getByLabel("Score so far")).toHaveText(/^(3–6|6–3)$/);
    await expectNoSidewaysScroll(longPage, "score entry");
    // Stopped early: the two names side by side, to say who won.
    const stopped = longPage.getByRole("switch", { name: /Stopped early/ });
    await stopped.check();
    await expect(longPage.getByRole("group", { name: "Who won?" })).toContainText(long.name);
    await expectNoSidewaysScroll(longPage, "score entry for a retirement");
    await stopped.uncheck();
    await save.click();
    await expect(longPage.getByRole("status").filter({ hasText: "The score's in, and everyone" })).toBeVisible();
    await expect(longPage.getByRole("region", { name: "Score" })).toContainText(`${long.name} won`);
    await expect(longPage.getByRole("list", { name: "Changes to the score" })).toContainText(`${long.name} entered it`);
    await expectNoSidewaysScroll(longPage, "the Match screen with a score");

    // Profiles: Edit, beside the name (#255), stays on the card.
    await longPage.goto("/profiles");
    const editButton = longPage.getByRole("button", { name: `Edit ${long.name}` });
    const edit = (await editButton.boundingBox())!;
    const card = (await longPage.locator("section").filter({ has: editButton }).boundingBox())!;
    expect(edit.x + edit.width).toBeLessThanOrEqual(card.x + card.width);
    await expectNoSidewaysScroll(longPage, "Profiles");
    // Your usual week (#276), with a window's two time boxes showing.
    await longPage.getByRole("link", { name: "Your usual week" }).click();
    await longPage.getByRole("group", { name: "Monday" }).getByText("From – to").click();
    await expect(longPage.getByLabel("Monday, from")).toBeVisible();
    await expectNoSidewaysScroll(longPage, "Your usual week");
    // Your availability in the League, with a picked day open at a time of its own.
    await longPage.goto(`${ladderUrl}/availability`);
    await longPage.locator('input[name="dates"]:not([disabled])').first().locator("xpath=..").click();
    await longPage
      .getByRole("button", { name: /^Change / })
      .first()
      .click();
    await longPage.getByRole("list", { name: "Your days" }).getByText("From – to").first().click();
    await expectNoSidewaysScroll(longPage, "your availability in the League");
    await longContext.close();

    // The ladder again, with its standings filled in.
    await page.goto(ladderUrl);
    await expect(standings.getByRole("row").filter({ hasText: long.name })).toContainText("stays");
    await expectNoSidewaysScroll(page, "the ladder with a score");
  });
});

test("a Manager settles Games nobody scored from the to-do list: records one, marks one not played", async ({ page }, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Settling Ladder");
  const players = ["Ada Settles", "Ben Settles", "Cy Settles"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `settles-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [ada, ben, cy] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  // Its Stage runs a year, so its deadline is far off (see createLeague).
  await createLeague(page, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();

  // Three Games, none scored: all on the to-do list.
  const toDo = page.getByRole("region", { name: "To do" }).getByRole("list", { name: "Games with no score" });
  await expect(toDo.getByRole("listitem")).toHaveText([
    new RegExp(`${ada.name} v ${ben.name}`),
    new RegExp(`${ada.name} v ${cy.name}`),
    new RegExp(`${ben.name} v ${cy.name}`),
  ]);
  await expectNoSeriousA11yViolations(page);

  // Ada v Ben: the Manager records it.
  // The whole row opens the game, its Division read out (#255).
  const first = toDo.getByRole("listitem").first();
  await first.getByRole("link", { name: `Division 1 ${ada.name} v ${ben.name} Settle`, exact: true }).click({ position: { x: 5, y: 5 } });
  await expect(page.getByRole("button", { name: "Mark not played (manager)" })).toBeVisible();
  await expectButtonsApart(page, "the Match screen, for its manager");
  await page.getByRole("link", { name: "Record the score (manager)" }).click();
  await expect(page.getByRole("heading", { name: "Record the score", level: 1 })).toBeVisible();
  await expectButtonsApart(page, "score entry");
  const more = page.getByRole("group", { name: `Set, ${ada.name}` }).getByRole("button", { name: "One more" });
  for (let i = 0; i < 6; i++) await more.click();
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The score's in. The players" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Score" })).toContainText("recorded by a manager");

  // Ada v Cy: marked not played, undone, and marked again.
  await page.goto(leaguePage);
  await toDo.getByRole("listitem").filter({ hasText: cy.name }).first().getByRole("link", { name: "Settle" }).click();
  await page.getByRole("button", { name: "Mark not played (manager)" }).click();
  await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();
  await page.getByRole("button", { name: "Undo: it can still be played" }).click();
  await expect(page.getByRole("region", { name: "No score yet" })).toBeVisible();
  await page.getByRole("button", { name: "Mark not played (manager)" }).click();
  await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();

  // The ladder shows both; only Ben v Cy is left to settle.
  await page.getByRole("link", { name: "Back to the ladder" }).click();
  await expect(page.getByRole("list", { name: "Division 1 Games" }).getByRole("listitem")).toHaveText([
    new RegExp(`${ada.name} v ${ben.name}.*6–0.*Played`),
    new RegExp(`${ada.name} v ${cy.name}.*Void`),
    new RegExp(`${ben.name} v ${cy.name}.*Score needed`),
  ]);
  await page.goto(leaguePage);
  await expect(toDo.getByRole("listitem")).toHaveText([new RegExp(`${ben.name} v ${cy.name}`)]);
});

test("a Manager closes a Stage: the top goes up, the bottom down, a tie they order, a Team waiting joins, and Stage 2 opens; a score changed meanwhile is caught", async ({
  page,
}, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Closing Ladder");
  const players = ["Abe Closes", "Bo Closes", "Cat Closes", "Di Closes", "Ed Closes"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `closes-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [abe, bo, cat, di, ed] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  // Its Stages run a year, so Stage 1's deadline is far off (see createLeague).
  await createLeague(page, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  // Ed waits off the ladder; the rest play in two Divisions of two.
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: `Leave out ${ed.name}` }).click();
  await page.getByRole("button", { name: "More Divisions" }).click();
  await expect(page.getByRole("list", { name: "Division 2" }).getByRole("listitem")).toHaveText([
    new RegExp(cat.name),
    new RegExp(di.name),
  ]);
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();

  // Abe beats Bo; Cat v Di isn't played, so who goes up from Division 2 is the Manager's to order.
  const toDo = page.getByRole("region", { name: "To do" });
  await toDo
    .getByRole("listitem")
    .filter({ hasText: `${abe.name} v ${bo.name}` })
    .getByRole("link", { name: "Settle" })
    .click();
  await page.getByRole("link", { name: "Record the score (manager)" }).click();
  const more = page.getByRole("group", { name: `Set, ${abe.name}` }).getByRole("button", { name: "One more" });
  for (let i = 0; i < 6; i++) await more.click();
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The score's in. The players" })).toBeVisible();
  await page.goto(leaguePage);
  await toDo
    .getByRole("listitem")
    .filter({ hasText: `${cat.name} v ${di.name}` })
    .getByRole("link", { name: "Settle" })
    .click();
  await page.getByRole("button", { name: "Mark not played (manager)" }).click();
  await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();
  await page.goto(leaguePage);
  await expect(toDo.getByRole("list", { name: "Ties that decide who moves" })).toContainText(`Division 2: ${cat.name}, ${di.name}`);

  // The close screen: Abe stays, Bo goes down; the Manager puts Di above Cat, and ticks Ed.
  await toDo.getByRole("link", { name: "Close Stage 1" }).click();
  await expect(page.getByRole("heading", { name: "Close Stage 1", level: 1 })).toBeVisible();
  const divisionOne = page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem");
  const divisionTwo = page.getByRole("list", { name: "Division 2 order" }).getByRole("listitem");
  await expect(divisionOne).toHaveText([new RegExp(`${abe.name}.*stays`), new RegExp(`${bo.name}.*▼ to Division 2`)]);
  const orderAndTick = async () => {
    await page.getByRole("button", { name: `Move ${di.name} up` }).click();
    await expect(divisionTwo).toHaveText([new RegExp(`${di.name}.*▲ to Division 1`), new RegExp(`${cat.name}.*stays`)]);
    await page.getByRole("checkbox", { name: ed.name }).check();
  };
  await orderAndTick();
  // Stage 2 a week later than proposed.
  await page.getByLabel("Starts").fill("2027-11-08");
  await page.getByLabel("Ends").fill("2028-11-07");
  await expectNoSeriousA11yViolations(page);

  // Meanwhile Abe v Bo is overridden, in another tab: Bo won it after all.
  const otherTab = await page.context().newPage();
  await otherTab.goto(leaguePage);
  await otherTab.getByRole("link", { name: "See the ladder" }).click();
  await otherTab.getByRole("list", { name: "Division 1 Games" }).getByRole("link").click();
  await otherTab.getByRole("link", { name: "Override score (manager)" }).click();
  const abeLess = otherTab.getByRole("group", { name: `Set, ${abe.name}` }).getByRole("button", { name: "One less" });
  const boMore = otherTab.getByRole("group", { name: `Set, ${bo.name}` }).getByRole("button", { name: "One more" });
  for (let i = 0; i < 6; i++) await abeLess.click();
  for (let i = 0; i < 6; i++) await boMore.click();
  await expect(otherTab.getByLabel("Score so far")).toHaveText("0–6");
  await otherTab.getByRole("button", { name: "Save override" }).click();
  await expect(otherTab.getByRole("status").filter({ hasText: "Your override's in" })).toBeVisible();
  await otherTab.close();

  // Closing on what the screen showed is refused; it reloads as things now stand, the order and ticks afresh.
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Things moved while you were looking" })).toBeVisible();
  await expect(divisionOne).toHaveText([new RegExp(`${bo.name}.*stays`), new RegExp(`${abe.name}.*▼ to Division 2`)]);
  await expect(page.getByRole("checkbox", { name: ed.name })).not.toBeChecked();
  // The dates don't depend on the scores: they stay as typed (#217 review).
  await expect(page.getByLabel("Starts")).toHaveValue("2027-11-08");
  await expect(page.getByLabel("Ends")).toHaveValue("2028-11-07");
  await orderAndTick();
  // The Manager moves Stage 2's start back into Stage 1 by mistake: the API refuses it, and both dates keep
  // what they typed.
  await page.getByLabel("Starts").fill("2027-10-31");
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(page.getByText(/The next Stage starts after this one ends/)).toBeVisible();
  await expect(page.getByLabel("Starts")).toHaveValue("2027-10-31");
  await expect(page.getByLabel("Ends")).toHaveValue("2028-11-07");
  await page.getByLabel("Starts").fill("2027-11-08");
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toContainText(
    "Stage 1 is closed, and Stage 2 runs 8 Nov 2027 – 7 Nov 2028.",
  );

  // Stage 2's ladder: Bo and Di; then Abe, Cat and Ed, each pair with a Game to play.
  await page.getByRole("link", { name: "See the ladder" }).click();
  const standings = (n: number) =>
    page
      .getByRole("table", { name: `Division ${n} standings` })
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader") });
  await expect(standings(1)).toHaveText([new RegExp(bo.name), new RegExp(di.name)]);
  await expect(standings(2)).toHaveText([new RegExp(abe.name), new RegExp(cat.name), new RegExp(ed.name)]);
  await expect(page.getByRole("list", { name: "Division 2 Games" }).getByRole("listitem")).toHaveCount(3);
});

test("a Manager moves a Team to another Division mid-Stage, not a withdrawn one, and can't leave a Division with one playing", async ({
  page,
}, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Moving Ladder");
  const players = ["Al Moves", "Bea Moves", "Cy Moves", "Di Moves", "Em Moves"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `moves-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [al, bea, cy, di, em] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  // Its Stage runs a year, so its deadline is far off (see createLeague).
  await createLeague(page, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  // Two Divisions: Al and Bea, then Cy, Di and Em.
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: "More Divisions" }).click();
  await expect(page.getByRole("list", { name: "Division 1" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();

  // Di v Em isn't going to be played.
  await page.getByRole("link", { name: "See the ladder" }).click();
  await page
    .getByRole("list", { name: "Division 2 Games" })
    .getByRole("link", { name: new RegExp(`${di.name} v ${em.name}`) })
    .click();
  await page.getByRole("button", { name: "Mark not played (manager)" }).click();
  await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();

  // Em moves up: the bottom of Division 1, playing Al and Bea.
  await page.goto(leaguePage);
  const move = page.getByRole("region", { name: "Move a Team" });
  const moveTo = async (team: string, from: number, to: number) => {
    await move.getByLabel("Team").selectOption({ label: `${team} · Division ${from}` });
    await move.getByLabel("To Division").selectOption({ label: `Division ${to}` });
    await move.getByRole("button", { name: "Move" }).click();
  };
  await moveTo(em.name, 2, 1);
  await expect(move.getByRole("status")).toContainText(`${em.name} is in Division 1 now`);
  await expectNoSeriousA11yViolations(page);

  // Division 2 has two left: Di can't leave it.
  await moveTo(di.name, 2, 1);
  await expect(move.getByRole("alert")).toContainText("That would leave its Division with one Team still playing.");

  // Em goes back: a new Game against Di, waiting for a score, not the one marked not played (#219 review).
  await moveTo(em.name, 1, 2);
  await expect(move.getByRole("status")).toContainText(`${em.name} is in Division 2 now`);
  await page.getByRole("link", { name: "See the ladder" }).click();
  await expect(page.getByRole("list", { name: "Division 1 Games" }).getByRole("listitem")).toHaveText([
    new RegExp(`${al.name} v ${bea.name}`),
  ]);
  await expect(page.getByRole("list", { name: "Division 2 Games" }).getByRole("listitem")).toHaveText([
    new RegExp(`${cy.name} v ${di.name}.*Score needed`),
    new RegExp(`${cy.name} v ${em.name}.*Score needed`),
    new RegExp(`${di.name} v ${em.name}.*Score needed`),
  ]);

  // A withdrawn Team stays in its place until the close (#292). Em withdraws in another tab while this one has her
  // picked: the move is refused in words of its own, and then she isn't offered.
  await page.goto(leaguePage);
  await move.getByLabel("Team").selectOption({ label: `${em.name} · Division 2` });
  await move.getByLabel("To Division").selectOption({ label: "Division 1" });
  const otherTab = await page.context().newPage();
  await otherTab.goto(leaguePage);
  const emRow = otherTab.getByRole("list", { name: "Players in the league" }).getByRole("listitem").filter({ hasText: em.name });
  await emRow.getByRole("button", { name: `Withdraw ${em.name}` }).click();
  await otherTab.getByRole("button", { name: "Withdraw from the league" }).click();
  await expect(emRow).toContainText("Withdrawn");
  await otherTab.close();
  await move.getByRole("button", { name: "Move" }).click();
  await expect(move.getByRole("alert")).toContainText("That Team has withdrawn, so it stays where it is until the Stage closes.");
  await expect(move.getByLabel("Team").locator("option", { hasText: em.name })).toHaveCount(0);
  await expect(move.getByLabel("Team").locator("option", { hasText: di.name })).toHaveCount(1);

  // Em doesn't count toward the two a Division keeps: Di can't leave Cy the only one still playing (#292).
  await moveTo(di.name, 2, 1);
  await expect(move.getByRole("alert")).toContainText("That would leave its Division with one Team still playing.");
});

test("a Player can't open a Manager's League pages", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await page.goto("/manage/leagues/new");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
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
  // Its Stage runs a year, so its deadline is far off (see createLeague).
  await createLeague(page, league, "Foursomes", { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }

  // Five: one Division of 4, and Eve below it, to leave out before it can start.
  await page.getByRole("link", { name: "Start the league" }).click();
  await expect(page.getByRole("list", { name: "Division 1" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: /Not in a Division · leave out 1, or add 3 more/ })).toBeVisible();
  const confirm = page.getByRole("button", { name: "Confirm and start" });
  await expect(confirm).toBeDisabled();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: `Leave out ${eve.name}` }).click();
  await confirm.click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();
  // Nobody moves Division mid-Stage in Foursomes.
  await expect(page.getByRole("region", { name: "Move a Team" })).toHaveCount(0);

  // The ladder: 3 Games of rotating pairs.
  await page.getByRole("link", { name: "See the ladder" }).click();
  const games = page.getByRole("list", { name: "Division 1 Games" }).getByRole("listitem");
  await expect(games).toHaveText([
    new RegExp(`^${ann.name} & ${bob.name} v ${cat.name} & ${dan.name}`),
    new RegExp(`^${ann.name} & ${cat.name} v ${bob.name} & ${dan.name}`),
    new RegExp(`^${ann.name} & ${dan.name} v ${bob.name} & ${cat.name}`),
  ]);

  // Ann and Dan win 6–3: each of them banks 6, Bob and Cat 3.
  await games.nth(2).getByRole("link").click();
  await expect(page.getByRole("heading", { name: `${ann.name} & ${dan.name} v ${bob.name} & ${cat.name}`, level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Record the score (manager)" }).click();
  const tap = async (side: string, times: number) => {
    const more = page.getByRole("group", { name: `Set, ${side}` }).getByRole("button", { name: "One more" });
    for (let i = 0; i < times; i++) await more.click();
  };
  await tap(`${ann.name} & ${dan.name}`, 6);
  await tap(`${bob.name} & ${cat.name}`, 3);
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The score's in. The players" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the ladder" }).click();
  const standings = page
    .getByRole("table", { name: "Division 1 standings" })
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
  const unscored = page.getByRole("region", { name: "To do" }).getByRole("list", { name: "Games with no score" });
  for (const [winners, losers] of [
    [`${ann.name} & ${bob.name}`, `${cat.name} & ${dan.name}`],
    [`${ann.name} & ${cat.name}`, `${bob.name} & ${dan.name}`],
  ]) {
    await unscored
      .getByRole("listitem")
      .filter({ hasText: `${winners} v ${losers}` })
      .getByRole("link", { name: "Settle" })
      .click();
    await page.getByRole("link", { name: "Record the score (manager)" }).click();
    await tap(winners, 6);
    await page.getByRole("button", { name: "Save score" }).click();
    await expect(page.getByRole("status").filter({ hasText: "The score's in. The players" })).toBeVisible();
    await page.goto(leaguePage);
  }

  // The close screen gives each Player's games banked: Ann 6+6+6, Bob 6+0+3, Cat 0+6+3, Dan 0+0+6. One Division: nobody moves.
  await page.getByRole("region", { name: "To do" }).getByRole("link", { name: "Close Stage 1" }).click();
  await expect(page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem")).toHaveText([
    new RegExp(`${ann.name}.*18 games`),
    new RegExp(`${bob.name}.*9 games`),
    new RegExp(`${cat.name}.*9 games`),
    new RegExp(`${dan.name}.*6 games`),
  ]);
  await expectNoSeriousA11yViolations(page);
});

test("Foursomes Players level for last say who goes down, and the close screen keeps it", async ({ page, browser }, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Foursomes Ties");
  const players = ["Ann Tie", "Bob Tie", "Cat Tie", "Dan Tie", "Eve Tie", "Fay Tie", "Gus Tie", "Hal Tie"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `tie-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [ann, bob, cat, dan, eve, fay, gus, hal] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  await createLeague(page, league, "Foursomes", { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();

  // The first place's pair wins every Game 6–0: Ann and Eve 18; Bob, Cat and Dan level for last on 6, which sends one down.
  const pairs = [
    [ann, bob, cat, dan],
    [ann, cat, bob, dan],
    [ann, dan, bob, cat],
    [eve, fay, gus, hal],
    [eve, gus, fay, hal],
    [eve, hal, fay, gus],
  ];
  for (const [a, b, c, d] of pairs) {
    const winners = `${a.name} & ${b.name}`;
    await page
      .getByRole("region", { name: "To do" })
      .getByRole("list", { name: "Games with no score" })
      .getByRole("listitem")
      .filter({ hasText: `${winners} v ${c.name} & ${d.name}` })
      .getByRole("link", { name: "Settle" })
      .click();
    await page.getByRole("link", { name: "Record the score (manager)" }).click();
    const more = page.getByRole("group", { name: `Set, ${winners}` }).getByRole("button", { name: "One more" });
    for (let i = 0; i < 6; i++) await more.click();
    await page.getByRole("button", { name: "Save score" }).click();
    await expect(page.getByRole("status").filter({ hasText: "The score's in. The players" })).toBeVisible();
    await page.goto(leaguePage);
  }

  // Cat, one of the three, says Bob goes down, though ladder order would send Dan.
  const catContext = await browser.newContext();
  const catPage = await catContext.newPage();
  await logIn(catPage, testInfo, cat.email);
  await catPage.goto(leaguePage.replace("/manage/leagues/", "/leagues/"));
  const ask = catPage.getByRole("group", { name: "Who goes down from Division 1?" });
  await expect(ask).toContainText(`${bob.name}, ${cat.name} and ${dan.name} are level on games.`);
  await expectNoSeriousA11yViolations(catPage);
  await ask.getByRole("radio", { name: bob.name }).check();
  await catPage.getByRole("button", { name: "Save" }).click();
  await expect(catPage.getByText(`${cat.name} said ${bob.name} goes down.`)).toBeVisible();
  const standings = catPage
    .getByRole("table", { name: "Division 1 standings" })
    .getByRole("row")
    .filter({ has: catPage.getByRole("rowheader") });
  await expect(standings.last()).toHaveText(new RegExp(`${bob.name}.*▼ down`));
  await catContext.close();

  // The Manager's close screen keeps their order, Bob last, and says so; nothing holds the Stage now.
  await page.goto(leaguePage);
  await page.getByRole("region", { name: "To do" }).getByRole("link", { name: "Close Stage 1" }).click();
  await expect(page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem").last()).toHaveText(
    new RegExp(`${bob.name}.*6 games · the players say down`),
  );
});

test("two Players say when they're free, see the time that suits both, and agree the Date, start time and court", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Arranging");
  const [una, vic] = ["Una Arr", "Vic Arr"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `arrange-${name.split(" ")[0].toLowerCase()}`),
  }));

  // Its one Stage is December 2030: every day of it is still to come, whenever this runs.
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of [una, vic]) await addClubPlayer(page, name, email);
  await createLeague(page, league, undefined, { starts: "2030-12-01", ends: "2030-12-31" });
  for (const { name, email } of [una, vic]) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const ladder = new URL(page.url()).pathname.replace("/manage/leagues/", "/leagues/");

  // The day's box is visually hidden: a person taps the day it labels.
  const tick = (who: Page, day: string) => who.getByRole("checkbox", { name: day }).locator("xpath=..").click();
  // A listed day's own window, behind its "Change".
  const ownTime = async (who: Page, day: string, from: string, to: string) => {
    await who.getByRole("button", { name: `Change ${day}` }).click();
    await who.getByRole("group", { name: day }).getByText("From – to").click();
    await who.getByLabel(`${day}, from`).fill(from);
    await who.getByLabel(`${day}, to`).fill(to);
  };
  const save = async (who: Page) => {
    // Its own answer, not just "Got it!": after the first save that's on the page already, so a second save would
    // seem done at once, and what follows (a reload) could cut it short (#301).
    const answered = who.waitForResponse(
      (response) => response.request().method() === "POST" && "next-action" in response.request().headers(),
    );
    await who.getByRole("button", { name: "Save my days" }).click();
    await answered;
    await expect(who.getByRole("status").filter({ hasText: "Got it!" })).toBeVisible();
  };
  const days = (who: Page) => who.getByRole("list", { name: "Your days" }).getByRole("listitem");

  // Una's default times, on her profile: Thursday evenings. They don't make any day free.
  const unaContext = await browser.newContext();
  const unaPage = await unaContext.newPage();
  await logIn(unaPage, testInfo, una.email);
  await unaPage.goto("/profiles");
  await unaPage.getByRole("link", { name: "Your usual week" }).click();
  await expect(unaPage.getByRole("heading", { name: "Your usual week", level: 1 })).toBeVisible();
  await unaPage.getByRole("group", { name: "Thursday" }).getByText("From – to").click();
  await unaPage.getByLabel("Thursday, from").fill("18:00");
  await unaPage.getByLabel("Thursday, to").fill("22:00");
  await unaPage.getByRole("button", { name: "Save my week" }).click();
  await expect(unaPage.getByRole("status").filter({ hasText: "All set!" })).toBeVisible();
  await expectNoSeriousA11yViolations(unaPage);

  // She picks Tuesday the 10th and Thursday the 12th: each takes its default.
  await unaPage.goto(`${ladder}/availability`);
  await expect(unaPage.getByRole("heading", { name: "Your availability", level: 1 })).toBeVisible();
  await expect(unaPage.getByText("Mon–Wed any time · Thu 18:00–22:00 · Fri–Sun any time")).toBeVisible();
  await expect(days(unaPage)).toHaveCount(0);
  await tick(unaPage, "Tuesday 10 December");
  await tick(unaPage, "Thursday 12 December");
  await expect(days(unaPage)).toHaveText([/^Tue 10 Dec · any time usual/, /^Thu 12 Dec · 18:00–22:00 usual/]);
  await save(unaPage);
  // Saved, the page starts afresh from what was saved; a second save there keeps it, and a day's own time
  // survives its row being folded away.
  await tick(unaPage, "Wednesday 11 December");
  await ownTime(unaPage, "Wednesday 11 December", "09:00", "11:00");
  await unaPage.getByRole("button", { name: "Done with Wednesday 11 December" }).click();
  await save(unaPage);
  await unaPage.reload();
  await expect(days(unaPage)).toHaveText([
    /^Tue 10 Dec · any time usual/,
    /^Wed 11 Dec · 09:00–11:00 changed/,
    /^Thu 12 Dec · 18:00–22:00 usual/,
  ]);
  await expectNoSeriousA11yViolations(unaPage);

  // Vic: a window that ends before it starts saves nothing, and says so.
  const vicContext = await browser.newContext();
  const vicPage = await vicContext.newPage();
  await logIn(vicPage, testInfo, vic.email);
  await vicPage.goto(`${ladder}/availability`);
  await tick(vicPage, "Saturday 14 December");
  await ownTime(vicPage, "Saturday 14 December", "20:00", "18:00");
  await vicPage.getByRole("button", { name: "Save my days" }).click();
  await expect(vicPage.getByRole("alert").filter({ hasText: "That didn't save" })).toContainText("ends before it starts");
  await vicPage.reload();
  await expect(vicPage.getByRole("checkbox", { name: "Saturday 14 December" })).not.toBeChecked();
  // He picks the 12th from 19:00 to 23:00, and the 13th at his default, any time.
  await tick(vicPage, "Thursday 12 December");
  await ownTime(vicPage, "Thursday 12 December", "19:00", "23:00");
  await tick(vicPage, "Friday 13 December");
  await save(vicPage);

  // Vic opens their Game: the 12th suits both from 19:00 to 22:00, and the form starts there.
  await vicPage.goto(ladder);
  await vicPage.getByRole("list", { name: "Division 1 Games" }).getByRole("link").click();
  const when = vicPage.getByRole("region", { name: "When to play" });
  await expect(when.getByRole("list", { name: "Days that suit everyone" }).getByRole("listitem")).toHaveText(["Thu 12 Dec, 19:00–22:00"]);
  await expect(when.getByLabel("Agreed date")).toHaveValue("2030-12-12");
  await expect(when.getByLabel("Start time")).toHaveValue("19:00");
  // A date needs a start time.
  await when.getByLabel("Start time").fill("");
  await when.getByRole("button", { name: "Save" }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: "Add a start time to go with the date." })).toBeVisible();
  // A court note with a semicolon and a comma, which a calendar file must escape.
  await vicPage.getByRole("region", { name: "When to play" }).getByLabel("Court (optional)").fill("6; astro, back");
  await vicPage.getByRole("region", { name: "When to play" }).getByRole("button", { name: "Save" }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: "Everyone in the game can see when it's on" })).toBeVisible();
  await expect(vicPage.getByRole("region", { name: "When to play" }).getByRole("note")).toHaveText(
    `Agreed for Thu 12 Dec, 19:00 · 6; astro, back, set by ${vic.name}`,
  );
  await expectNoSeriousA11yViolations(vicPage);
  const vicGame = vicPage.url();

  // "Add to calendar" (#9 part 3, #276): an hour from 19:00 on the 12th (GMT, so the same in UTC), named for both, at the court.
  const [download] = await Promise.all([vicPage.waitForEvent("download"), vicPage.getByRole("link", { name: "Add to calendar" }).click()]);
  const calendar = readFileSync((await download.path())!, "utf8");
  expect(download.suggestedFilename()).toBe("game-2030-12-12.ics");
  expect(calendar).toContain("DTSTART:20301212T190000Z\r\nDTEND:20301212T200000Z\r\n");
  expect(calendar).toContain(`SUMMARY:Tennis: ${una.name} v ${vic.name}\r\n`);
  expect(calendar).toContain("LOCATION:6\\; astro\\, back\r\n");
  // Every line within 75 octets; the description, folded, reads whole once unfolded.
  expect(calendar.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  expect(calendar.replaceAll("\r\n ", "")).toContain(`DESCRIPTION:${league}\\, Riverside Tennis Club. Division 1\\, Stage 1.\r\n`);

  // Una sees it on Home and on the ladder.
  await unaPage.goto("/");
  await expect(unaPage.getByRole("list", { name: `Your games in ${league}` })).toContainText(
    "Agreed for Thu 12 Dec, 19:00 · 6; astro, back",
  );
  await unaPage.goto(ladder);
  await expect(unaPage.getByRole("list", { name: "Division 1 Games" })).toContainText("Agreed for Thu 12 Dec, 19:00 · 6; astro, back");
  await unaContext.close();

  // Vic clears the date: nothing is agreed now, and the message says so (#318 review).
  await vicPage.getByRole("region", { name: "When to play" }).getByLabel("Agreed date").fill("");
  await vicPage.getByRole("region", { name: "When to play" }).getByLabel("Start time").fill("");
  await vicPage.getByRole("region", { name: "When to play" }).getByRole("button", { name: "Change" }).click();
  await expect(vicPage.getByRole("status").filter({ hasText: "There's no agreed date now. Any of you can set one." })).toBeVisible();
  await expect(vicPage.getByRole("region", { name: "When to play" }).getByRole("link", { name: "Add to calendar" })).toHaveCount(0);

  // While Vic still has the form open, the Manager marks the Game not played: Vic's change is refused, in words about arranging.
  await page.goto(vicGame);
  await page.getByRole("button", { name: "Mark not played (manager)" }).click();
  await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();
  await vicPage.getByRole("region", { name: "When to play" }).getByRole("button", { name: "Save" }).click();
  await expect(
    vicPage.getByRole("status").filter({ hasText: "That didn't save. A manager has marked this game as not played." }),
  ).toBeVisible();
  await vicContext.close();
});

test("a Player asks to leave and takes it back, a Manager declines one and accepts another, withdraws a Team directly, and the close takes both off the ladder", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Leaving Ladder");
  const players = ["Una Leaves", "Vic Leaves", "Wes Leaves", "Xan Leaves"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `leaves-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [una, vic, wes, xan] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  await createLeague(page, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();

  // Vic asks to leave from his card on Leagues, takes it back, and asks again.
  const vicContext = await browser.newContext();
  const vicPage = await vicContext.newPage();
  await logIn(vicPage, testInfo, vic.email);
  await vicPage.goto("/leagues");
  const vicCard = vicPage.getByRole("region", { name: league });
  const ask = async () => {
    await vicCard.getByRole("button", { name: "Ask to leave" }).click();
    await expect(vicPage.getByRole("dialog", { name: `Leave ${league}?` })).toContainText("until Stage 1 closes");
    await vicPage.getByRole("button", { name: `Ask to leave ${league}` }).click();
    await expect(vicCard.getByText("Asked to leave")).toBeVisible();
  };
  await ask();
  await expectNoSeriousA11yViolations(vicPage);
  await vicCard.getByRole("button", { name: `Take back the request to leave ${league}` }).click();
  await expect(vicCard.getByRole("button", { name: "Ask to leave" })).toBeVisible();
  await ask();

  // Wes asks too; the Manager declines his, and Wes sees it.
  const wesContext = await browser.newContext();
  const wesPage = await wesContext.newPage();
  await logIn(wesPage, testInfo, wes.email);
  await wesPage.goto("/leagues");
  const wesCard = wesPage.getByRole("region", { name: league });
  await wesCard.getByRole("button", { name: "Ask to leave" }).click();
  await wesPage.getByRole("button", { name: `Ask to leave ${league}` }).click();
  await expect(wesCard.getByText("Asked to leave")).toBeVisible();

  await page.goto(leaguePage);
  const requests = page.getByRole("list", { name: "Requests to leave" }).getByRole("listitem");
  await expect(requests).toHaveText([new RegExp(vic.name), new RegExp(wes.name)]);
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: `Decline ${wes.name}'s request to leave` }).click();
  await expect(requests).toHaveText([new RegExp(vic.name)]);
  await wesPage.reload();
  await expect(wesCard.getByText(/A manager kept you in on/)).toBeVisible();
  await wesContext.close();

  // The Manager accepts Vic's, after a sheet that says what follows, and withdraws Xan directly.
  await page.getByRole("button", { name: `Accept ${vic.name} leaving` }).click();
  await expect(page.getByRole("dialog", { name: `${vic.name} leaving?` })).toContainText("Its games without a score go to your to-do");
  await page.getByRole("button", { name: `Accept: ${vic.name} leaves the league` }).click();
  await expect(page.getByRole("list", { name: "Requests to leave" })).toHaveCount(0);
  const playerRow = (name: string) =>
    page.getByRole("list", { name: "Players in the league" }).getByRole("listitem").filter({ hasText: name });
  await expect(playerRow(vic.name)).toContainText("Withdrawn");
  await playerRow(xan.name)
    .getByRole("button", { name: `Withdraw ${xan.name}` })
    .click();
  await page.getByRole("button", { name: "Withdraw from the league" }).click();
  await expect(playerRow(xan.name)).toContainText("Withdrawn");
  await expect(playerRow(una.name).getByRole("button", { name: `Withdraw ${una.name}` })).toBeVisible();
  await expect(playerRow(vic.name).getByRole("button", { name: `Withdraw ${vic.name}` })).toHaveCount(0);

  // Vic's card says he has left; on the ladder he's marked, and his Games say why they won't be played.
  await vicPage.reload();
  await expect(vicCard.getByText(/You left this league on .*Your place stays on the ladder until Stage 1 closes/)).toBeVisible();
  await page.getByRole("link", { name: "See the ladder" }).click();
  const standings = page
    .getByRole("table", { name: "Division 1 standings" })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings.filter({ hasText: vic.name })).toContainText("Withdrawn");
  await expect(standings.filter({ hasText: una.name })).not.toContainText("Withdrawn");
  await page
    .getByRole("list", { name: "Division 1 Games" })
    .getByRole("link", { name: new RegExp(`${una.name} v ${vic.name}|${vic.name} v ${una.name}`) })
    .click();
  await expect(page.getByRole("note").filter({ hasText: "left the league, so this game won't be played" })).toContainText(vic.name);
  await expectNoSeriousA11yViolations(page);

  // The Manager marks every Game left not played, then closes: Vic and Xan leave, nobody else moves.
  await page.goto(leaguePage);
  const toDo = page.getByRole("region", { name: "To do" });
  for (let left = 6; left > 0; left--) {
    await toDo.getByRole("link", { name: "Settle" }).first().click();
    await page.getByRole("button", { name: "Mark not played (manager)" }).click();
    await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();
    await page.goto(leaguePage);
  }
  await toDo.getByRole("link", { name: "Close Stage 1" }).click();
  const order = page.getByRole("list", { name: "Division 1 order" }).getByRole("listitem");
  await expect(order.filter({ hasText: vic.name })).toContainText("leaves");
  await expect(order.filter({ hasText: xan.name })).toContainText("leaves");
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toBeVisible();
  await page.getByRole("link", { name: "See the ladder" }).click();
  await expect(standings).toHaveText([new RegExp(una.name), new RegExp(wes.name)]);
  // On the Manager page, Vic stays as he was: Withdrawn, with nothing to press (#277 review).
  await page.goto(leaguePage);
  await expect(playerRow(vic.name)).toContainText("Withdrawn");
  await expect(playerRow(vic.name).getByRole("button")).toHaveCount(0);
  await vicPage.reload();
  await expect(vicCard.getByText(/You left this league on .*Results you've played stay\./)).toBeVisible();
  await vicContext.close();
});

test("at the close, a Player waiting for a place takes a withdrawn Team's place, not a joiner's too", async ({ page }, testInfo) => {
  test.slow();
  const league = uniqueName(testInfo, "Replacing Ladder");
  const players = ["Abe Replaced", "Bo Replaced", "Cy Replaced", "Dee Replaced"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `replaced-${name.split(" ")[0].toLowerCase()}`),
  }));
  const [abe, bo, cy, dee] = players;

  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of players) await addClubPlayer(page, name, email);
  await createLeague(page, league, undefined, { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  for (const { name, email } of players) {
    await page.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await page.getByRole("button", { name: "Add to league" }).click();
    await expect(page.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  // Dee waits off the ladder; Abe, Bo and Cy play in one Division.
  await page.getByRole("link", { name: "Start the league" }).click();
  await page.getByRole("button", { name: `Leave out ${dee.name}` }).click();
  await page.getByRole("button", { name: "Confirm and start" }).click();
  await expect(page.getByRole("status").filter({ hasText: "has started" })).toBeVisible();
  const leaguePage = page.url();

  // Cy withdraws, and every Game is marked not played.
  const playerRow = (name: string) =>
    page.getByRole("list", { name: "Players in the league" }).getByRole("listitem").filter({ hasText: name });
  await playerRow(cy.name)
    .getByRole("button", { name: `Withdraw ${cy.name}` })
    .click();
  await page.getByRole("button", { name: "Withdraw from the league" }).click();
  await expect(playerRow(cy.name)).toContainText("Withdrawn");
  const toDo = page.getByRole("region", { name: "To do" });
  for (let left = 3; left > 0; left--) {
    await toDo.getByRole("link", { name: "Settle" }).first().click();
    await page.getByRole("button", { name: "Mark not played (manager)" }).click();
    await expect(page.getByRole("region", { name: "Not played" })).toBeVisible();
    await page.goto(leaguePage);
  }

  // On the close screen, Dee can join at the bottom or take Cy's place, not both.
  await toDo.getByRole("link", { name: "Close Stage 1" }).click();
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
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stage 1 is closed" })).toBeVisible();

  // Stage 2: Dee in Cy's place, at the bottom where Cy was; nobody else moved.
  await page.getByRole("link", { name: "See the ladder" }).click();
  const standings = page
    .getByRole("table", { name: "Division 1 standings" })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([new RegExp(abe.name), new RegExp(bo.name), new RegExp(dee.name)]);
});
