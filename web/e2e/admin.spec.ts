import { pagerWords, searchWord, closeWord } from "@/words/controls";
import { adminWords, clubNotices } from "@/words/admin";
import { ROLE_NAMES, grantRole, roleAccount } from "@/words/club-roles";
import { homeWords } from "@/words/home";
import { pageErrorWords } from "@/words/page-errors";
import { pastResultsNotices, nameMatchWords, uploadWords } from "@/words/past-upload";
import { manageWords } from "@/words/manage";
import { addAccountWords } from "@/words/add-account";
import { clubRatingsWords } from "@/words/club-ratings";
import { memberWords } from "@/words/members";
import { competitionNotices, deletionWords } from "@/words/delete-competition";
import { randomBytes } from "node:crypto";
import { navigationWords } from "@/words/navigation";
import { mainNav, adminLinks, managerLinks, playerLinks } from "./support/nav";
import { expect, test } from "./support/chromatic";
import type { Page, Locator } from "@playwright/test";
import { uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { inTheDatabase } from "./support/database";
import { admin, club, clubManager, clubPlayer, unstartedLeague, user } from "./support/scenarios";
import { singlesWorkbook } from "./support/workbook";

/** The Users row for exactly this email: "admin@example.com" must not match "manager-admin@example.com". */
const userRow = (page: Page, email: string): Locator => page.getByRole("listitem").filter({ has: page.getByText(email, { exact: true }) });

/** A Club's row, by its Rename button: every User's roles sheet names the Clubs too. */
const clubRow = (page: Page, name: string): Locator =>
  page.getByRole("listitem").filter({ has: page.getByRole("button", { name: adminWords.renameClub(name), exact: true }) });

async function rolesOf(page: Page, email: string): Promise<Locator> {
  await userRow(page, email)
    .getByRole("button", { name: addAccountWords.menu(email) })
    .click();
  const sheet = page.getByRole("dialog", { name: addAccountWords.menu(email) });
  await expect(sheet).toBeVisible();
  return sheet;
}

/**
 * The Users list is paged, and leaves the members out until asked, so a User
 * may not be on it.
 */
async function findUser(page: Page, email: string): Promise<Locator> {
  await page.goto("/admin");
  await page.getByLabel(adminWords.find).fill(email);
  await page.getByRole("button", { name: searchWord, exact: true }).click();
  await expect(page).toHaveURL(/[?&]q=/);
  return userRow(page, email);
}

/**
 * It names every NOT NULL column: the schema holds the model's defaults and no
 * others (docs/architecture.md, "Database and migrations"), so a column left
 * out fails the insert.
 */
async function addUsers(emails: string[]): Promise<void> {
  await inTheDatabase(
    `INSERT INTO "Users" ("Id", "Email", "CreatedAt", "Roles", "NotificationsOff", "NotificationGroupsOff")
     SELECT gen_random_uuid(), email, now(), 0, false, 0
     FROM unnest($1::text[]) AS added(email)`,
    [emails],
  );
}

test.use({ disableAutoSnapshot: true });

test("only an Admin can delete a league and closing the confirmation keeps it", async ({ page, browser }) => {
  const home = await club("Zz Removal Club");
  const league = await unstartedLeague({ club: home.id, players: ["Pat", "Lee"] });
  const route = `/manage/leagues/${league.id}`;
  await league.manager.signIn(page);
  await page.goto(route);
  await expect(page.getByRole("heading", { name: league.name, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: deletionWords.league.open })).toHaveCount(0);

  const adminPage = await browser.newPage();
  await (await admin()).signIn(adminPage);
  await adminPage.goto(route);
  const open = adminPage.getByRole("button", { name: deletionWords.league.open, exact: true });
  await open.click();
  const dialog = adminPage.getByRole("dialog", { name: deletionWords.title(league.name) });
  await expect(dialog).toContainText(home.name);
  await dialog.getByRole("button", { name: closeWord }).click();
  await adminPage.reload();
  await open.click();
  await dialog.getByRole("button", { name: deletionWords.league.confirm }).click();
  await expect(adminPage.getByText(competitionNotices.words.done.league)).toBeVisible();
  await expect(adminPage.getByRole("link", { name: league.name, exact: true })).toHaveCount(0);
  await adminPage.getByRole("link", { name: deletionWords.recalculate }).click();
  await expect(adminPage).toHaveURL(new RegExp(`/admin#ratings-${home.id}$`));
  await expect(adminPage.getByRole("button", { name: adminWords.recalculate + adminWords.forClub(home.name) })).toBeVisible();
  await adminPage.close();
});

test("an Admin creates a Club and renames it; on Manage its join link is turned on, reset and turned off", async ({
  page,
  browser,
}, testInfo) => {
  // Two axe scans of a page that lists every Club: slow against a database many runs have filled.
  test.slow();
  // "Zz": sorts after the suite's Club, where an Admin's Manage opens first.
  const name = uniqueName(testInfo, "Zz Hilltop Tennis Club");
  const renamed = uniqueName(testInfo, "Zz Valley Tennis Club");
  await (await admin()).signIn(page);
  await page.goto("/");
  await mainNav(page).getByRole("link", { name: navigationWords.admin }).click();
  await expect(page.getByRole("heading", { name: adminWords.title, level: 1 })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("button", { name: adminWords.create }).click();
  const create = page.getByRole("dialog", { name: adminWords.create });
  await expectNoSeriousA11yViolations(page);
  await create.getByLabel(adminWords.clubName).fill(name);
  await create.getByRole("button", { name: adminWords.submit }).click();
  await expect(clubRow(page, name)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: adminWords.renameClub(name) }).click();
  const rename = page.getByRole("dialog", { name: adminWords.renameClub(name) });
  await rename.getByLabel(adminWords.clubName).fill(renamed);
  await rename.getByRole("button", { name: adminWords.save }).click();
  await expect(clubRow(page, renamed)).toBeVisible();
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: adminWords.recalculate + adminWords.forClub(renamed) }).click();
  await expect(page.getByText(clubNotices.words.done.ratings)).toBeVisible();

  // On Manage it's one of the Admin's other Clubs, under its new name, with its join link off.
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await page.getByRole("navigation", { name: manageWords.other }).getByRole("link", { name: renamed, exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: renamed, exact: true })).toBeVisible();
  const joinLink = page.getByRole("region", { name: manageWords.link });
  const canAsk = joinLink.getByRole("switch", { name: manageWords.toggle });
  await expect(canAsk).not.toBeChecked();

  await canAsk.click();
  const field = joinLink.getByLabel(manageWords.linkLabel(renamed));
  await expect(field).toHaveValue(/\/join\/[A-Za-z0-9_-]{22}$/);
  const first = await field.inputValue();
  await expectNoSeriousA11yViolations(page);

  await expect(canAsk).toBeChecked();

  // Reset, which asks first: a new link, and the old one stops working.
  await joinLink.getByRole("button", { name: manageWords.reset }).click();
  const resetting = page.getByRole("dialog", { name: manageWords.resetTitle });
  await expect(resetting).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await resetting.getByRole("button", { name: manageWords.resetConfirm }).click();
  await expect(field).not.toHaveValue(first);
  await page.goto(new URL(first).pathname);
  await expect(page.getByRole("heading", { name: homeWords.expired })).toBeVisible();

  // Off: no link at all. Manage opens at the Club it was left at.
  await page.goto("/manage");
  await expect(page.getByRole("heading", { level: 2, name: renamed, exact: true })).toBeVisible();
  // It asks first, so a tap before the page is ready to ask does nothing.
  const notReady = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
  const early = await notReady.newPage();
  await early.goto(page.url());
  const tooSoon = early.getByRole("switch", { name: manageWords.toggle });
  await tooSoon.click();
  await early.reload();
  await expect(tooSoon).toBeChecked();
  await notReady.close();
  // Closed without an answer, the link stays.
  await canAsk.click();
  const turningOff = page.getByRole("dialog", { name: manageWords.offTitle });
  await expect(turningOff).toContainText(manageWords.offHint);
  await expectNoSeriousA11yViolations(page);
  await turningOff.getByRole("button", { name: closeWord }).click();
  await expect(turningOff).toBeHidden();
  await expect(canAsk).toBeChecked();
  await canAsk.click();
  await turningOff.getByRole("button", { name: manageWords.off }).click();
  await expect(canAsk).not.toBeChecked();
  await expect(field).toHaveCount(0);
});

test("a club name of only spaces is refused with a message", async ({ page }) => {
  await (await admin()).signIn(page);
  await page.goto("/admin");
  await page.getByRole("button", { name: adminWords.create }).click();
  const create = page.getByRole("dialog", { name: adminWords.create });
  await create.getByLabel(adminWords.clubName).fill("   ");
  await create.getByRole("button", { name: adminWords.submit }).click();

  await expect(page.getByText(clubNotices.words.refused.name.title)).toBeVisible();
});

test("an Admin opens a Club's past results from its row, and a file that isn't a spreadsheet is refused", async ({ page }, testInfo) => {
  await (await admin()).signIn(page);
  const name = uniqueName(testInfo, "Zz Past Results Club");
  await page.goto("/admin");
  await page.getByRole("button", { name: adminWords.create }).click();
  const create = page.getByRole("dialog", { name: adminWords.create });
  await create.getByLabel(adminWords.clubName).fill(name);
  await create.getByRole("button", { name: adminWords.submit }).click();
  await clubRow(page, name)
    .getByRole("link", { name: uploadWords.title + adminWords.of(name) })
    .click();
  await expect(page.getByRole("heading", { name: uploadWords.title })).toBeVisible();
  await expect(page.getByText(uploadWords.none)).toBeVisible();

  await page
    .getByLabel(uploadWords.file)
    .setInputFiles({ name: "results.csv", mimeType: "text/csv", buffer: Buffer.from("Date,Home,Away\n") });
  await page.getByRole("button", { name: uploadWords.check }).click();
  await expect(page.getByText(pastResultsNotices.words.refused.file.title)).toBeVisible();
  await expect(page).toHaveURL(/notice=past-results\.file/);

  // One just over the API's cap, and over Next's default for an action's body, still reaches the API's refusal.
  await page.goto(new URL(page.url()).pathname);
  await page
    .getByLabel(uploadWords.file)
    .setInputFiles({ name: "results.xlsx", mimeType: "application/octet-stream", buffer: Buffer.alloc(1_100_000) });
  await page.getByRole("button", { name: uploadWords.check }).click();
  await expect(page.getByText(pastResultsNotices.words.refused.file.title)).toBeVisible();
  await expect(page).toHaveURL(/notice=past-results\.file/);
});

test("past results add a player for a new name, at the level the Admin picks, which a manager gives to the person by email", async ({
  page,
  browser,
}) => {
  const { id: clubId, name: clubName } = await club("Zz Unclaimed Club");
  const manager = await clubManager(clubId);
  await (await admin()).signIn(page);
  const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  await page.goto(`/admin/clubs/${clubId}/past-results`);
  await page.getByLabel(uploadWords.file).setInputFiles({
    name: "results.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: singlesWorkbook([[lastWeek, "Nell Oak", "Pip Quill", 6, 4]]),
  });
  await page.getByRole("button", { name: uploadWords.check }).click();
  await expect(page.getByText(/2 names are new/)).toBeVisible();
  await page.getByRole("combobox", { name: nameMatchWords.levelOf("Nell Oak") }).selectOption("3");
  await page.getByRole("button", { name: uploadWords.saveResults }).click();
  await expect(page.getByText(pastResultsNotices.words.done.saved)).toBeVisible();

  // A rating from before the first run that stores the count and date.
  const existing = await clubPlayer(manager, "Rae", undefined, clubId);
  await inTheDatabase('UPDATE "ClubMemberships" SET "WorkedOutRating" = 1000 WHERE "ClubId" = $1 AND "PlayerId" = $2', [
    clubId,
    existing.playerId,
  ]);

  // The manager sees them on Members, and gives Nell to her address with a plain form (ADR-0042).
  const managerContext = await browser.newContext();
  const managerPage = await managerContext.newPage();
  await manager.signIn(managerPage);
  await managerPage.setViewportSize({ width: 360, height: 780 });
  await managerPage.goto(`/manage/clubs/${clubId}`);
  await managerPage.getByRole("link", { name: clubRatingsWords.title }).click();
  const ratings = managerPage.getByRole("table", { name: clubRatingsWords.title });
  const nell = ratings.getByRole("row").filter({ hasText: "Nell Oak" });
  await expect(nell).toContainText(clubRatingsWords.pending);
  await expect(nell).toContainText(clubRatingsWords.unclaimed);
  const rae = ratings.getByRole("row").filter({ hasText: existing.name });
  await expect(rae).toContainText(clubRatingsWords.unknown);
  await page.goto("/admin");
  await page.getByRole("button", { name: adminWords.recalculate + adminWords.forClub(clubName) }).click();
  await expect(page.getByText(clubNotices.words.done.ratings)).toBeVisible();
  await managerPage.reload();
  await expect(rae).toContainText(clubRatingsWords.results(0));
  await expect(rae).toContainText(clubRatingsWords.provisional);
  await expect(nell.getByRole("cell").nth(1)).toContainText(clubRatingsWords.results(1));
  await expect(nell.locator("time")).toHaveAttribute("datetime", lastWeek.toISOString().slice(0, 10));
  await expectNoSeriousA11yViolations(managerPage);

  await managerPage.goto(`/manage/clubs/${clubId}/members`);
  const fromPast = managerPage.getByRole("list", { name: memberWords.pastPlayers });
  await expect(fromPast.getByRole("listitem")).toHaveCount(2);
  await expect(fromPast.getByRole("listitem")).toContainText([
    `Nell Oak · ${clubRatingsWords.level(3)}`,
    `Pip Quill · ${clubRatingsWords.level(null)}`,
  ]);
  const email = `nell+${randomBytes(4).toString("hex")}@example.com`;
  await managerPage.getByLabel(memberWords.email("Nell Oak")).fill(email);
  await fromPast.getByRole("listitem").filter({ hasText: "Nell Oak" }).getByRole("button", { name: memberWords.give }).click();
  await expect(managerPage.getByRole("status").getByText("Nell Oak", { exact: true })).toBeVisible();
  await expect(fromPast.getByRole("listitem")).toHaveText([/Pip Quill/]);
  await expect(managerPage.getByRole("list", { name: memberWords.playersOf(email) })).toContainText(
    `Nell Oak · ${clubRatingsWords.level(3)}`,
  );

  // Pip turns out to be Rae, already in the club.
  await managerPage.getByRole("button", { name: nameMatchWords.alreadyLabel("Pip Quill") }).click();
  const who = managerPage.getByRole("dialog", { name: nameMatchWords.who("Pip Quill") });
  await who.getByLabel(nameMatchWords.member).selectOption(existing.playerId);
  await expectNoSeriousA11yViolations(managerPage);
  await who.getByRole("button", { name: nameMatchWords.same }).click();
  await expect(managerPage.getByRole("status").getByText("Pip Quill", { exact: true })).toBeVisible();
  await expect(fromPast).toBeHidden();
  await managerContext.close();

  // Signed in with that address, Nell is theirs.
  const nellsContext = await browser.newContext();
  const nellsPage = await nellsContext.newPage();
  await (await user(email)).signIn(nellsPage);
  await nellsPage.goto("/profiles");
  await expect(nellsPage.getByText("Nell Oak").first()).toBeVisible();
  await nellsContext.close();
});

test("an Admin makes a User a manager of one Club, and it takes effect without signing in again", async ({ page, browser }) => {
  const { email, signIn } = await user();
  // Another Club, so there is one they aren't made a manager of.
  const other = (await club("Zz Elsewhere Tennis Club")).name;
  await signIn(page);
  await page.goto("/");
  await expect(mainNav(page).getByRole("link")).toHaveText(playerLinks);

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await (await admin()).signIn(adminPage);

  const row = await findUser(adminPage, email);
  await expect(adminPage.getByText(`1–1 of 1 matching “${email}”`)).toBeVisible();
  // One line per Club. This one is the suite's.
  const sheet = await rolesOf(adminPage, email);
  await expect(sheet.getByRole("button", { name: grantRole("Manager") + " " + roleAccount({ club: other, email: email }) })).toBeVisible();
  await expectNoSeriousA11yViolations(adminPage);
  await sheet
    .getByRole("button", { name: grantRole("Manager") + " " + roleAccount({ club: "Riverside Tennis Club", email: email }) })
    .click();
  await expect(row.getByText(ROLE_NAMES.Manager, { exact: true })).toBeVisible();

  await page.reload();
  await expect(mainNav(page).getByRole("link")).toHaveText(managerLinks);
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await expect(page.getByRole("heading", { name: navigationWords.manage, level: 1 })).toBeVisible();
  // Their Club alone, whatever others there are.
  await expect(page.getByRole("heading", { name: "Riverside Tennis Club", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: manageWords.link })).toHaveCount(1);

  await (
    await rolesOf(adminPage, email)
  )
    .getByRole("button", { name: adminWords.removeRole + adminWords.asManager({ club: "Riverside Tennis Club", user: email }) })
    .click();
  await expect(row.getByText(ROLE_NAMES.Manager, { exact: true })).toHaveCount(0);
  await adminContext.close();

  await page.reload();
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();
});

test("an Admin makes another User an Admin from their roles sheet, and can take it back", async ({ page, browser }) => {
  const { email, signIn } = await user();
  await signIn(page);
  await page.goto("/");

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await (await admin()).signIn(adminPage);
  const row = await findUser(adminPage, email);
  // The sheet says what an Admin can do: opening it is the step that asks first.
  const sheet = await rolesOf(adminPage, email);
  await expect(sheet).toContainText(adminWords.roles);
  await expectNoSeriousA11yViolations(adminPage);
  await sheet.getByRole("button", { name: adminWords.grant + adminWords.ofUser(email) }).click();
  await expect(row.getByText(adminWords.role, { exact: true })).toBeVisible();

  await page.reload();
  await expect(mainNav(page).getByRole("link")).toHaveText(adminLinks);

  await (await rolesOf(adminPage, email)).getByRole("button", { name: adminWords.revoke + adminWords.from(email) }).click();
  await expect(row.getByText(adminWords.role, { exact: true })).toHaveCount(0);
  await adminContext.close();

  await page.reload();
  await expect(mainNav(page).getByRole("link")).toHaveText(playerLinks);
});

test("an Admin removes a User after confirming: their row goes, and their sign-in ends", async ({ page, browser }) => {
  const { email, signIn } = await user();
  await signIn(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await (await admin()).signIn(adminPage);
  const row = await findUser(adminPage, email);
  await row.getByRole("button", { name: adminWords.removeUser(email) }).click();
  const sheet = adminPage.getByRole("dialog", { name: adminWords.confirmRemove(email) });
  await expect(sheet).toContainText(adminWords.consequences);
  await expectNoSeriousA11yViolations(adminPage);
  await sheet.getByRole("button", { name: adminWords.remove }).click();
  await expect(row).toHaveCount(0);
  await expect(adminPage.getByText(`No one matches “${email}”.`)).toBeVisible();
  await adminContext.close();

  await page.reload();
  await expect(page).toHaveURL(/\/login/);
});

test("an Admin can't remove themselves", async ({ page }) => {
  const { email, signIn } = await admin();
  await signIn(page);
  const row = await findUser(page, email);
  await expect(row).toContainText(adminWords.you);
  await expect(row.getByRole("button", { name: adminWords.removeUser(email) })).toHaveCount(0);
});

test("an Admin adds an existing account to a club with all its players, without a role", async ({ page }) => {
  const owner = await admin();
  const target = await club("Account Tennis");
  const account = await user();
  const first = await clubPlayer(owner, "Kim Rose", account.email);
  const second = await clubPlayer(owner, "Bea Rose", account.email);
  await owner.signIn(page);
  const row = await findUser(page, account.email);
  for (let attempt = 0; attempt < 2; attempt++) {
    await row.getByRole("button", { name: addAccountWords.menu(account.email) }).click();
    const sheet = page.getByRole("dialog", { name: /^Clubs and roles for / });
    await expect(sheet).toContainText(account.email);
    await sheet.getByLabel(addAccountWords.club).selectOption({ label: target.name });
    await sheet.getByRole("button", { name: addAccountWords.add, exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: addAccountWords.done })).toBeVisible();
    await expect(row.getByText(ROLE_NAMES.Manager, { exact: true })).toHaveCount(0);
  }
  await page.goto(`/manage/clubs/${target.id}/members`);
  for (const player of [first, second]) await expect(page.getByText(player.name, { exact: true })).toHaveCount(1);
});

test("the Admin set in the app's configuration can't be demoted here", async ({ page }) => {
  await (await admin()).signIn(page);
  // admin@example.com: listed in the api's Auth__AdminEmails (docker-compose.yml).
  // A whole email is listed first, whatever other addresses contain it.
  const row = await findUser(page, "admin@example.com");
  await expect(row.getByText(adminWords.role, { exact: true })).toBeVisible();
  await expect(row.getByRole("button", { name: adminWords.removeUser("admin@example.com") })).toHaveCount(0);
  await row.getByRole("button", { name: addAccountWords.menu("admin@example.com") }).click();
  const sheet = page.getByRole("dialog", { name: /^Clubs and roles for / });
  await expect(sheet).toContainText(adminWords.configured);
  await expect(sheet.getByRole("button", { name: new RegExp(`${adminWords.revoke}|${adminWords.grant}`) })).toHaveCount(0);
});

test("an Admin finds a User by searching, one page at a time", async ({ page }) => {
  // Nobody else's address contains this one, so it is always one row.
  const { email, signIn } = await admin();
  await signIn(page);

  const row = await findUser(page, email);
  await expect(row).toContainText(adminWords.you);
  await expect(page.getByText(`1–1 of 1 matching “${email}”`)).toBeVisible();
  await expect(page.getByRole("navigation", { name: pagerWords.label("users") })).toHaveCount(0);
});

test("an Admin lists a Club's Users, once there are two Clubs", async ({ page }) => {
  // Eight searches, each a page load: over the default timeout on a busy real-API run.
  test.slow();
  const tag = `clubfilter-${randomBytes(4).toString("hex")}`;
  const inside = `in-${tag}@example.com`;
  const outside = `out-${tag}@example.com`;
  await clubPlayer(await clubManager(), "Ina Side", inside);
  await user(outside);
  // A second Club, so the list can be asked for one.
  const other = (await club("Zz Filter Tennis Club")).name;

  await (await admin()).signIn(page);
  await page.goto("/admin");

  const search = async (clubName: string): Promise<void> => {
    await page.getByLabel(adminWords.find).fill(tag);
    await page.getByLabel(adminWords.club, { exact: true }).selectOption({ label: clubName });
    await page.getByRole("button", { name: searchWord, exact: true }).click();
  };
  await expect(page.getByLabel(adminWords.club, { exact: true })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await search("Riverside Tennis Club");
  await expect(page.getByText(`1–1 of 1 matching “${tag}” in Riverside Tennis Club.`)).toBeVisible();
  await expect(userRow(page, inside)).toBeVisible();
  await expect(userRow(page, outside)).toHaveCount(0);
  await expect(page).toHaveURL(/[?&]club=/);
  const riverside = new URL(page.url()).searchParams.get("club")!;
  // The id in any case, as a link may have it; and a Club that isn't there filters nothing, and says so.
  await page.goto(`/admin?q=${tag}&club=${riverside.toUpperCase()}`);
  await expect(page.getByText(`1–1 of 1 matching “${tag}” in Riverside Tennis Club.`)).toBeVisible();
  await expect(page.getByLabel(adminWords.club, { exact: true })).toHaveValue(riverside);
  await page.goto(`/admin?q=${tag}&club=00000000-0000-4000-8000-000000000000`);
  await expect(page.getByText(`1–2 of 2 matching “${tag}”.`)).toBeVisible();
  await expect(page.getByLabel(adminWords.club, { exact: true })).toHaveValue("");

  await search(adminWords.all);
  await expect(page.getByText(`1–2 of 2 matching “${tag}”.`)).toBeVisible();
  // A role there counts as well: the one in no Club is made this one's manager.
  await search(other);
  await expect(page.getByText(`No one matches “${tag}” in ${other}.`)).toBeVisible();
  await search(adminWords.all);
  await (
    await rolesOf(page, outside)
  )
    .getByRole("button", { name: grantRole("Manager") + " " + roleAccount({ club: other, email: outside }) })
    .click();
  await expect(userRow(page, outside).getByText(ROLE_NAMES.Manager, { exact: true })).toBeVisible();
  await search(other);
  await expect(page.getByText(`1–1 of 1 matching “${tag}” in ${other}.`)).toBeVisible();
  await expect(userRow(page, outside)).toBeVisible();

  await page.getByRole("link", { name: adminWords.clear }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByLabel(adminWords.find)).toHaveValue("");
  await expect(page.getByLabel(adminWords.club, { exact: true })).toHaveValue("");
});

test("an Admin pages through a search with Next and Previous", async ({ page }) => {
  // A page is 50 Users, so this needs 51 that match, added straight to the database.
  const tag = `pager-${randomBytes(4).toString("hex")}`;
  await addUsers(Array.from({ length: 51 }, (_, i) => `${tag}-${String(i).padStart(2, "0")}@example.com`));
  await (await admin()).signIn(page);
  await page.goto("/admin");
  await page.getByLabel(adminWords.find).fill(tag);
  await page.getByRole("button", { name: searchWord, exact: true }).click();
  await expect(page.getByText(`1–50 of 51 matching “${tag}”`)).toBeVisible();

  // Next keeps the search and moves on a page; Previous comes back to the first.
  const pager = page.getByRole("navigation", { name: pagerWords.label("users") });
  await expect(pager.getByRole("link", { name: pagerWords.previous })).toHaveCount(0);
  await pager.getByRole("link", { name: pagerWords.next }).click();
  await expect(page.getByText(`51–51 of 51 matching “${tag}”`)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]q=${tag}(&|$)`));
  await expect(page).toHaveURL(/[?&]offset=50(&|$)/);
  await expect(userRow(page, `${tag}-50@example.com`)).toBeVisible();
  await expect(pager.getByRole("link", { name: pagerWords.next })).toHaveCount(0);
  await pager.getByRole("link", { name: pagerWords.previous }).click();
  await expect(page.getByText(`1–50 of 51 matching “${tag}”`)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]q=${tag}(&|$)`));
  await expect(page).not.toHaveURL(/[?&]offset=/);

  // An offset past what the API takes is an empty page, not a refused search,
  // and Previous from there goes to the last page.
  await page.goto(`/admin?q=${tag}&offset=9999999999`);
  await expect(page.getByText(adminWords.empty)).toBeVisible();
  await expect(page.getByText(adminWords.badSearch)).toHaveCount(0);
  await pager.getByRole("link", { name: pagerWords.previous }).click();
  await expect(page.getByText(`51–51 of 51 matching “${tag}”`)).toBeVisible();
});

test("a Manager can't open the Admin page", async ({ page }) => {
  await (await clubManager()).signIn(page);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();
});
