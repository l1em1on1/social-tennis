import { managerNotices } from "@/words/league-notices";
import { homeWords } from "@/words/home";
import { leagueManagerWords } from "@/words/league-management";
import { pageErrorWords } from "@/words/page-errors";
import { clubEventWords } from "@/words/club-events";
import { grantRole, ROLE_NAMES, memberActionWords } from "@/words/club-roles";
import { manageWords } from "@/words/manage";
import { ladderWords } from "@/words/ladder";
import { navigationWords } from "@/words/navigation";
import { mainNav, managerLinks, playerLinks } from "./support/nav";
import { expect, test } from "./support/chromatic";
import type { Page } from "@playwright/test";
import { uniqueName, userIdOf } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { createLeague } from "./support/league";
import { openMember } from "./support/members";
import { clubManager, clubPlayer, suiteClub, unstartedLeague, type Player } from "./support/scenarios";

test.use({ disableAutoSnapshot: true });

const pathOf = (page: Page): string => new URL(page.url()).pathname;

test("a Club's manager makes a member a League manager, who creates a League and runs that alone", async ({ page, browser }, testInfo) => {
  // Three axe scans, and a League created on screen: over the default timeout on a busy real-API run.
  test.slow();
  // A League of the Club's, and a member who doesn't run it.
  const clubs = await unstartedLeague({ name: "The Club's League", players: ["Robin Runner"], in: 0 });
  const [robin] = clubs.players;
  const { name, email } = robin;
  const own = uniqueName(testInfo, "Robin's League");
  const manager = await (await browser.newContext()).newPage();
  await clubs.manager.signIn(manager);

  await robin.signIn(page);
  await page.goto("/");
  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", name);
  await expect(mainNav(page).getByRole("link")).toHaveText(playerLinks);

  await openMember(manager, name);
  await manager.getByRole("button", { name: memberActionWords.roleFor(email) }).click();
  const sheet = manager.getByRole("dialog", { name: memberActionWords.roleFor(name) });
  await expect(sheet).toContainText(memberActionWords.roleLimit);
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: grantRole("LeagueManager") }).click();
  await expect(manager.getByText(ROLE_NAMES.LeagueManager, { exact: true })).toBeVisible();

  // Takes effect on their next page: the Club's Leagues they run, and a way to a new one. No members, no join link.
  await page.reload();
  await expect(mainNav(page).getByRole("link")).toHaveText(managerLinks);
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await expect(page.getByText(clubEventWords.noLeaguesToRun)).toBeVisible();
  for (const heading of [manageWords.link, manageWords.asking, manageWords.managers]) {
    await expect(page.getByRole("heading", { name: heading })).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: manageWords.members })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // Its Stages are far off, so nothing here depends on today's date.
  await createLeague(page, own, undefined, { starts: "2030-12-01", ends: "2031-03-31" });
  const ownPath = pathOf(page);
  // Theirs, by name alone: no emails, and no Remove on their own row, as a manager of the club takes it from them.
  const managers = page.getByRole("list", { name: leagueManagerWords.managers });
  await expect(managers).toContainText(name);
  await expect(managers).not.toContainText("@");
  await expect(page.getByRole("button", { name: leagueManagerWords.removeManager({ who: name, runName: own }) })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  await page.goto("/manage");
  await expect(page.getByRole("link", { name: own })).toBeVisible();
  await expect(page.getByRole("link", { name: clubs.name })).toHaveCount(0);
  // Another's League in the Club: they can see there is one (403), and it isn't theirs to open.
  await page.goto(clubs.managePage);
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();

  // A manager of the Club can take it back, and the role stays: they may create another.
  await manager.goto(ownPath);
  const seen = manager.getByRole("list", { name: leagueManagerWords.managers });
  await expect(seen).toContainText(name);
  await expect(seen).toContainText(email);
  await manager.getByRole("button", { name: leagueManagerWords.removeManager({ who: name, runName: own }) }).click();
  const asks = manager.getByRole("dialog", { name: leagueManagerWords.confirmManager(name) });
  await expect(asks).toBeVisible();
  await expectNoSeriousA11yViolations(manager);
  await asks.getByRole("button", { name: leagueManagerWords.removeRole }).click();
  await expect(manager.getByText(leagueManagerWords.clubRun)).toBeVisible();
  await page.goto(ownPath);
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();

  await manager.goto("/manage");
  await manager.getByRole("button", { name: manageWords.remove({ email, role: ROLE_NAMES.LeagueManager.toLowerCase() }) }).click();
  await manager
    .getByRole("dialog")
    .getByRole("button", { name: manageWords.confirm(ROLE_NAMES.LeagueManager.toLowerCase()) })
    .click();
  await expect(
    manager.getByRole("button", { name: manageWords.remove({ email, role: ROLE_NAMES.LeagueManager.toLowerCase() }) }),
  ).toHaveCount(0);
  await page.goto("/manage");
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();
});

test("a League given to a member names them to its Players, is theirs to run, and makes them a League manager", async ({
  page,
  browser,
}) => {
  // Two members of the Club, one of them a Player of its League.
  const given = await unstartedLeague({ name: "Given League", players: ["Pat Player", "Gwen Given"], in: 1 });
  const [player, runner] = given.players;

  const manager = await (await browser.newContext()).newPage();
  await given.manager.signIn(manager);
  await manager.goto(given.managePage);
  await expect(manager.getByText(leagueManagerWords.clubRun)).toBeVisible();
  await manager.getByLabel(leagueManagerWords.give).selectOption({ label: `${runner.name} (${runner.email})` });
  await manager.getByRole("button", { name: grantRole("LeagueManager") }).click();
  await expect(manager.getByRole("list", { name: leagueManagerWords.managers })).toContainText(runner.name);
  await expectNoSeriousA11yViolations(manager);

  // Its Players see a name, and never an email.
  await player.signIn(page);
  await page.goto(given.ladderPage);
  await expect(page.getByText(`Run by ${runner.name}`)).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("@");
  await expect(page.getByRole("link", { name: ladderWords.manage })).toHaveCount(0);

  // It is theirs: the ladder has a way to the Manager's page.
  const runnerPage = await (await browser.newContext()).newPage();
  await runner.signIn(runnerPage);
  await runnerPage.goto(given.ladderPage);
  await runnerPage.getByRole("link", { name: ladderWords.manage }).click();
  await expect(runnerPage.getByRole("heading", { name: given.name, level: 1 })).toBeVisible();
  // A league counts only with the role, so it came with it: they may create one too.
  await runnerPage.goto("/manage");
  await expect(runnerPage.getByRole("link", { name: given.name })).toBeVisible();
  await expect(runnerPage.getByRole("link", { name: clubEventWords.newLeague })).toBeVisible();
  await manager.goto("/manage");
  await expect(
    manager.getByRole("button", { name: manageWords.remove({ email: runner.email, role: ROLE_NAMES.LeagueManager.toLowerCase() }) }),
  ).toBeVisible();
});

test("a League's manager gives it to another League manager to run beside them, and takes it back, never from themselves", async ({
  page,
}) => {
  // Three members of the Club: its manager gives the League to the first, and makes the second a League manager.
  const shared = await unstartedLeague({ name: "Shared League", players: ["Rae Runner", "Hal Helper", "Meg Member"], in: 0 });
  const league = shared.name;
  const [rae, hal, meg] = shared.players;
  const [runner, helper, member] = [rae.name, hal.name, meg.name];
  const clubsManager = await shared.manager.api();
  await clubsManager.PUT("/leagues/{leagueId}/managers/{userId}", {
    params: { path: { leagueId: shared.id, userId: await userIdOf(rae.email) } },
  });
  const helperRole = { params: { path: { clubId: suiteClub(), userId: await userIdOf(hal.email) } } };
  await clubsManager.PUT("/clubs/{clubId}/league-managers/{userId}", helperRole);

  // The runner offers the club's league managers alone, by name: a member who isn't one isn't there.
  await rae.signIn(page);
  await page.goto(shared.managePage);
  const giveTo = page.getByLabel(leagueManagerWords.give);
  await expect(giveTo.getByRole("option", { name: helper, exact: true })).toHaveCount(1);
  await expect(giveTo.getByRole("option", { name: member })).toHaveCount(0);
  await expect(page.getByRole("button", { name: leagueManagerWords.removeManager({ who: runner, runName: league }) })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // Their role is taken meanwhile: giving it to them is refused, and the page says why.
  await giveTo.selectOption({ label: helper });
  await clubsManager.DELETE("/clubs/{clubId}/league-managers/{userId}", helperRole);
  await page.getByRole("button", { name: leagueManagerWords.assign }).click();
  const refused = page.getByRole("alert").filter({ hasText: "They aren't a league manager here any more" });
  await expect(refused).toBeVisible();

  // With the role back, they run it beside the runner, and the refusal no longer shows; then the runner takes it back.
  await clubsManager.PUT("/clubs/{clubId}/league-managers/{userId}", helperRole);
  await page.reload();
  await page.getByLabel(leagueManagerWords.give).selectOption({ label: helper });
  await page.getByRole("button", { name: leagueManagerWords.assign }).click();
  const managers = page.getByRole("list", { name: leagueManagerWords.managers });
  await expect(managers).toContainText(helper);
  await expect(refused).toHaveCount(0);
  await expect(managers).not.toContainText("@");
  await page.getByRole("button", { name: leagueManagerWords.removeManager({ who: helper, runName: league }) }).click();
  await page.getByRole("dialog").getByRole("button", { name: leagueManagerWords.removeRole }).click();
  await expect(managers).not.toContainText(helper);
  await expect(managers).toContainText(runner);
});

test("giving a League to someone who has just left the Club says so, and gives nothing", async ({ page }) => {
  const contested = await unstartedLeague({ name: "Contested League", players: ["Lena Leaving"], in: 0 });
  const league = contested.name;
  const [lena] = contested.players;
  await contested.manager.signIn(page);
  await page.goto(contested.managePage);
  await page.getByLabel(leagueManagerWords.give).selectOption({ label: `${lena.name} (${lena.email})` });

  // Meanwhile another of the Club's managers takes them out of it.
  const other = await (await clubManager()).api();
  const takeOut = async (who: Player): Promise<void> => {
    await other.DELETE("/clubs/{clubId}/members/{playerId}", { params: { path: { clubId: suiteClub(), playerId: who.playerId } } });
  };
  await takeOut(lena);

  await page.getByRole("button", { name: grantRole("LeagueManager") }).click();
  await expect(page.getByRole("alert").filter({ hasText: managerNotices.words.refused["no-player-in-club"].title })).toContainText(
    managerNotices.words.refused["no-player-in-club"].description,
  );
  await expect(page.getByText(leagueManagerWords.clubRun)).toBeVisible();

  // Given to someone who then leaves: they have no Player to be named by, and the button that takes it back says whose.
  const giveToOneWhoLeaves = async (name: string): Promise<Player> => {
    const who = await clubPlayer(contested.manager, name);
    await page.goto(contested.managePage);
    await page.getByLabel(leagueManagerWords.give).selectOption({ label: `${who.name} (${who.email})` });
    await page.getByRole("button", { name: grantRole("LeagueManager") }).click();
    await expect(page.getByRole("button", { name: leagueManagerWords.removeManager({ who: who.name, runName: league }) })).toBeVisible();
    await takeOut(who);
    return who;
  };
  const moe = await giveToOneWhoLeaves("Moe Leaving");
  await page.goto(contested.managePage);
  await expect(page.getByRole("list", { name: leagueManagerWords.managers })).toContainText(
    leagueManagerWords.unnamedTitle(leagueManagerWords.manager),
  );
  await expect(page.getByRole("button", { name: leagueManagerWords.removeManager({ who: moe.email, runName: league }) })).toBeVisible();
  await page.goto(contested.ladderPage);
  await expect(page.getByText("Run by a manager", { exact: true })).toBeVisible();

  // Two of them are counted, not repeated.
  await giveToOneWhoLeaves("Ned Leaving");
  await page.goto(contested.ladderPage);
  await expect(page.getByText("Run by 2 managers", { exact: true })).toBeVisible();
});

test("a League manager who isn't in the Club is told how to get in, not to pre-approve themselves", async ({ page }) => {
  // The API gives the role to someone with a Player in the Club: its manager makes them one, and then they leave.
  const manager = await clubManager();
  const lee = await clubPlayer(manager, "Lee Outside");
  const clubsManager = await manager.api();
  const inClub = { clubId: suiteClub() };
  await clubsManager.PUT("/clubs/{clubId}/league-managers/{userId}", {
    params: { path: { ...inClub, userId: await userIdOf(lee.email) } },
  });
  await clubsManager.DELETE("/clubs/{clubId}/members/{playerId}", { params: { path: { ...inClub, playerId: lee.playerId } } });
  await lee.signIn(page);
  await page.goto("/");

  // They manage something, so Manage is there; but they can't let anyone into a Club, themselves included.
  await expect(mainNav(page).getByRole("link", { name: navigationWords.manage })).toBeVisible();
  await expect(page.getByText(homeWords.askLink(lee.email))).toBeVisible();
  await expect(page.getByText(homeWords.addSelf(lee))).toHaveCount(0);
  await expect(page.getByRole("link", { name: homeWords.manage })).toHaveCount(0);

  // Manage has the Club whose role they hold, and no League of theirs in it yet.
  await page.goto("/manage");
  await expect(page.getByText(clubEventWords.noLeaguesToRun)).toBeVisible();
});
