import { searchWord } from "@/words/controls";
import { clubEventWords } from "@/words/club-events";
import { grantRole, ROLE_NAMES, memberActionWords } from "@/words/club-roles";
import { manageWords } from "@/words/manage";
import { navigationWords } from "@/words/navigation";
import { mainNav, managerLinks } from "./support/nav";
import { levelWords, levelNotices, saveLevelLabel } from "@/words/members";
import { clubRatingsWords } from "@/words/club-ratings";
import { memberSearchWords } from "@/words/member-search";
import { expect, test } from "./support/chromatic";
import { asAdmin } from "./support/api";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer } from "./support/league";
import { openMember } from "./support/members";
import { playerFormWords, profileWords } from "@/words/profiles";

test.use({ disableAutoSnapshot: true });

test("a Club's manager gives a member a level, which the member sees but can't change", async ({ page, browser }, testInfo) => {
  test.slow();
  const email = personaEmail(testInfo, "graded");
  const name = uniqueName(testInfo, "Gwen Graded");

  const manager = await (await browser.newContext()).newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, name, email);

  await openMember(manager, name);
  const levelFilter = manager.getByLabel(memberSearchWords.level, { exact: true });
  await levelFilter.selectOption({ label: memberSearchWords.noLevel });
  await manager.getByRole("button", { name: searchWord }).click();
  await expect(manager.getByRole("status")).toContainText(memberSearchWords.levelFilter("none"));
  await manager.getByRole("button", { name: levelWords.open(name) }).click();
  const sheet = manager.getByRole("dialog", { name: levelWords.title(name) });
  await expect(sheet.getByLabel(memberSearchWords.level)).toHaveValue("");
  await expect(sheet.getByRole("spinbutton")).toHaveCount(0);
  // Beside it, the Ratings worked out from results each night: none yet for someone just added.
  await expect(sheet.getByRole("term")).toHaveText([levelWords.doubles, levelWords.singles]);
  await expect(sheet.getByRole("definition").first()).toHaveText(clubRatingsWords.pending);
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByLabel(memberSearchWords.level).selectOption("4");
  await sheet.getByRole("button", { name: saveLevelLabel(name) }).click();

  await expect(manager.getByRole("status").getByText(name, { exact: true })).toBeVisible();
  await expect(levelFilter).toHaveValue("none");
  await expect(manager.getByRole("button", { name: levelWords.open(name) })).toHaveCount(0);
  await manager.getByRole("link", { name: memberSearchWords.clear }).click();
  await expect(levelFilter).toHaveValue("");
  await expect(manager.getByLabel(memberSearchWords.name)).toHaveValue("");
  await openMember(manager, name);
  await expect(manager.getByText(`${name} · ${clubRatingsWords.level(4)}`)).toBeVisible();
  // Stored: it opens with what was saved.
  await manager.reload();
  await manager.getByRole("button", { name: levelWords.open(name) }).click();
  await expect(manager.getByRole("dialog", { name: levelWords.title(name) }).getByLabel(memberSearchWords.level)).toHaveValue("4");

  // The member sees their level on Profiles, beside the club that gave it, and has no way to change it.
  await logIn(page, testInfo, email);
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await expect(page.getByText(new RegExp(`^${profileWords.clubs.memberOf(".+")} · ${profileWords.clubs.level(4)}$`))).toBeVisible();
  await page.getByRole("button", { name: profileWords.players.edit.title(name) }).click();
  const edit = page.getByRole("dialog", { name: profileWords.players.edit.title(name) });
  await expect(edit.getByText(/^.+: 4$/)).toBeVisible();
  await expect(edit.getByText(playerFormWords.level.hint)).toBeVisible();
  await expect(edit.getByRole("combobox", { name: playerFormWords.level.label })).toHaveCount(0);
  await expect(edit.getByText("Rating")).toHaveCount(0);
});

test("a level for someone who left the club while the sheet was open isn't saved, and the page says so", async ({ browser }, testInfo) => {
  test.slow();
  const name = uniqueName(testInfo, "Lou Leaver");

  const manager = await (await browser.newContext()).newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, name, personaEmail(testInfo, "leaver"));
  await openMember(manager, name);
  await manager.getByRole("button", { name: levelWords.open(name) }).click();
  const sheet = manager.getByRole("dialog", { name: levelWords.title(name) });

  // Meanwhile another manager removes them from the club.
  const path = { clubId: process.env.E2E_CLUB_ID! };
  const [leaver] = (await asAdmin().GET("/clubs/{clubId}/members", { params: { path, query: { q: name } } })).data!.members;
  await asAdmin().DELETE("/clubs/{clubId}/members/{playerId}", { params: { path: { ...path, playerId: leaver.playerId } } });

  await sheet.getByLabel(memberSearchWords.level).selectOption("2");
  await sheet.getByRole("button", { name: saveLevelLabel(name) }).click();
  await expect(manager.getByText(levelNotices.words.refused.gone.description)).toBeVisible();
  await expect(manager.getByRole("status").getByText(name, { exact: true })).toHaveCount(0);
});

test("a Club's manager makes a member a Social manager and a League manager, and takes one back", async ({ page, browser }, testInfo) => {
  test.slow();
  const email = personaEmail(testInfo, "social");
  const name = uniqueName(testInfo, "Sol Social");

  const manager = await (await browser.newContext()).newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, name, email);

  await openMember(manager, name);
  await manager.getByRole("button", { name: memberActionWords.roleFor(email) }).click();
  const sheet = manager.getByRole("dialog", { name: memberActionWords.roleFor(name) });
  await expect(sheet).toContainText(memberActionWords.socialRole);
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: grantRole("SocialManager") }).click();
  await expect(manager.getByText(ROLE_NAMES.SocialManager, { exact: true })).toBeVisible();

  // A Social manager alone has Manage, with the club's Socials to create and run, and no Leagues.
  await logIn(page, testInfo, email);
  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", name);
  await expect(mainNav(page).getByRole("link")).toHaveText(managerLinks);
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await expect(page.getByRole("heading", { name: `${navigationWords.socials} (0)` })).toBeVisible();
  await expect(page.getByText(clubEventWords.noSocialsToRun)).toBeVisible();
  await expect(page.getByRole("link", { name: clubEventWords.newSocial })).toBeVisible();
  await expect(page.getByRole("link", { name: clubEventWords.newLeague })).toHaveCount(0);

  // The sheet now offers only the roles they don't have, and more than one can be held.
  await manager.getByRole("button", { name: memberActionWords.roleFor(email) }).click();
  const again = manager.getByRole("dialog", { name: memberActionWords.roleFor(name) });
  await expect(again.getByRole("button", { name: grantRole("SocialManager") })).toHaveCount(0);
  await again.getByRole("button", { name: grantRole("LeagueManager") }).click();
  await expect(manager.getByText(ROLE_NAMES.LeagueManager, { exact: true })).toBeVisible();
  await expect(manager.getByText(ROLE_NAMES.SocialManager, { exact: true })).toBeVisible();
  // With those two, coaching is the one role left to give.
  await manager.getByRole("button", { name: memberActionWords.roleFor(email) }).click();
  const remaining = manager.getByRole("dialog", { name: memberActionWords.roleFor(name) });
  await expect(remaining.getByRole("button", { name: grantRole("CoachingManager") })).toBeVisible();
  await expect(remaining.getByRole("button", { name: grantRole("SocialManager") })).toHaveCount(0);
  await expect(remaining.getByRole("button", { name: grantRole("LeagueManager") })).toHaveCount(0);

  // Taking the Social manager role, back on the Club's page, leaves the League manager one.
  await manager.goto("/manage");
  const roles = manager.getByRole("list", { name: manageWords.rolesOf(email) });
  await expect(roles.getByRole("listitem")).toHaveText([ROLE_NAMES.LeagueManager, ROLE_NAMES.SocialManager]);
  // One Remove for the person: with two roles, it asks which.
  await manager.getByRole("button", { name: manageWords.removeRole(email) }).click();
  await manager
    .getByRole("dialog", { name: manageWords.chooseRole })
    .getByRole("button", { name: manageWords.confirm(ROLE_NAMES.SocialManager.toLowerCase()) })
    .click();
  await expect(roles).not.toContainText(ROLE_NAMES.SocialManager);
  await expect(roles).toContainText(ROLE_NAMES.LeagueManager);
  await expect(
    manager.getByRole("button", { name: manageWords.remove({ email, role: ROLE_NAMES.LeagueManager.toLowerCase() }) }),
  ).toBeVisible();
  await page.reload();
  await expect(mainNav(page).getByRole("link")).toHaveText(managerLinks);
});
