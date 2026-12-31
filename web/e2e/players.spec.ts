import { searchWord } from "@/words/controls";
import { memberActionWords } from "@/words/club-roles";
import { homeWords, welcomeNotices } from "@/words/home";
import { pageErrorWords } from "@/words/page-errors";
import { signInWords } from "@/words/sign-in";
import { manageWords } from "@/words/manage";
import { addAccountWords } from "@/words/add-account";
import { memberSearchWords } from "@/words/member-search";
import { memberWords, levelWords } from "@/words/members";
import { clubRatingsWords } from "@/words/club-ratings";
import { expect, test } from "./support/chromatic";
import { addFirstPlayer, emailedLinkFor, logIn, personaEmail, uniqueName } from "./support/auth";
import { navigationWords } from "@/words/navigation";
import { mainNav } from "./support/nav";
import { club, clubManager, clubPlayer } from "./support/scenarios";
import { clubStatsWords } from "@/words/club-stats";
import { sharedJoinLink } from "./support/join";
import { openMember } from "./support/members";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { notificationWords } from "@/words/notifications";
import { playerFormWords, profileWords } from "@/words/profiles";

const { switches } = notificationWords;
const { players: playersWords, clubs: clubsWords } = profileWords;

test("a first sign-in asks for a name and who they play as; both are edited in Profiles, and the level is the club's", async ({
  page,
}, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));

  // Nobody to play as yet: no "Playing as", and the question is on Home.
  await expect(page.getByTestId("acting-player")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: homeWords.welcome })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByLabel(playerFormWords.gender.label).selectOption("Male");
  await addFirstPlayer(page, "Sam Smith");
  await expect(page.getByRole("heading", { name: homeWords.welcome })).toHaveCount(0);

  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await page.getByRole("button", { name: playersWords.edit.title("Sam Smith") }).click();
  const sheet = page.getByRole("dialog", { name: playersWords.edit.title("Sam Smith") });
  await expectNoSeriousA11yViolations(page);
  // The level is shown, not chosen: each Club's manager gives its own, and Sam is in none yet.
  await expect(sheet.getByText(playerFormWords.level.none)).toBeVisible();
  await expect(sheet.getByText(playerFormWords.level.hint)).toBeVisible();
  await expect(sheet.getByRole("combobox", { name: playerFormWords.level.label })).toHaveCount(0);
  await expect(sheet.getByLabel(playerFormWords.gender.label)).toHaveValue("Male");
  await sheet.getByLabel(playersWords.edit.nameLabel).fill("Samantha Smith");
  await sheet.getByLabel(playerFormWords.gender.label).selectOption("Female");
  await sheet.getByRole("button", { name: playersWords.edit.submit }).click();

  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", "Samantha Smith");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // The line under the name: the gender. A level is said beside each club.
  const details = page.getByRole("paragraph").filter({ hasText: /^Female$/ });
  await expect(details).toBeVisible();

  // It is stored, not just shown.
  await page.reload();
  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", "Samantha Smith");
  await expect(details).toBeVisible();
});

test("your choice about notifications stays as you leave it on Profiles", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  const updates = page.getByRole("switch", { name: switches.all.label });
  await expect(updates).toBeChecked();
  await expect(updates).toHaveAccessibleDescription(switches.all.hint.on);

  await updates.click();
  await expect(page.getByText(switches.saved)).toBeVisible();
  await expect(updates).not.toBeChecked();
  await expect(updates).toHaveAccessibleDescription(switches.all.hint.off);
  await expectNoSeriousA11yViolations(page);
  await page.reload();
  await expect(updates).not.toBeChecked();
  await expect(page.getByRole("switch", { name: switches.groups.Socials.label })).toHaveCount(0);

  await updates.click();
  await expect(page.getByText(switches.saved)).toBeVisible();
  await page.reload();
  await expect(updates).toBeChecked();
});

test("a manager can stop hearing who asks to join, on Profiles", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto("/profiles");
  const managing = page.getByRole("switch", { name: switches.groups.Managing.label });
  await expect(managing).toBeChecked();

  await managing.click();
  await expect(page.getByText(switches.saved)).toBeVisible();
  await page.reload();
  await expect(managing).not.toBeChecked();
  await expect(managing).toHaveAccessibleDescription(switches.groups.Managing.hint.off);
});

test("one group of updates can be turned off on Profiles, and the others stay on", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await page.goto("/profiles");
  const [games, socials] = [switches.groups.Games, switches.groups.Socials].map(({ label }) =>
    page.getByRole("switch", { name: label, exact: true }),
  );
  await expect(games).toBeChecked();
  await expect(socials).toBeChecked();
  await expect(page.getByRole("switch", { name: switches.groups.Managing.label })).toHaveCount(0);

  await socials.click();
  await expect(page.getByText(switches.saved)).toBeVisible();
  await expect(socials).toHaveAccessibleDescription(switches.groups.Socials.hint.off);
  await expectNoSeriousA11yViolations(page);
  await page.reload();
  await expect(socials).not.toBeChecked();
  await expect(games).toBeChecked();
});

test("a name of only spaces is refused with a message", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await page.getByLabel(homeWords.name).fill("   ");
  await page.getByRole("button", { name: homeWords.save, exact: true }).click();

  await expect(page.getByText(welcomeNotices.words.refused.name.title)).toBeVisible();
  await expect(page.getByTestId("acting-player")).toHaveCount(0);
});

test("a Player asks to join through the Club's link, and is a member once a Manager approves", async ({ page, browser }, testInfo) => {
  // Two sign-ins, several page loads and three accessibility checks: over the default timeout on a busy real-API run.
  test.slow();
  const robin = uniqueName(testInfo, "Robin Requester");
  // A Manager, in a browser of their own, shares the Club's join link.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  const { path, clubName } = await sharedJoinLink(manager);
  await expectNoSeriousA11yViolations(manager);

  // Home lists no Clubs: it says how to get in.
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await addFirstPlayer(page, robin);
  await expect(page.getByRole("heading", { name: homeWords.findClub })).toBeVisible();
  await expect(page.getByRole("button", { name: homeWords.ask })).toHaveCount(0);

  // Opening the link asks nothing yet; the button does.
  await page.goto(path);
  await expect(page.getByRole("heading", { name: homeWords.joinClub(clubName), level: 1 })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: homeWords.submit(clubName) }).click();
  await expect(page.getByRole("heading", { name: homeWords.approval })).toBeVisible();
  await mainNav(page).getByRole("link", { name: navigationWords.home }).click();
  await expect(page.getByRole("heading", { name: homeWords.waiting })).toBeVisible();

  await manager.reload();
  await manager.getByRole("button", { name: manageWords.approve(robin) }).click();
  await expect(manager.getByRole("button", { name: manageWords.approve(robin) })).toHaveCount(0);
  await managerContext.close();

  await page.reload();
  await expect(page.getByRole("heading", { name: homeWords.waiting })).toHaveCount(0);
  await expect(page.getByText(homeWords.noGames)).toBeVisible();
  await page.goto(path);
  await expect(page.getByRole("heading", { name: homeWords.member })).toBeVisible();
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await expect(page.getByText(clubsWords.memberOf(clubName), { exact: true })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("someone signed out opens a Club's join link, signs in, and is back on it to ask", async ({ page, browser }, testInfo) => {
  const sky = uniqueName(testInfo, "Sky Linked");
  const email = personaEmail(testInfo, "linked");
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  const { path, clubName } = await sharedJoinLink(manager);
  await managerContext.close();
  const code = path.split("/").pop()!;

  // Signed out, the link sends them to sign in, and the sign-in carries the link's code.
  await page.goto(path);
  await expect(page).toHaveURL(`/login?join=${code}`);
  await expect(page.getByText(signInWords.join)).toBeVisible();
  await page.getByLabel(signInWords.email).fill(email);
  await page.getByRole("button", { name: signInWords.request }).click();
  await expect(page.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();

  // The emailed link opens the join page once they're in: a name, then the button.
  await page.goto(await emailedLinkFor(testInfo, email, code));
  await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("heading", { name: homeWords.joinClub(clubName), level: 1 })).toBeVisible();
  await addFirstPlayer(page, sky);
  await expect(page).toHaveURL(path);
  await page.getByRole("button", { name: homeWords.submit(clubName) }).click();
  await expect(page.getByRole("heading", { name: homeWords.approval })).toBeVisible();
});

test("a session that has ended keeps a join link's code on the way to sign in", async ({ page }, testInfo) => {
  const code = "AAAAAAAAAAAAAAAAAAAAAA";
  // A session cookie the API no longer honours: the proxy lets it through, and the page's 401 sends it to sign in.
  await page.context().addCookies([{ name: "st_session", value: "ended", url: testInfo.project.use.baseURL! }]);

  await page.goto(`/join/${code}`);
  await expect(page).toHaveURL(`/login?join=${code}`);
  await expect(page.getByText(signInWords.join)).toBeVisible();

  // A sign-in link that lost its token keeps the code too.
  await page.goto(`/auth/verify?join=${code}`);
  await expect(page).toHaveURL(`/login?error=invalid-link&join=${code}`);
});

test("a form sent once the session has ended goes to sign in", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await page.getByLabel(homeWords.name).fill("Sam Smith");
  // It ends while the page is open: the API's 401 is the write's, not a page load's.
  await page.context().addCookies([{ name: "st_session", value: "ended", url: testInfo.project.use.baseURL! }]);
  await page.getByRole("button", { name: homeWords.save, exact: true }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("button", { name: signInWords.request })).toBeVisible();
});

test("a link that's off, reset or unknown doesn't work, and says only that", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));

  await page.goto("/join/AAAAAAAAAAAAAAAAAAAAAA");

  await expect(page.getByRole("heading", { name: homeWords.expired })).toBeVisible();
  await expect(page.getByText(homeWords.askManager)).toBeVisible();
  await expect(page.getByRole("button", { name: homeWords.ask })).toHaveCount(0);
});

test("a Manager declines a request, and the Player can ask again", async ({ page, browser }, testInfo) => {
  const dana = uniqueName(testInfo, "Dana Declined");
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  const { path, clubName } = await sharedJoinLink(manager);

  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await addFirstPlayer(page, dana);
  await page.goto(path);
  await page.getByRole("button", { name: homeWords.submit(clubName) }).click();
  await expect(page.getByRole("heading", { name: homeWords.approval })).toBeVisible();

  await manager.reload();
  await manager.getByRole("button", { name: manageWords.decline(dana) }).click();
  await expect(manager.getByText(dana)).toHaveCount(0);
  await managerContext.close();

  await page.reload();
  await expect(page.getByRole("button", { name: homeWords.submit(clubName) })).toBeVisible();
});

test("someone a Manager invited by email is in the Club as soon as they save their name", async ({ page, browser }, testInfo) => {
  const ivy = uniqueName(testInfo, "Ivy Invited");
  const email = personaEmail(testInfo, "invited");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await manager.goto("/manage");
  const clubName = (await manager.getByRole("heading", { level: 2 }).textContent()) ?? "";
  await manager.getByRole("list", { name: manageWords.counts }).getByRole("link", { name: manageWords.members }).click();
  await manager.getByRole("link", { name: addAccountWords.shortcut }).click();
  await expect(manager.getByRole("heading", { name: manageWords.addSomeone })).toBeInViewport();
  await manager.getByLabel(manageWords.email).fill(email);
  await manager.getByRole("button", { name: manageWords.add, exact: true }).click();
  await expect(manager.getByRole("status")).toContainText(addAccountWords.done);
  expect(new URL(manager.url()).search).toBe("?notice=add.invited");
  await manager.getByRole("list", { name: manageWords.counts }).getByRole("link", { name: manageWords.members }).click();
  const invite = manager.getByRole("list", { name: memberWords.addresses }).getByRole("listitem").filter({ hasText: email });
  await expect(invite).toBeVisible();

  await logIn(page, testInfo, email);
  await addFirstPlayer(page, ivy);
  await expect(page.getByText(homeWords.noGames)).toBeVisible();
  await expect(page.getByRole("heading", { name: homeWords.findClub })).toHaveCount(0);
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await expect(page.getByText(clubsWords.memberOf(clubName), { exact: true })).toBeVisible();

  // Letting Ivy in used the invite up.
  await manager.reload();
  await expect(invite).toHaveCount(0);
  await manager.getByRole("link", { name: addAccountWords.shortcut }).click();
  await manager.getByLabel(manageWords.email).fill(email);
  await manager.getByRole("button", { name: manageWords.add, exact: true }).click();
  await expect(manager.getByRole("status")).toContainText(addAccountWords.done);
  expect(new URL(manager.url()).search).toBe("?notice=add.invited");
  await managerContext.close();
});

test("a Manager removes a member, and withdraws an invite", async ({ page, browser }, testInfo) => {
  const mona = uniqueName(testInfo, "Mona Member");
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  const { path, clubName } = await sharedJoinLink(manager);

  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await addFirstPlayer(page, mona);
  await page.goto(path);
  await page.getByRole("button", { name: homeWords.submit(clubName) }).click();
  await expect(page.getByRole("heading", { name: homeWords.approval })).toBeVisible();

  await manager.reload();
  await manager.getByRole("button", { name: manageWords.approve(mona) }).click();
  await expect(manager.getByRole("button", { name: manageWords.approve(mona) })).toHaveCount(0);

  // Found among the members by name. Removing asks first.
  await manager.getByRole("list", { name: manageWords.counts }).getByRole("link", { name: manageWords.members }).click();
  await manager.getByLabel(memberSearchWords.name).fill(mona);
  await manager.getByRole("button", { name: searchWord }).click();
  await manager.getByRole("button", { name: memberActionWords.removePlayer(mona) }).click();
  const sheet = manager.getByRole("dialog", { name: memberActionWords.confirmTitle(mona) });
  await expect(sheet).toBeVisible();
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: memberActionWords.confirm }).click();
  await expect(manager.getByRole("status")).toContainText(memberSearchWords.noMatch(memberSearchWords.quoted(mona)));

  // An invite nobody has used can be taken back.
  const email = personaEmail(testInfo, "withdrawn");
  await manager.getByRole("link", { name: memberWords.back }).click();
  await manager.getByLabel(manageWords.email).fill(email);
  await manager.getByRole("button", { name: manageWords.add, exact: true }).click();
  await expect(manager.getByRole("status")).toContainText(addAccountWords.done);
  expect(new URL(manager.url()).search).toBe("?notice=add.invited");
  await manager.getByRole("list", { name: manageWords.counts }).getByRole("link", { name: manageWords.members }).click();
  await manager.getByRole("button", { name: memberWords.withdrawLabel(email) }).click();
  await expect(manager.getByRole("list", { name: memberWords.addresses }).getByText(email)).toHaveCount(0);
  await managerContext.close();

  await page.goto("/");
  await expect(page.getByRole("heading", { name: homeWords.findClub })).toBeVisible();
});

test("a Player takes back a request, and a member leaves a Club", async ({ page, browser }, testInfo) => {
  const lee = uniqueName(testInfo, "Lee Leaver");
  const nav = mainNav(page);
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  const { path, clubName } = await sharedJoinLink(manager);
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await addFirstPlayer(page, lee);

  // Ask, then think better of it.
  await page.goto(path);
  await page.getByRole("button", { name: homeWords.submit(clubName) }).click();
  await expect(page.getByRole("heading", { name: homeWords.approval })).toBeVisible();
  await nav.getByRole("link", { name: navigationWords.profiles }).click();
  await page.getByRole("button", { name: clubsWords.cancel.label(clubName) }).click();
  await expect(page.getByText(clubsWords.none)).toBeVisible();

  // Ask again, and this time a Manager approves.
  await page.goto(path);
  await page.getByRole("button", { name: homeWords.submit(clubName) }).click();
  await expect(page.getByRole("heading", { name: homeWords.approval })).toBeVisible();
  await manager.reload();
  await manager.getByRole("button", { name: manageWords.approve(lee) }).click();
  await expect(manager.getByRole("button", { name: manageWords.approve(lee) })).toHaveCount(0);
  await managerContext.close();

  await nav.getByRole("link", { name: navigationWords.profiles }).click();
  await page.getByRole("button", { name: clubsWords.leave.trigger(clubName) }).click();
  const sheet = page.getByRole("dialog", { name: clubsWords.leave.title(clubName) });
  await expect(sheet).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await sheet.getByRole("button", { name: clubsWords.leave.submit }).click();
  await expect(page.getByText(clubsWords.none)).toBeVisible();
});

test("a Manager adds a Player by name and email, and they hold it on signing in", async ({ page, browser }, testInfo) => {
  const child = uniqueName(testInfo, "Casey Child");
  const email = personaEmail(testInfo, "newparent");

  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await manager.goto("/manage");
  const clubName = (await manager.getByRole("heading", { level: 2 }).textContent()) ?? "";
  await manager.getByLabel(manageWords.name).fill(child);
  await manager.getByLabel(manageWords.email).fill(email);
  await manager.getByRole("button", { name: manageWords.add, exact: true }).click();
  await expect(manager.getByRole("status")).toContainText(child);

  // Listed under the login that will hold it, which nobody has used yet.
  await openMember(manager, child);
  await expect(manager.getByRole("list", { name: memberWords.playersOf(email) })).toContainText(child);
  await expect(manager.getByText(memberWords.notSignedIn)).toBeVisible();

  // A Club manager gives its level, behind the pencil beside it: none yet, and no Rating worked out from results.
  await manager.getByRole("button", { name: levelWords.open(child) }).click();
  const grading = manager.getByRole("dialog", { name: levelWords.title(child) });
  await expect(grading.getByLabel(memberSearchWords.level)).toHaveValue("");
  await expect(grading.getByRole("definition").first()).toHaveText(clubRatingsWords.pending);
  await expectNoSeriousA11yViolations(manager);
  await managerContext.close();

  // Signing in with that address: the Player is theirs, already a member, with no name to ask for.
  await logIn(page, testInfo, email);
  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", child);
  await expect(page.getByRole("heading", { name: homeWords.welcome })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: homeWords.findClub })).toHaveCount(0);

  // Their Rating is the managers' business: Profiles neither shows nor edits it.
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await expect(page.getByText(clubsWords.memberOf(clubName), { exact: true })).toBeVisible();
  await expect(page.getByText(child, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/rating/i)).toHaveCount(0);
  await page.getByRole("button", { name: playersWords.edit.title(child) }).click();
  await expect(page.getByRole("dialog", { name: playersWords.edit.title(child) }).getByLabel(/rating/i)).toHaveCount(0);
});

test("a Player can't open the Manager's pages, the members list among them", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  const club = `/manage/clubs/${process.env.E2E_CLUB_ID}`;
  for (const path of ["/manage", club, `${club}/members`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: pageErrorWords.missing }), path).toBeVisible();
  }
});

test("Home links each club name to its own stats for a player in two clubs", async ({ page }) => {
  const first = await club("North");
  const second = await club("South");
  const player = await clubPlayer(await clubManager(first.id), "Lee", undefined, first.id);
  const manager = await (await clubManager(second.id)).api();
  const path = { clubId: second.id, playerId: player.playerId };
  const link = await manager.PUT("/clubs/{clubId}/join-link", { params: { path: { clubId: second.id } } });
  await (
    await player.api()
  ).PUT("/join-links/members/{playerId}", {
    params: { path: { playerId: player.playerId } },
    body: { code: link.data!.code! },
  });
  await manager.PUT("/clubs/{clubId}/members/{playerId}/approval", { params: { path } });

  await player.signIn(page);
  await page.goto("/");
  for (const { name, id } of [first, second]) {
    await expect(page.getByRole("link", { name: `${name} · ${clubStatsWords.title}`, exact: true })).toHaveAttribute(
      "href",
      `/clubs/${id}/stats`,
    );
  }
});
