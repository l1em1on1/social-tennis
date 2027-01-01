import { pickWords, searchWord } from "@/words/controls";
import { socialListWords } from "@/words/social-list";
import { socialCourtWords } from "@/words/social-courts";
import { socialScoreNotices } from "@/words/social-score-notices";
import { drawChangeNotices, listNotices } from "@/words/social-week-notices";
import { socialFormModeWords, socialFormWords } from "@/words/social-form";
import { socialManagerWords } from "@/words/social-management";
import { socialRunningWords } from "@/words/social-running";
import { listAddWords, listPlannerWords } from "@/words/social-list-planner";
import { addGameWords, socialScoreWords } from "@/words/social-scores";
import { socialWeekWords } from "@/words/social-week";
import { leagueManagerWords } from "@/words/league-management";
import { formatDayAndMonth } from "@/lib/dates";
import { courtName, courtWords } from "@/words/courts";
import { courtNotices } from "@/words/manage-notices";
import { pastResultsNotices, uploadWords } from "@/words/past-upload";
import { clubEventWords } from "@/words/club-events";
import { grantRole, ROLE_NAMES, memberActionWords } from "@/words/club-roles";
import { socialWords, socialSettingsWords, nextSocialWords } from "@/words/socials";
import { navigationWords } from "@/words/navigation";
import { clubStatsWords } from "@/words/club-stats";
import { socialStatsWords, weekStatsWords } from "@/words/social-week-stats";
import { competitionNotices, deletionWords } from "@/words/delete-competition";
import { otherReplyWords, replyWords } from "@/words/replies";
import { socialDrawWords, drawTapWords, emptyPlaces } from "@/words/social-draw";
import { followWords } from "@/words/follow";
import { socialReplyWords } from "@/words/social-replies";
import { expect, test } from "./support/chromatic";
import type { Page, TestInfo, Locator } from "@playwright/test";
import { asAdmin } from "./support/api";
import { logIn, personaEmail, uniqueName, userIdOf } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { courtIdsOf, courtLabel } from "./support/courts";
import { cspViolations, recordCspViolations } from "./support/csp";
import { addClubPlayer } from "./support/league";
import { guestWords } from "@/words/guest-results";
import { pastWords } from "@/words/past-results";
import { singlesWorkbook } from "./support/workbook";
import { openMember } from "./support/members";
import { mainNav } from "./support/nav";
import { admin, suiteClub } from "./support/scenarios";
import { inTheClub, memberSignedIn, weekdayAhead, type Weekday } from "./support/socials";

test.use({ disableAutoSnapshot: true });

/** Soft, so one run names every page that is too wide. */
async function expectPhoneWidth(page: Page, where: string): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(overflow, `sideways scroll on ${where} at 360px`).toBeLessThanOrEqual(0);
}

async function memberOf(testInfo: TestInfo, base: string): Promise<{ playerId: string; name: string }> {
  const name = uniqueName(testInfo, base);
  const added = (
    await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name, email: personaEmail(testInfo, "social-player") } })
  ).data!;
  return { playerId: added.playerId, name: added.name };
}

/** On its courts 1 and 2, or the `courts` named, as the form says them. */
async function createSocial(
  page: Page,
  name: string,
  courts = [courtLabel(1), courtLabel(2)],
): Promise<{ socialId: string; date: string }> {
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await page.getByRole("link", { name: clubEventWords.newSocial }).click();
  await expect(page.getByRole("heading", { name: clubEventWords.newSocial, level: 1 })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Day", { exact: true }).selectOption(weekdayAhead());
  await page.getByLabel("Starts", { exact: true }).fill("19:00");
  await page.getByLabel("Ends", { exact: true }).fill("21:00");
  await page.getByLabel(socialFormWords.round, { exact: true }).fill("30");
  for (const court of courts) await page.getByRole("checkbox", { name: court, exact: true }).check();
  await page.getByRole("group", { name: "Singles" }).getByText("Allowed").click();
  await page.getByRole("button", { name: socialFormModeWords.create.save }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "is open for replies now" })).toBeVisible();

  const socialId = /\/manage\/socials\/([0-9a-f-]+)/.exec(page.url())![1];
  const first = page.getByRole("list", { name: socialWords.future }).getByRole("listitem").first();
  await expect(first).toContainText("Open");
  const date = /\/weeks\/(\d{4}-\d{2}-\d{2})$/.exec((await first.getByRole("link").getAttribute("href"))!)![1];
  return { socialId, date };
}

/** As its members see it. */
const namesIn = (page: Page, part: "Playing" | "Waiting"): Locator => page.getByRole("list", { name: part }).getByRole("listitem");

/** As its managers plan it: one list, each marked "waiting" when it is. */
const listed = (page: Page): Locator => page.getByRole("list", { name: listPlannerWords.list }).getByRole("listitem");
const waitingOn = (page: Page): Locator => listed(page).filter({ hasText: "waiting" });

/** Heard as the name, then its place. */
const onTheList = (page: Page, name: string): Locator =>
  page.getByRole("list", { name: listPlannerWords.list }).getByRole("button", { name: new RegExp(`^${name}, place \\d`) });

/** By tapping it, then the name in the place it goes to. */
async function tapToMove(page: Page, name: string, to: string): Promise<void> {
  await onTheList(page, name).click();
  await expect(onTheList(page, name)).toHaveAttribute("aria-pressed", "true");
  await onTheList(page, to).click();
}

async function changeTheWeek(page: Page): Promise<void> {
  const change = page.getByRole("button", { name: "Change", exact: true });
  await change.click();
  await expect(change).toHaveAttribute("aria-expanded", "true");
}

async function adding(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: listAddWords.trigger }).click();
  return page.getByRole("dialog", { name: listAddWords.title });
}

/**
 * A Social of doubles only, full redraw, 19:00 to 21:00 in rounds of 30 minutes (four rounds), on the suite's Club's
 * first `courts` courts, created through the API by the suite's Admin, who runs every Social. Its first week is
 * open from the start.
 */
async function socialOf(name: string, courts: number): Promise<{ socialId: string; date: string }> {
  const courtIds = await courtIdsOf(...Array.from({ length: courts }, (_, index) => index + 1));
  const { id, firstDate } = (
    await asAdmin().POST("/clubs/{clubId}/socials", {
      params: inTheClub(),
      body: {
        name,
        weekday: weekdayAhead(),
        startTime: "19:00",
        endTime: "21:00",
        roundMinutes: 30,
        courtIds,
        format: "FullRedraw",
        riverStart: null,
        singles: "None",
        minLevel: null,
        maxLevel: null,
        gender: null,
        invitationOnly: false,
        keepScores: false,
        drawsUseSocialRating: false,
        showRatingsToMembers: false,
      },
    })
  ).data!;
  return { socialId: id, date: firstDate };
}

test("an Admin checks, saves and removes past results for just one Social", async ({ page }, testInfo) => {
  await (await admin()).signIn(page);
  const name = uniqueName(testInfo, "Earlier games");
  const { socialId } = await socialOf(name, 1);
  const player = await memberOf(testInfo, "Past games");
  const path = `/admin/clubs/${suiteClub()}/past-results`;
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(path);
  await page.getByText(pastWords.destination()).click();
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page).toHaveURL(path + "?socialId=" + socialId);
  await expect(page.getByText(pastWords.empty(name))).toBeVisible();
  await page.getByLabel(uploadWords.file).setInputFiles({
    name: "results.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: singlesWorkbook([[new Date(Date.now() - 7 * 86400000), player.name, uniqueName(testInfo, "Visitor"), 6, 4]]),
  });
  await page.getByRole("button", { name: uploadWords.check }).click();
  await expect(page.getByText(pastWords.save({ name, replaces: false }))).toBeVisible();
  await expectPhoneWidth(page, "Past results preview");
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: uploadWords.saveResults }).click();
  await expect(page.getByText(pastResultsNotices.words.done.saved)).toBeVisible();
  await expect(page.getByText(pastWords.destination(name), { exact: true })).toBeVisible();
  await page.goto(`/socials/${socialId}`);
  await page.getByRole("link", { name: socialStatsWords.title }).click();
  await expect(page.getByRole("row").filter({ hasText: player.name })).toContainText("6–4");
  await page.goto(path + "?socialId=" + socialId);
  await page.getByRole("button", { name: uploadWords.removeResults }).click();
  await page
    .getByRole("dialog", { name: pastWords.remove(name) })
    .getByRole("button", { name: uploadWords.removeResults })
    .click();
  await expect(page.getByText(pastWords.empty(name))).toBeVisible();
});

test("an Admin can delete a social, and sees a message if another Admin got there first", async ({ page }, testInfo) => {
  await (await admin()).signIn(page);
  for (const stale of [false, true]) {
    const name = uniqueName(testInfo, stale ? "Already removed" : "Remove me");
    const { socialId } = await socialOf(name, 1);
    await page.goto(`/manage/socials/${socialId}`);
    await page.getByRole("button", { name: deletionWords.social.open, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: deletionWords.title(name) });
    await expect(dialog).toContainText(deletionWords.social.losses);
    if (stale) {
      const answer = await asAdmin().DELETE("/clubs/{clubId}/socials/{socialId}", { params: { path: { clubId: suiteClub(), socialId } } });
      expect(answer.response.status).toBe(204);
    }
    await dialog.getByRole("button", { name: deletionWords.social.confirm }).click();
    if (stale) await expect(page.getByText(competitionNotices.words.refused.gone.title, { exact: true })).toBeVisible();
    else await expect(page.getByText(competitionNotices.words.done.social)).toBeVisible();
    await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
});

const replyOf = (member: { page: Page; name: string }): Locator => member.page.getByRole("region", { name: member.name });

/** Each side's, then the other's. */
const namesInRound = (page: Page, round: number): Promise<string[]> =>
  page
    .getByRole("list", { name: socialDrawWords.courts(round) })
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => (button.getAttribute("aria-label") ?? "").replace(/, round \d+, Court \d+$/, "")));

test("a Club's manager makes someone a Social manager, who creates a Social, changes a week, and sorts its list of players and a guest", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const email = personaEmail(testInfo, "socials-runner");
  const runner = uniqueName(testInfo, "Sue Runner");
  const social = uniqueName(testInfo, "Club Night");
  const guest = uniqueName(testInfo, "Gus Guest");

  // A Club's manager adds them, and makes them a Social manager.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, runner, email);
  await openMember(manager, runner);
  await manager.getByRole("button", { name: memberActionWords.roleFor(email) }).click();
  await manager
    .getByRole("dialog", { name: memberActionWords.roleFor(runner) })
    .getByRole("button", { name: grantRole("SocialManager") })
    .click();
  await expect(manager.getByText(ROLE_NAMES.SocialManager, { exact: true })).toBeVisible();
  await managerContext.close();

  // They create a Social from Manage: its first week is open at once.
  await logIn(page, testInfo, email);
  const { socialId, date } = await createSocial(page, social);
  await expectNoSeriousA11yViolations(page);

  // Three members reply In, put on the list through the API as the League specs put Players in Leagues.
  const players = [await memberOf(testInfo, "Ann Early"), await memberOf(testInfo, "Ben Middle"), await memberOf(testInfo, "Cat Late")];
  for (const player of players) {
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: player.playerId } },
    });
  }

  // They change that week: one court, court 1, and a note.
  await page.getByRole("list", { name: socialWords.future }).getByRole("link").first().click();
  await expect(listed(page)).toHaveCount(3);
  await expect(page.getByText("Not enough in for a court yet: four make one.")).toBeVisible();
  await changeTheWeek(page);
  await page.getByRole("link", { name: socialRunningWords.edit }).click();
  await expect(page.getByRole("heading", { name: /^Change /, level: 1 })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: courtLabel(1), exact: true })).toBeChecked();
  await page.getByRole("checkbox", { name: courtLabel(2), exact: true }).uncheck();
  await page.getByLabel(socialFormWords.note).fill("Court 1 only this week.");
  await page.getByRole("button", { name: socialFormModeWords.week.save }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();
  await expect(page.getByText("Court 1 only this week.")).toBeVisible();
  await expect(page.getByText("Open · Court 1 · Full redraw")).toBeVisible();

  // They add a guest, then themselves, at the end, each from the sheet: one court takes four, so they wait.
  let sheet = await adding(page);
  await sheet.getByLabel(listAddWords.guest).fill(guest);
  await sheet.getByLabel(listAddWords.level).selectOption("4");
  await sheet.getByRole("button", { name: listAddWords.submitGuest }).click();
  await expect(page.getByRole("status").filter({ hasText: `${guest} is on the list, at the end` })).toBeVisible();
  sheet = await adding(page);
  await sheet.getByLabel(listAddWords.member).selectOption({ label: runner });
  await sheet.getByRole("button", { name: listAddWords.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: `${runner} is on the list, at the end` })).toBeVisible();
  await expect(listed(page)).toHaveText([
    /Ann Early/,
    /Ben Middle/,
    /Cat Late/,
    new RegExp(`${guest}.*Guest · R1700`),
    new RegExp(`${runner}.*waiting`),
  ]);
  await expect(waitingOn(page)).toHaveText([new RegExp(runner)]);
  await expectNoSeriousA11yViolations(page);
  await expectPhoneWidth(page, "a week's page");

  // They move themselves up into the guest's place, by tapping: it shows at once, focus goes with them, and it's saved.
  await tapToMove(page, runner, guest);
  await expect(listed(page).nth(3)).toContainText(runner);
  await expect(onTheList(page, runner)).toBeFocused();
  await expect(onTheList(page, runner)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("list", { name: listPlannerWords.list })).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expect(listed(page)).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(runner), new RegExp(guest)]);
  await expect(waitingOn(page)).toHaveText([new RegExp(guest)]);

  // A list changed under them: the move isn't saved, and the page says so with the list as it is.
  await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
    params: { path: { socialId, date, playerId: (await memberOf(testInfo, "Dee Sudden")).playerId } },
  });
  await tapToMove(page, guest, runner);
  // Not the router's own announcer, which is an alert too.
  await expect(page.getByRole("alert").filter({ hasText: listNotices.words.refused["list-changed"].description })).toBeVisible();
  await expect(waitingOn(page)).toHaveText([new RegExp(guest), /Dee Sudden/]);

  // Moving again, with the list as it is now, is saved, and the refusal no longer shows.
  await tapToMove(page, guest, runner);
  await expect(listed(page).nth(3)).toContainText(guest);
  await expect(onTheList(page, guest)).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "Things moved" })).toHaveCount(0);
  await expect(onTheList(page, guest)).toBeFocused();
  await page.reload();
  await expect(listed(page)).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(guest), new RegExp(runner), /Dee Sudden/]);
  await expect(waitingOn(page)).toHaveText([new RegExp(runner), /Dee Sudden/]);

  // They take the guest off, by the guest's own button: the next one waiting takes the place.
  await page.getByRole("button", { name: listPlannerWords.takeOff(guest), exact: true }).click();
  await page
    .getByRole("dialog", { name: listPlannerWords.takeOffTitle(guest) })
    .getByRole("button", { name: listPlannerWords.takeOffConfirm })
    .click();
  await expect(page.getByRole("status").filter({ hasText: `${guest} is off the list` })).toBeVisible();
  await expect(listed(page)).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(runner), /Dee Sudden/]);
  await expect(waitingOn(page)).toHaveText([/Dee Sudden/]);

  // Manage keeps to a phone's width, with the Social on it.
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await expect(page.getByRole("link", { name: social })).toBeVisible();
  await expectPhoneWidth(page, "Manage");
});

test("a Club's manager changes a Social, gives it to a Social manager who opens a week early, cancels it and brings it back, then takes it back and ends it", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const email = personaEmail(testInfo, "socials-given");
  const runner = uniqueName(testInfo, "Gil Given");
  const social = uniqueName(testInfo, "Sunday Social");
  await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name: runner, email } });
  await logIn(page, testInfo, email);
  await asAdmin().PUT("/clubs/{clubId}/social-managers/{userId}", {
    params: { path: { clubId: suiteClub(), userId: await userIdOf(email) } },
  });

  // The Club's manager creates a Social, which only the Club's managers run, then gives it to them.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await createSocial(manager, social);
  await expect(manager.getByText(socialManagerWords.clubRun)).toBeVisible();
  // They change its settings, a third court: every week to come follows.
  await manager.getByRole("link", { name: socialSettingsWords.edit }).click();
  await expect(manager.getByRole("heading", { name: `Change ${social}`, level: 1 })).toBeVisible();
  await expect(manager.getByLabel("Day", { exact: true })).toHaveCount(0);
  await manager.getByRole("checkbox", { name: courtLabel(3), exact: true }).check();
  await manager.getByRole("button", { name: socialFormModeWords.edit.save }).click();
  await expect(manager.getByRole("status").filter({ hasText: "The weeks still to come follow the new settings" })).toBeVisible();
  await expect(manager.getByRole("list", { name: socialWords.future }).getByRole("listitem").first()).toContainText("3 courts");

  // Their role is taken meanwhile: giving it to them is refused, and the page says why.
  const runnerRole = { params: { path: { clubId: suiteClub(), userId: await userIdOf(email) } } };
  await asAdmin().DELETE("/clubs/{clubId}/social-managers/{userId}", runnerRole);
  await manager.getByLabel(socialManagerWords.give).selectOption({ label: `${runner} (${email})` });
  await manager.getByRole("button", { name: socialManagerWords.submit }).click();
  const refused = manager.getByRole("alert").filter({ hasText: "They aren't a social manager here any more" });
  await expect(refused).toBeVisible();
  // Once they have it again, giving it works, and the refusal no longer shows.
  await asAdmin().PUT("/clubs/{clubId}/social-managers/{userId}", runnerRole);
  await manager.reload();
  await manager.getByLabel(socialManagerWords.give).selectOption({ label: `${runner} (${email})` });
  await manager.getByRole("button", { name: socialManagerWords.submit }).click();
  await expect(manager.getByRole("list", { name: socialManagerWords.list(social) })).toContainText(runner);
  await expect(refused).toHaveCount(0);
  const managers = manager.getByRole("list", { name: socialManagerWords.list(social) });
  await expect(managers).toContainText(runner);

  // They run it now: its second week, not open yet, they open early, cancel and bring back.
  await page.reload();
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await page.getByRole("link", { name: social }).click();
  const second = page.getByRole("list", { name: socialWords.future }).getByRole("listitem").nth(1);
  await expect(second).toContainText("Not open yet");
  await second.click();
  // Each under the week's "Change ⋯".
  await changeTheWeek(page);
  await page.getByRole("button", { name: socialRunningWords.open }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week is open for replies now" })).toBeVisible();
  await expect(page.getByRole("button", { name: listAddWords.trigger })).toBeVisible();
  await changeTheWeek(page);
  await page.getByRole("button", { name: socialRunningWords.cancel }).click();
  await page
    .getByRole("dialog", { name: socialRunningWords.cancelTitle })
    .getByRole("button", { name: socialRunningWords.cancelConfirm })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "This week is off" })).toBeVisible();
  await changeTheWeek(page);
  await page.getByRole("button", { name: socialRunningWords.restore }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week is back on, list and all." })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await manager.getByRole("button", { name: leagueManagerWords.removeManager({ who: runner, runName: social }) }).click();
  await manager.getByRole("dialog").getByRole("button", { name: leagueManagerWords.removeRole }).click();
  await expect(managers).toHaveCount(0);
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await expect(page.getByRole("link", { name: social })).toHaveCount(0);

  // Then they end it: the weeks to come go, and nothing about it changes now.
  await manager.getByRole("button", { name: socialSettingsWords.end }).click();
  const ending = manager.getByRole("dialog", { name: socialSettingsWords.confirm(social) });
  await expect(ending).toContainText(socialSettingsWords.warning);
  await expectNoSeriousA11yViolations(manager);
  await ending.getByRole("button", { name: socialSettingsWords.endNamed(social) }).click();
  await expect(manager.getByRole("status").filter({ hasText: `${social} has ended` })).toBeVisible();
  await expect(manager.getByRole("link", { name: socialSettingsWords.edit })).toHaveCount(0);
  await expect(manager.getByRole("list", { name: socialWords.future })).toHaveCount(0);
  await managerContext.close();
});

test("a Social's manager gives it to another Social manager to run beside them, and takes it back, never from themselves", async ({
  page,
}, testInfo) => {
  test.slow();
  const ownerEmail = personaEmail(testInfo, "social-owner");
  const owner = uniqueName(testInfo, "Oona Owner");
  const helperEmail = personaEmail(testInfo, "social-helper");
  const helper = uniqueName(testInfo, "Hugo Helper");
  const member = uniqueName(testInfo, "Mae Member");
  const social = uniqueName(testInfo, "Shared Social");
  await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name: owner, email: ownerEmail } });
  await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name: helper, email: helperEmail } });
  await asAdmin().POST("/clubs/{clubId}/players", {
    params: inTheClub(),
    body: { name: member, email: personaEmail(testInfo, "social-member") },
  });
  await logIn(page, testInfo, ownerEmail);
  await asAdmin().PUT("/clubs/{clubId}/social-managers/{userId}", {
    params: { path: { clubId: suiteClub(), userId: await userIdOf(ownerEmail) } },
  });
  await asAdmin().PUT("/clubs/{clubId}/social-managers/{userId}", {
    params: { path: { clubId: suiteClub(), userId: await userIdOf(helperEmail) } },
  });
  await page.reload();

  // Its own manager offers the club's social managers alone, by name, and has no Remove on their own row.
  await createSocial(page, social);
  const managers = page.getByRole("list", { name: socialManagerWords.list(social) });
  await expect(managers).toContainText(owner);
  await expect(page.getByRole("button", { name: leagueManagerWords.removeManager({ who: owner, runName: social }) })).toHaveCount(0);
  const giveTo = page.getByLabel(socialManagerWords.give);
  await expect(giveTo.getByRole("option", { name: member })).toHaveCount(0);
  await giveTo.selectOption({ label: helper });
  await page.getByRole("button", { name: socialManagerWords.submit }).click();
  await expect(managers).toContainText(helper);
  await expect(managers).not.toContainText("@");
  await expectNoSeriousA11yViolations(page);

  // And takes it back from them.
  await page.getByRole("button", { name: leagueManagerWords.removeManager({ who: helper, runName: social }) }).click();
  await page.getByRole("dialog").getByRole("button", { name: leagueManagerWords.removeRole }).click();
  await expect(managers).not.toContainText(helper);
  await expect(managers).toContainText(owner);
});

test("members reply to a week: an In takes a place, a reply a limit refuses says so, a Maybe gets none, one more waits and moves up when someone drops out, and a limit keeps someone out", async ({
  browser,
}, testInfo) => {
  test.slow();
  const social = uniqueName(testInfo, "Members Night");

  // Through the API, as the suite's Admin, who runs every Social: one court of doubles, the Club's court 1, for
  // levels 2 to 5. Its first week is open from the start. Three members are on its list already, as its manager would
  // put them.
  const courtIds = await courtIdsOf(1);
  const { id: socialId, firstDate: date } = (
    await asAdmin().POST("/clubs/{clubId}/socials", {
      params: inTheClub(),
      body: {
        name: social,
        weekday: weekdayAhead(),
        startTime: "19:00",
        endTime: "21:00",
        roundMinutes: 30,
        courtIds,
        format: "FullRedraw",
        riverStart: null,
        singles: "None",
        minLevel: 2,
        maxLevel: 5,
        gender: null,
        invitationOnly: false,
        keepScores: false,
        drawsUseSocialRating: false,
        showRatingsToMembers: false,
      },
    })
  ).data!;
  for (const base of ["Ann Early", "Ben Middle", "Cat Late"]) {
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: (await memberOf(testInfo, base)).playerId } },
    });
  }
  const weekPath = `/socials/${socialId}/weeks/${date}`;
  const reply = (member: { page: Page; name: string }): Locator => member.page.getByRole("region", { name: member.name });

  // Dee finds it on the Socials tab, replies In, and is the fourth: the court is full, and she plays.
  const dee = await memberSignedIn(browser, testInfo, "Dee Keen", 3);
  await mainNav(dee.page).getByRole("link", { name: navigationWords.socials }).click();
  await expect(dee.page.getByRole("heading", { name: "Socials", level: 1 })).toBeVisible();
  const card = dee.page.getByRole("region", { name: social });
  await expect(card.getByRole("listitem")).toHaveText(new RegExp(`^${dee.name}\\s*No reply yet$`));
  await expectNoSeriousA11yViolations(dee.page);
  await expectPhoneWidth(dee.page, "the Socials page");
  await card.getByRole("link", { name: /^Reply: / }).click();
  await reply(dee).getByRole("button", { name: "In", exact: true }).click();
  await expect(dee.page.getByRole("status").filter({ hasText: `Got it! ${dee.name} is in.` })).toBeVisible();
  await expect(reply(dee)).toContainText(socialReplyWords.playing);
  await expect(namesIn(dee.page, "Playing")).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(dee.name)]);
  await expectNoSeriousA11yViolations(dee.page);
  await expectPhoneWidth(dee.page, "a week's page, as a member");

  // Her In followed the social. She stops, and it stays stopped until she follows it again.
  await dee.page.goto(`/socials/${socialId}`);
  await dee.page.getByRole("button", { name: followWords.unfollow }).click();
  await dee.page.getByRole("button", { name: followWords.follow, exact: true }).click();
  await expect(dee.page.getByRole("button", { name: followWords.unfollow })).toBeVisible();
  await expectNoSeriousA11yViolations(dee.page);
  await dee.page.goto(weekPath);

  // Eve's level changes while she's looking: a Club's manager gives her 1, so her Maybe is refused, and the page says
  // whose reply didn't save and who the Social is for, with nothing to tap.
  const eve = await memberSignedIn(browser, testInfo, "Eve Unsure", 3);
  await eve.page.goto(weekPath);
  await asAdmin().PUT("/clubs/{clubId}/members/{playerId}/level", {
    params: { path: { clubId: suiteClub(), playerId: eve.playerId } },
    body: { level: 1 },
  });
  await reply(eve).getByRole("button", { name: "Maybe", exact: true }).click();
  const refused = eve.page.getByRole("alert").filter({ hasText: `${eve.name}'s reply didn't save` });
  await expect(refused).toContainText("This social is for other levels.");
  await expect(reply(eve)).toContainText("This one's for levels 2 to 5.");
  await expect(reply(eve).getByRole("button")).toHaveCount(0);
  await expectNoSeriousA11yViolations(eve.page);

  // Given her level back, she's a Maybe: shown, never given a place, and the refusal goes.
  await asAdmin().PUT("/clubs/{clubId}/members/{playerId}/level", {
    params: { path: { clubId: suiteClub(), playerId: eve.playerId } },
    body: { level: 3 },
  });
  await eve.page.reload();
  await reply(eve).getByRole("button", { name: "Maybe", exact: true }).click();
  await expect(eve.page.getByRole("status").filter({ hasText: `Got it! ${eve.name} is a maybe.` })).toBeVisible();
  await expect(refused).toHaveCount(0);
  await expect(reply(eve)).toContainText("Maybe");
  await expect(eve.page.getByRole("list", { name: socialListWords.maybes }).getByRole("listitem")).toHaveText([new RegExp(eve.name)]);

  // Fay replies In after the court is full: she waits, first in line.
  const fay = await memberSignedIn(browser, testInfo, "Fay Later", 4);
  await fay.page.goto(weekPath);
  await reply(fay).getByRole("button", { name: "In", exact: true }).click();
  await expect(reply(fay)).toContainText(socialReplyWords.waiting(1));
  await expect(namesIn(fay.page, "Waiting")).toHaveText([new RegExp(`^1\\.\\s*${fay.name}`)]);

  // Dee can't make it after all: she's out, and Fay moves up into her place.
  await reply(dee).getByRole("button", { name: "Out", exact: true }).click();
  await expect(dee.page.getByRole("status").filter({ hasText: `Got it! ${dee.name} is out.` })).toBeVisible();
  await expect(reply(dee).getByRole("button", { name: `Out${replyWords.now}` })).toBeVisible();
  // Only whoever runs it sees that.
  await expect(dee.page.getByText(otherReplyWords.out(1))).toHaveCount(0);
  const manager = await (await browser.newContext()).newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await manager.goto(`/manage${weekPath}`);
  await manager.getByText(otherReplyWords.out(1)).click();
  await expect(manager.getByRole("list", { name: otherReplyWords.out(1) })).toHaveText(dee.name);
  await fay.page.reload();
  await expect(reply(fay)).toContainText(socialReplyWords.playing);
  await expect(namesIn(fay.page, "Playing")).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(fay.name)]);
  // Home says so too: her next social, and her place.
  await mainNav(fay.page).getByRole("link", { name: navigationWords.home }).click();
  const next = fay.page.getByRole("region", { name: nextSocialWords.title });
  await expect(next).toContainText(social);
  await expect(next).toContainText(socialReplyWords.playing);

  // Gus has no level: he sees who it's for, and nothing to tap.
  const gus = await memberSignedIn(browser, testInfo, "Gus Unrated", null);
  await mainNav(gus.page).getByRole("link", { name: navigationWords.socials }).click();
  await expect(gus.page.getByRole("region", { name: social }).getByRole("listitem")).toHaveText(
    new RegExp(`^${gus.name}\\s*Needs a level$`),
  );
  await gus.page.goto(weekPath);
  await expect(reply(gus)).toContainText("This one's for levels 2 to 5, and you haven't got a level yet. A club manager sets levels.");
  await expect(reply(gus).getByRole("button")).toHaveCount(0);
  await expectNoSeriousA11yViolations(gus.page);

  for (const member of [dee, eve, fay, gus]) await member.close();
});

test("a Social manager makes the draw, swaps two names in a round, gives someone waiting a place, and a member reads their rounds", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const { socialId, date } = await socialOf(uniqueName(testInfo, "Draw Night"), 1);

  // A Social manager runs it, given the role and the Social by the suite's Admin.
  const email = personaEmail(testInfo, "socials-drawer");
  await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name: uniqueName(testInfo, "Dot Drawer"), email } });
  await logIn(page, testInfo, email);
  const runnerId = await userIdOf(email);
  await asAdmin().PUT("/clubs/{clubId}/social-managers/{userId}", { params: { path: { clubId: suiteClub(), userId: runnerId } } });
  await asAdmin().PUT("/socials/{socialId}/managers/{userId}", { params: { path: { socialId, userId: runnerId } } });

  // Six on the list, as its manager would put them: four play on its one court, and Eve and Fay wait. Ben, second,
  // reads his rounds.
  const ben = await memberSignedIn(browser, testInfo, "Ben Reader", 3);
  const eve = await memberOf(testInfo, "Eve Waits");
  const fay = await memberOf(testInfo, "Fay Waits");
  const onTheList = [
    await memberOf(testInfo, "Ann Early"),
    ben,
    await memberOf(testInfo, "Cat Third"),
    await memberOf(testInfo, "Dan Fourth"),
    eve,
    fay,
  ];
  for (const player of onTheList) {
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: player.playerId } },
    });
  }

  // They make the draw, from the top of the list: four rounds on the one court, each name a toggle.
  await page.goto(`/manage/socials/${socialId}/weeks/${date}`);
  await page.getByRole("button", { name: socialDrawWords.make }).click();
  await expect(page.getByRole("status").filter({ hasText: "The draw's made, and members can see their rounds now." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Round 4 · 20:30" })).toBeVisible();
  const round1 = await namesInRound(page, 1);
  expect(round1).toHaveLength(4);
  await expect(page.getByRole("list", { name: socialDrawWords.waiting }).getByRole("button")).toHaveText([eve.name, fay.name]);
  await expectNoSeriousA11yViolations(page);
  await expectPhoneWidth(page, "a week's page with its draw");

  // They swap two names in round 2, a partner for an opponent: that round alone changes, at once, and it's saved.
  const round2 = await namesInRound(page, 2);
  const inRound2 = page.getByRole("list", { name: socialDrawWords.courts(2) }).getByRole("button");
  await inRound2.nth(0).click();
  await expect(inRound2.nth(0)).toHaveAttribute("aria-pressed", "true");
  await inRound2.nth(2).click();
  const swapped = [round2[2], round2[1], round2[0], round2[3]];
  await expect.poll(() => namesInRound(page, 2)).toEqual(swapped);
  await expect(
    page.getByRole("status").filter({ hasText: drawTapWords(false).swapped({ first: round2[0], second: round2[2], round: 2 }) }),
  ).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await page.reload();
  await expect.poll(() => namesInRound(page, 2)).toEqual(swapped);
  expect(await namesInRound(page, 1)).toEqual(round1);

  // Eve, waiting, takes a place for every round: tap her, then a name in the draw who isn't Ben. Whoever held it waits.
  const leaving = round1.find((name) => name !== ben.name)!;
  await page.getByRole("button", { name: socialDrawWords.waitingName(eve.name) }).click();
  await page.getByRole("button", { name: `${leaving}, round 3, Court 1` }).click();
  await expect(
    page.getByRole("status").filter({ hasText: drawTapWords(false).gives({ player: eve.name, holder: leaving }) }),
  ).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await page.reload();
  const given = round1.map((name) => (name === leaving ? eve.name : name));
  await expect.poll(() => namesInRound(page, 1)).toEqual(given);
  await expect(page.getByRole("list", { name: socialDrawWords.waiting }).getByRole("button")).toHaveText([leaving, fay.name]);
  // The list shows it too: they swapped places on it.
  await expect(listed(page).filter({ hasText: eve.name })).not.toContainText("waiting");
  await expect(waitingOn(page)).toHaveText([new RegExp(leaving), new RegExp(fay.name)]);

  // Things move while they're looking: Fay is taken off, so giving her a place is refused, and the page says why.
  const week = (await asAdmin().GET("/socials/{socialId}/sessions/{date}", { params: { path: { socialId, date } } })).data!;
  const fayEntry = week.list.waiting.find((entry) => entry.playerId === fay.playerId)!.id;
  await asAdmin().DELETE("/socials/{socialId}/sessions/{date}/list/{entryId}", { params: { path: { socialId, date, entryId: fayEntry } } });
  await page.getByRole("button", { name: socialDrawWords.waitingName(fay.name) }).click();
  await page.getByRole("button", { name: `${given[0]}, round 1, Court 1` }).click();
  await expect(page.getByRole("alert").filter({ hasText: drawChangeNotices.words.refused["not-waiting"].description })).toBeVisible();
  await expect(page.getByRole("list", { name: socialDrawWords.waiting }).getByRole("button")).toHaveText([leaving]);
  // It didn't happen, so nothing still says it did.
  await expect(page.getByRole("status").filter({ hasText: `Done! ${fay.name}` })).toHaveCount(0);
  await expect.poll(() => namesInRound(page, 1)).toEqual(given);

  // Ben reads his night: a card a round, with its time, court, partner and opponents, as round 1 has them now,
  // and the board, with his row marked and nothing to tap.
  const at = given.indexOf(ben.name);
  const partner = given[at ^ 1];
  const opponents = at < 2 ? given.slice(2) : given.slice(0, 2);
  await ben.page.goto(`/socials/${socialId}/weeks/${date}`);
  const night = ben.page.getByRole("list", { name: `${ben.name}'s night` }).getByRole("listitem");
  await expect(night).toHaveCount(4);
  for (const words of ["19:00", socialDrawWords.round(1), courtName(1), `with ${partner}`, `${opponents[0]} & ${opponents[1]}`]) {
    await expect(night.first()).toContainText(words);
  }
  const board = ben.page.getByRole("table", { name: socialDrawWords.caption });
  await expect(board.getByRole("rowheader", { name: `${ben.name} (yours)` })).toBeVisible();
  await expect(board.getByRole("rowheader")).toHaveCount(4);
  await expect(ben.page.getByRole("main").getByRole("button", { name: /round \d/ })).toHaveCount(0);
  await expectNoSeriousA11yViolations(ben.page);
  await expectPhoneWidth(ben.page, "a week's page with its draw, as a member");
  // Home says where and when he starts.
  await mainNav(ben.page).getByRole("link", { name: navigationWords.home }).click();
  await expect(ben.page.getByRole("region", { name: nextSocialWords.title })).toContainText(
    nextSocialWords.first({ court: 1, time: "19:00" }),
  );
  await ben.close();
});

test("a week of eight is drawn, one drops out with nobody waiting, and the other seven still play, with the place empty", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const { socialId, date } = await socialOf(uniqueName(testInfo, "Eight Night"), 2);
  const weekPath = `/socials/${socialId}/weeks/${date}`;

  // Eight In on two courts: Quin second, Rae sixth. Once Quin's gone, the courts' cut fills one court and leaves Rae,
  // fifth of seven, waiting; but the draw keeps its eight places, Rae's among them.
  const quin = await memberSignedIn(browser, testInfo, "Quin Quits", 3);
  const rae = await memberSignedIn(browser, testInfo, "Rae Stays", 3);
  const others = [];
  for (const base of ["Abe One", "Bea Three", "Cy Four", "Di Five", "Ed Seven", "Flo Eight"]) others.push(await memberOf(testInfo, base));
  const onTheList = [others[0], quin, others[1], others[2], others[3], rae, others[4], others[5]];
  for (const player of onTheList) {
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: player.playerId } },
    });
  }
  await asAdmin().PUT("/socials/{socialId}/sessions/{date}/draw", { params: { path: { socialId, date } } });

  // Quin drops out, with nobody waiting to take the place.
  await quin.page.goto(weekPath);
  await replyOf(quin).getByRole("button", { name: "Out", exact: true }).click();
  await expect(quin.page.getByRole("status").filter({ hasText: `Got it! ${quin.name} is out.` })).toBeVisible();

  // Rae still plays, by the draw, with her rounds; the list says seven play, and the place is empty, highlighted.
  await rae.page.goto(weekPath);
  await expect(replyOf(rae)).toContainText(socialReplyWords.playing);
  await expect(replyOf(rae)).not.toContainText("Waiting");
  await expect(rae.page.getByRole("list", { name: `${rae.name}'s night` }).getByRole("listitem")).toHaveCount(4);
  await expect(rae.page.getByRole("heading", { name: /^Playing \(7\)/ })).toContainText("a place empty");
  await expect(namesIn(rae.page, "Playing")).toHaveCount(7);
  await expect(rae.page.getByRole("list", { name: "Waiting" })).toHaveCount(0);
  await expect(rae.page.getByText(emptyPlaces({ empty: 1, reader: "member", someoneWaiting: false }))).toBeVisible();
  await expect(
    rae.page.getByRole("table", { name: socialDrawWords.caption }).getByRole("rowheader", { name: socialDrawWords.empty }),
  ).toHaveCount(1);
  await expectNoSeriousA11yViolations(rae.page);
  await expectPhoneWidth(rae.page, "a week's page with a place empty, as a member");
  // Home says so too.
  await mainNav(rae.page).getByRole("link", { name: navigationWords.home }).click();
  const next = rae.page.getByRole("region", { name: nextSocialWords.title });
  await expect(next).toContainText(socialReplyWords.playing);
  await expect(next).toContainText(/First up: Court [12] at 19:00\./);

  // Its manager sees the empty place highlighted in round 1, to swap if they like.
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto(`/manage/socials/${socialId}/weeks/${date}`);
  await expect(page.getByRole("button", { name: /^Empty place: nobody's waiting, round 1, Court [12]$/ })).toBeVisible();
  await expect(page.getByText("7 playing")).toBeVisible();
  await expect(page.getByText("· in the draw, on 2 doubles courts, a place empty")).toBeVisible();
  await expect(page.getByRole("list", { name: socialRunningWords.glance })).toContainText("1 empty");
  await expectNoSeriousA11yViolations(page);

  for (const member of [quin, rae]) await member.close();
});

function londonNow(): { weekday: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: string): string => parts.find((each) => each.type === type)!.value;
  return { weekday: part("weekday") as Weekday, minutes: Number(part("hour")) * 60 + Number(part("minute")) };
}

const hhmmOf = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

test("with Keep scores, a member puts a game's score in once the week starts, the river's next round follows, and its manager corrects it", async ({
  page,
  browser,
}, testInfo) => {
  // Scores go in during or after the session, and the real API runs on the real clock: so a river Social whose first
  // week starts two minutes from now, today, in rounds of five minutes. The xUnit tests cover the rest on a set clock.
  test.skip(londonNow().minutes > 23 * 60 + 30, "too close to midnight for a week starting today");
  test.setTimeout(300_000);

  // Four for its one court, Kim among them, signed in first: the clock is read once they're ready.
  const kim = await memberSignedIn(browser, testInfo, "Kim Scores", 3);
  const lee = await memberOf(testInfo, "Lee Two");
  const formerGuest = await memberOf(testInfo, "Mo Three");
  const courtIds = await courtIdsOf(1);
  const now = londonNow();
  const start = now.minutes + 2;
  const scoreNight = uniqueName(testInfo, "Score Night");
  const { id: socialId, firstDate: date } = (
    await asAdmin().POST("/clubs/{clubId}/socials", {
      params: inTheClub(),
      body: {
        name: scoreNight,
        weekday: now.weekday,
        startTime: hhmmOf(start),
        endTime: hhmmOf(start + 10),
        roundMinutes: 5,
        courtIds,
        format: "UpAndDownTheRiver",
        riverStart: "ByLevel",
        singles: "None",
        minLevel: null,
        maxLevel: null,
        gender: null,
        invitationOnly: false,
        keepScores: true,
        drawsUseSocialRating: false,
        showRatingsToMembers: false,
      },
    })
  ).data!;

  // On its list, and its Admin makes the draw, before the start.
  for (const name of [formerGuest.name, formerGuest.name + " Junior"]) {
    const added = await asAdmin().POST("/socials/{socialId}/sessions/{date}/list/guests", {
      params: { path: { socialId, date } },
      body: { name },
    });
    expect(added.response.ok).toBe(true);
  }
  for (const player of [kim, lee]) {
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: player.playerId } },
    });
  }
  const { response: drawn } = await asAdmin().PUT("/socials/{socialId}/sessions/{date}/draw", { params: { path: { socialId, date } } });
  expect(drawn.status, "the draw, made before the start").toBe(204);

  // Before the start there's nothing to score.
  await kim.page.goto(`/socials/${socialId}/weeks/${date}`);
  const night = kim.page.getByRole("list", { name: `${kim.name}'s night` }).getByRole("listitem");
  await expect(night).toHaveCount(1);
  await expect(kim.page.getByRole("button", { name: new RegExp(`^${socialScoreWords.add.full}`) })).toHaveCount(0);
  await expect
    .poll(async () => (await asAdmin().GET("/socials/{socialId}/sessions/{date}", { params: { path: { socialId, date } } })).data!.status, {
      timeout: 200_000,
      intervals: [5_000],
    })
    .toBe("Started");

  // Under way: Kim puts round 1's score in from her card. It's in at once, and round 2 follows from it.
  await kim.page.reload();
  await kim.page
    .getByRole("button", { name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 1, court: courtName(1) }) })
    .click();
  const sheet = kim.page.getByRole("dialog", { name: socialScoreWords.title({ round: 1, court: courtName(1) }) });
  await expect(sheet).toContainText(socialScoreWords.howManyRiver);
  await expectNoSeriousA11yViolations(kim.page);
  await sheet.getByRole("spinbutton").nth(0).fill("6");
  await sheet.getByRole("spinbutton").nth(1).fill("3");
  await sheet.getByRole("button", { name: socialScoreWords.save }).click();
  await expect(kim.page.getByRole("status").filter({ hasText: /^Got it! Round 1's score is in: .+ 6–3 .+\.$/ })).toBeVisible();
  await expect(night).toHaveCount(2);
  await expect(night.first()).toContainText(/(Won 6–3|Lost 3–6)/);
  await expect(
    kim.page.getByRole("region", { name: socialWeekWords.scores, exact: true }).getByRole("list", { name: socialDrawWords.courts(1) }),
  ).toContainText("6–3");
  await expectPhoneWidth(kim.page, "a week's page with its scores, as a member");

  // Its manager corrects it: a level score is refused in the river, then the tie broken on court goes in.
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto(`/manage/socials/${socialId}/weeks/${date}`);
  await expect(page.getByRole("list", { name: socialDrawWords.courts(1) })).toContainText("6–3");
  await expect(page.getByRole("button", { name: addGameWords.title })).toBeVisible();
  await page.getByRole("button", { name: "Change, round 1, Court 1" }).click();
  const change = page.getByRole("dialog", { name: socialScoreWords.title({ round: 1, court: courtName(1) }) });
  await change.getByRole("spinbutton").nth(0).fill("5");
  await change.getByRole("spinbutton").nth(1).fill("5");
  await change.getByRole("button", { name: socialScoreWords.save }).click();
  await expect(page.getByRole("alert").filter({ hasText: socialScoreNotices.words.refused.level.description })).toBeVisible();
  await page.getByRole("button", { name: "Change, round 1, Court 1" }).click();
  await change.getByRole("spinbutton").nth(0).fill("5");
  await change.getByRole("spinbutton").nth(1).fill("6");
  await change.getByRole("button", { name: socialScoreWords.save }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Got it! Round 1's score is in: .+ 5–6 .+\.$/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Round 2/ })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await kim.page.setViewportSize({ width: 360, height: 780 });
  await kim.page.goto(`/socials/${socialId}`);
  await kim.page.getByRole("link", { name: socialStatsWords.title }).click();
  const totals = kim.page.getByRole("table", { name: socialStatsWords.title });
  await expect(totals.getByRole("row")).toHaveCount(5);
  await expect(totals.getByRole("row").filter({ hasText: kim.name })).toContainText(weekStatsWords.yours.trim());
  await expect(totals.getByText("6–5", { exact: true })).toHaveCount(2);
  await expect(totals.getByText(socialStatsWords.winRate(1, 1), { exact: true })).toHaveCount(2);
  await expectPhoneWidth(kim.page, "Social stats");
  await expectNoSeriousA11yViolations(kim.page);
  await kim.page.getByRole("link", { name: socialStatsWords.recent }).click();
  await expect(kim.page.getByRole("link", { name: socialStatsWords.recent })).toHaveAttribute("aria-current", "page");
  await expect(totals.getByText("5–6", { exact: true })).toHaveCount(2);

  await kim.page.goto("/");
  await kim.page.getByRole("link", { name: clubStatsWords.title }).click();
  await expect(kim.page.getByRole("heading", { name: clubStatsWords.title })).toBeVisible();
  const clubRow = kim.page.getByRole("table", { name: clubStatsWords.table }).getByRole("row").filter({ hasText: kim.name });
  await expect(clubRow).toContainText(weekStatsWords.yours.trim());
  await expect(clubRow).toContainText(/6–5|5–6/);
  await expectPhoneWidth(kim.page, "Club stats");
  await expectNoSeriousA11yViolations(kim.page);
  await kim.page.getByRole("link", { name: socialStatsWords.recent }).click();
  await expect(kim.page.getByRole("link", { name: socialStatsWords.recent })).toHaveAttribute("aria-current", "page");
  await expect(clubRow).toContainText(/6–5|5–6/);
  await expect(kim.page.getByRole("table")).toHaveCount(1);
  await expect(kim.page.getByText(scoreNight, { exact: true })).toHaveCount(0);
  // Two guests match the suggested name. Submit one through the real form, then undo it.
  await openMember(page, formerGuest.name);
  await page.getByRole("link", { name: guestWords.open(formerGuest.name) }).click();
  const choices = page.getByRole("checkbox");
  await expect(choices).toHaveCount(2);
  const chosen = choices.first();
  const original = await chosen.locator("..").textContent();
  const reviewLink = async (): Promise<Locator> => {
    await chosen.check();
    await page.getByRole("button", { name: guestWords.review }).click();
    const link = page.getByRole("dialog").getByRole("button", { name: guestWords.link, exact: true });
    await expect(link).toBeVisible();
    return link;
  };
  const linkFirst = async (): Promise<void> => {
    const link = await reviewLink();
    await link.click();
    await expect(page.getByText(guestWords.saved)).toBeVisible();
  };
  const reviewUndo = async (tab: Page): Promise<Locator> => {
    const game = tab.getByRole("checkbox");
    await expect(game).toHaveCount(1);
    await expect(game.locator("..")).toHaveText(original!);
    await game.check();
    await tab.getByRole("button", { name: guestWords.review }).click();
    const undo = tab.getByRole("dialog").getByRole("button", { name: guestWords.undo });
    await expect(undo).toBeVisible();
    return undo;
  };
  await linkFirst();
  await page.getByRole("link", { name: guestWords.linked }).click();
  const activeUndo = await reviewUndo(page);
  const clubId = suiteClub();
  const members = `/manage/clubs/${clubId}/members`;
  const confirmUndo = async (undo: Locator): Promise<void> => {
    await undo.click();
    await expect(page).toHaveURL(members + "?notice=guest-credit.removed");
    await expect(page.getByText(guestWords.removed)).toBeVisible();
  };
  const removeMember = async (playerId: string): Promise<void> => {
    const removal = await asAdmin().DELETE("/clubs/{clubId}/members/{playerId}", { params: { path: { clubId, playerId } } });
    expect(removal.response.ok).toBe(true);
  };
  await confirmUndo(activeUndo);
  await openMember(page, formerGuest.name);
  const entry = page.getByRole("link", { name: guestWords.open(formerGuest.name) });
  await entry.click();
  await expect(choices).toHaveCount(2);
  await expect(choices.first().locator("..")).toHaveText(original!);

  // Both tabs have the last link open when one removes it.
  await linkFirst();
  await removeMember(formerGuest.playerId);
  await page.goto(members);
  await expect(page.getByRole("heading", { name: guestWords.former })).toBeVisible();
  await entry.click();
  await expect(page.getByText(guestWords.formerHint)).toBeVisible();
  await expect(page.getByRole("link", { name: guestWords.find })).toHaveCount(0);
  const stale = await page.context().newPage();
  await stale.goto(page.url());
  const staleUndo = await reviewUndo(stale);
  const formerUndo = await reviewUndo(page);
  await confirmUndo(formerUndo);
  await expect(entry).toHaveCount(0);
  await staleUndo.click();
  await expect(stale).toHaveURL(members + "?notice=guest-credit.list-changed");
  await expect(stale.getByText(guestWords.refused.title)).toBeVisible();
  await stale.close();

  const findGuestGames = async (name: string): Promise<Locator> => {
    await openMember(page, name);
    const memberEntry = page.getByRole("link", { name: guestWords.open(name) });
    await memberEntry.click();
    await page.getByLabel(guestWords.label).fill(formerGuest.name);
    await page.getByRole("button", { name: searchWord, exact: true }).click();
    await expect(choices).toHaveCount(2);
    return memberEntry;
  };

  // Leaving during confirmation prevents a new link but still allows an undo.
  const unlinked = await memberOf(testInfo, "Alex Leaving");
  const unlinkedEntry = await findGuestGames(unlinked.name);
  const pendingLink = await reviewLink();
  await removeMember(unlinked.playerId);
  await pendingLink.click();
  await expect(page).toHaveURL(members + "?notice=guest-credit.list-changed");
  await expect(page.getByText(guestWords.refused.title)).toBeVisible();
  await expect(unlinkedEntry).toHaveCount(0);

  const leaving = await memberOf(testInfo, "Pat Leaving");
  const leavingEntry = await findGuestGames(leaving.name);
  await linkFirst();
  await page.getByRole("link", { name: guestWords.linked }).click();
  const pendingUndo = await reviewUndo(page);
  await removeMember(leaving.playerId);
  await confirmUndo(pendingUndo);
  await expect(leavingEntry).toHaveCount(0);
  await kim.close();
});

test("its manager picks a week's courts in its own order, and the draw, a member's rounds and Home say its top court by number", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const { socialId, date } = await socialOf(uniqueName(testInfo, "Court Night"), 1);
  const gil = await memberSignedIn(browser, testInfo, "Gil Plays", 3);
  const others = [];
  for (const base of ["Hal Two", "Ivy Three", "Jon Four"]) others.push(await memberOf(testInfo, base));
  for (const player of [gil, ...others]) {
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: player.playerId } },
    });
  }

  // The Club's manager picks the week's courts on its form, for that week alone: courts 3 and 7, which go in number
  // order, then court 7 moved up to be the top court. Four play, so on court 7 alone.
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto(`/manage/socials/${socialId}/weeks/${date}/edit`);
  const courts = page.getByRole("group", { name: courtWords.title, exact: true });
  await courts.getByRole("checkbox", { name: courtLabel(1), exact: true }).uncheck();
  await courts.getByRole("checkbox", { name: courtLabel(3), exact: true }).check();
  await courts.getByRole("checkbox", { name: courtLabel(7), exact: true }).check();
  // Each by its name: its up and down buttons are named, not worded, and a heads-up of another Social with it then
  // (the suite's Socials share its courts) is beside the name.
  const picked = courts.getByRole("list", { name: courtWords.picker.picked }).getByRole("listitem").locator("label");
  await expect(picked).toHaveText([courtLabel(3), courtLabel(7)]);
  await courts.getByRole("button", { name: courtWords.up(7) }).click();
  await expect(picked).toHaveText([courtLabel(7), courtLabel(3)]);
  await expect(courts.getByRole("button", { name: courtWords.down(7) })).toBeFocused();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: socialFormModeWords.week.save }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week's changes are saved." })).toBeVisible();
  // The week's line says its courts in order, and its settings, under "Change ⋯", each one.
  await expect(page.getByText("Open · Courts 7 and 3 · Full redraw")).toBeVisible();
  await changeTheWeek(page);
  await expect(page.getByText(courtLabel(7), { exact: true })).toBeVisible();

  // Drawn, its court 1 is the top court, court 7, on the managers' page and to a screen reader.
  await page.getByRole("button", { name: socialDrawWords.make }).click();
  await expect(page.getByRole("list", { name: socialDrawWords.courts(1) }).getByText(courtName(7), { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: `${gil.name}, round 1, Court 7`, exact: true })).toBeVisible();

  // Gil reads it on his night's cards, the board, and on Home.
  await gil.page.goto(`/socials/${socialId}/weeks/${date}`);
  await expect(
    gil.page
      .getByRole("list", { name: `${gil.name}'s night` })
      .getByRole("listitem")
      .first(),
  ).toContainText(courtName(7));
  await expect(
    gil.page
      .getByRole("table", { name: socialDrawWords.caption })
      .getByRole("cell", { name: courtName(7) })
      .first(),
  ).toBeVisible();
  await expect(gil.page.getByText(socialDrawWords.boardKey({ singles: false, missing: false }), { exact: true })).toBeVisible();
  await mainNav(gil.page).getByRole("link", { name: navigationWords.home }).click();
  await expect(gil.page.getByRole("region", { name: nextSocialWords.title })).toContainText(
    nextSocialWords.first({ court: 7, time: "19:00" }),
  );
  await gil.close();
});

test("a Club's manager adds its courts on Manage, a Social picks them, and a court closed for its week, or another Social's then, is still played on, its managers told", async ({
  page,
}, testInfo) => {
  test.slow();
  // A Club of its own, so closing its court touches no other test's: "Zz", so the suite's Club stays the first listed.
  const clubName = uniqueName(testInfo, "Zz Courtside Tennis Club");
  const { id: clubId } = (await asAdmin().POST("/clubs", { body: { name: clubName } })).data!;
  const email = personaEmail(testInfo, "court-keeper");
  await logIn(page, testInfo, email);
  await asAdmin().PUT("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId, userId: await userIdOf(email) } } });

  // No courts yet: a new social's form says where they come from.
  await page.goto("/manage");
  await expect(page.getByRole("heading", { name: `${courtWords.title} (0)`, exact: true })).toBeVisible();
  await page.getByRole("link", { name: clubEventWords.newSocial }).click();
  await expect(page.getByText(courtWords.picker.none)).toBeVisible();

  // They add court 4 on Manage. A second court 4 is refused: each has its own number.
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await page.getByRole("button", { name: courtWords.addTo(clubName) }).click();
  const adding = page.getByRole("dialog", { name: courtWords.add, exact: true });
  await adding.getByLabel(courtWords.number).fill("4");
  await adding.getByLabel(courtWords.surface).selectOption("Acrylic");
  await adding.getByRole("checkbox", { name: courtWords.lights }).check();
  await expectNoSeriousA11yViolations(page);
  await adding.getByRole("button", { name: courtWords.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: courtName(4) })).toBeVisible();
  await expect(page.getByRole("region", { name: `${courtWords.title} (1)`, exact: true })).toContainText(
    `${courtName(4)} · Acrylic · ${courtWords.lights}`,
  );
  await page.getByRole("button", { name: courtWords.addTo(clubName) }).click();
  await adding.getByLabel(courtWords.number).fill("4");
  await adding.getByRole("button", { name: courtWords.submit }).click();
  await expect(page.getByText(courtNotices.words.refused["court-number-taken"].description)).toBeVisible();
  // Court 5 through the API, as its Admin would add it.
  await asAdmin().POST("/clubs/{clubId}/courts", { params: { path: { clubId } }, body: { number: 5, surface: "Astro", lights: false } });

  // A Social picks both.
  const { socialId, date } = await createSocial(page, uniqueName(testInfo, "Courtside Night"), [
    `${courtName(4)} · Acrylic · ${courtWords.lights}`,
    `${courtName(5)} · Astro`,
  ]);
  await expect(page.getByText(`${courtName(4)} · Acrylic · ${courtWords.lights}`, { exact: true })).toBeVisible();

  // Court 4 closes on the week's day. It stays the Social's, and the week still plays on it: its managers get a
  // heads-up, with the way to pick another.
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await page.getByRole("button", { name: courtWords.edit(4) }).click();
  const four = page.getByRole("dialog", { name: courtName(4), exact: true });
  await expect(four.getByLabel(courtWords.number)).toHaveValue("4");
  const closing = four.getByRole("group", { name: courtWords.close, exact: true });
  await closing.getByLabel(courtWords.first).fill(date);
  await closing.getByLabel(courtWords.last).fill(date);
  await expectNoSeriousA11yViolations(page);
  await closing.getByRole("button", { name: courtWords.closeCourt(4) }).click();
  await expect(page.getByRole("status").filter({ hasText: courtName(4) })).toBeVisible();
  // Each court's closures are in its sheet, so the one seen is the badge.
  const courts = page.getByRole("region", { name: `${courtWords.title} (2)`, exact: true });
  await expect(courts.getByText(courtWords.closed(formatDayAndMonth(date))).filter({ visible: true })).toHaveCount(1);
  await page.goto(`/manage/socials/${socialId}/weeks/${date}`);
  await expect(page.getByText(/^Open · Courts 4 and 5 · /)).toBeVisible();
  await expect(page.getByRole("main")).toContainText(/Heads-up: Court 4 is closed \d+ \w+\./);
  await expect(page.getByRole("main")).toContainText(socialRunningWords.stillPlays(1));
  await page.getByRole("link", { name: socialRunningWords.pickCourts(1) }).click();
  await expect(page.getByRole("checkbox", { name: `${courtName(4)} · Acrylic · ${courtWords.lights}`, exact: true })).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: `${courtName(4)} · Acrylic · ${courtWords.lights}`, exact: true }),
  ).toHaveAccessibleDescription(courtWords.closed(formatDayAndMonth(date)));
  await expect(page.getByText(courtWords.picker.closedPicked)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // Another Social has court 4 that night from 20:00: beside it, on the week's form and the Social's, a heads-up
  // names it.
  const late = uniqueName(testInfo, "Courtside Late");
  const { courts: clubCourts } = (await asAdmin().GET("/clubs/{clubId}/courts", { params: { path: { clubId } } })).data!;
  const fourId = clubCourts.find((court) => court.number === 4)!.id;
  await asAdmin().POST("/clubs/{clubId}/socials", {
    params: { path: { clubId } },
    body: {
      name: late,
      weekday: weekdayAhead(),
      startTime: "20:00",
      endTime: "22:00",
      roundMinutes: 30,
      courtIds: [fourId],
      format: "FullRedraw",
      riverStart: null,
      singles: "None",
      minLevel: null,
      maxLevel: null,
      gender: null,
      invitationOnly: false,
      keepScores: false,
      drawsUseSocialRating: false,
      showRatingsToMembers: false,
    },
  });
  const heads = socialCourtWords.clash({ socials: [late], court: 4 });
  await page.reload();
  await expect(page.getByText(heads, { exact: true })).toBeVisible();
  await page.goto(`/manage/socials/${socialId}/edit`);
  await expect(page.getByText(heads, { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: `${courtName(5)} · Astro`, exact: true })).toHaveAccessibleDescription("");
  await expectPhoneWidth(page, "changing a social, with a heads-up of another on its court");
});

test("its manager drags a name up the list by the name, by mouse and by finger, a swipe still scrolls, on a page reached by links, and it's saved, with nothing the page's policy blocks", async ({
  page,
}, testInfo) => {
  test.slow();
  const social = uniqueName(testInfo, "Drag Night");
  const { socialId, date } = await socialOf(social, 1);
  const names: string[] = [];
  for (const base of ["Ann One", "Bob Two", "Cy Three", "Di Four", "Ed Five", "Flo Six"]) {
    const member = await memberOf(testInfo, base);
    names.push(member.name);
    await asAdmin().PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: member.playerId } },
    });
  }

  // By links, as a manager gets there: the document, and its policy's nonce, are the first page's. Dragging
  // puts in styles of its own, with that nonce.
  await recordCspViolations(page);
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await page.getByRole("link", { name: social }).click();
  await page.getByRole("list", { name: socialWords.future }).getByRole("link").first().click();
  await expect(page).toHaveURL(new RegExp(`/manage/socials/${socialId}/weeks/${date}$`));
  await expect(listed(page)).toHaveCount(6);
  await expect(waitingOn(page)).toHaveText([new RegExp(names[4]), new RegExp(names[5])]);

  // Flo, sixth and waiting, dragged by her name to the top (the whole name drags, not a handle): she plays, and Di
  // waits. The mouse works on what's on the screen, so the list is brought to its middle first, clear of the nav fixed
  // to its foot.
  await page.getByRole("list", { name: listPlannerWords.list }).evaluate((list) => list.scrollIntoView({ block: "center" }));
  const from = (await onTheList(page, names[5]).boundingBox())!;
  const to = (await onTheList(page, names[0]).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // While it's dragged, the row is lifted by the library's own styles, which went in with the document's nonce.
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 10, { steps: 5 });
  await expect(page.locator("li[data-dnd-dragging]")).toContainText(names[5]);
  await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 20 });
  await page.mouse.up();
  await expect(listed(page).first()).toContainText(names[5]);
  await expect(page.getByRole("status").filter({ hasText: `${names[5]} moved up to place 1, playing.` })).toBeAttached();
  await expect(page.getByRole("list", { name: listPlannerWords.list })).not.toHaveAttribute("aria-busy");
  // A drag isn't a tap: nothing's picked once it's dropped.
  await expect(onTheList(page, names[5])).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: pickWords.cancel, exact: true })).toHaveCount(0);
  expect(await cspViolations(page), "the page's policy blocked nothing").toEqual([]);

  await page.reload();
  await expect(listed(page)).toHaveText([names[5], ...names.slice(0, 5)].map((name) => new RegExp(name)));
  await expect(waitingOn(page)).toHaveText([new RegExp(names[3]), new RegExp(names[4])]);

  // By finger, as on a phone: a touch held on Ed's name a moment, then moved up to second. Playwright's touchscreen
  // only taps, so the touches go through Chrome's DevTools protocol.
  const touch = await page.context().newCDPSession(page);
  const touchAt = async (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number): Promise<void> => {
    await touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  };
  await page.getByRole("list", { name: listPlannerWords.list }).evaluate((list) => list.scrollIntoView({ block: "center" }));
  const finger = (await onTheList(page, names[4]).boundingBox())!;
  const second = (await onTheList(page, names[0]).boundingBox())!;
  const x = finger.x + finger.width / 2;
  await touchAt("touchStart", x, finger.y + finger.height / 2);
  await page.waitForTimeout(400);
  for (let step = 1; step <= 20; step++) {
    await touchAt("touchMove", x, finger.y + finger.height / 2 + ((second.y + 4 - finger.y - finger.height / 2) * step) / 20);
  }
  await touchAt("touchEnd", x, second.y + 4);
  await expect(page.getByRole("status").filter({ hasText: `${names[4]} moved up to place 2, playing.` })).toBeAttached();
  await expect(page.getByRole("list", { name: listPlannerWords.list })).not.toHaveAttribute("aria-busy");
  await page.reload();
  const sorted = [names[5], names[4], ...names.slice(0, 4)].map((name) => new RegExp(name));
  await expect(listed(page)).toHaveText(sorted);

  // A swipe that starts on a name, with no hold, scrolls the page and moves nobody: a whole name to drag mustn't
  // trap a thumb scrolling past the list.
  await page.getByRole("list", { name: listPlannerWords.list }).evaluate((list) => list.scrollIntoView({ block: "center" }));
  const swiped = (await onTheList(page, names[2]).boundingBox())!;
  const scrolled = await page.evaluate(() => window.scrollY);
  await touchAt("touchStart", x, swiped.y + swiped.height / 2);
  for (let step = 1; step <= 10; step++) {
    await touchAt("touchMove", x, swiped.y + swiped.height / 2 + step * 15);
  }
  await touchAt("touchEnd", x, swiped.y + swiped.height / 2 + 150);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(scrolled);
  await expect(listed(page)).toHaveText(sorted);
  await expect(page.locator("li[data-dnd-dragging]")).toHaveCount(0);

  // A slow tap, a touch held past the drag's 250ms without moving, is still a tap: it picks the name, and the next
  // one moves it there. Nothing is half-dragged, and the bar says what's picked.
  const holdOn = async (name: string): Promise<void> => {
    const held = (await onTheList(page, name).boundingBox())!;
    await touchAt("touchStart", x, held.y + held.height / 2);
    await page.waitForTimeout(400);
    await touchAt("touchEnd", x, held.y + held.height / 2);
  };
  await page.getByRole("list", { name: listPlannerWords.list }).evaluate((list) => list.scrollIntoView({ block: "center" }));
  await holdOn(names[3]);
  await expect(onTheList(page, names[3])).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: pickWords.cancel, exact: true })).toBeVisible();
  // A drag given up, Bob taken down a place and put back, moves nobody and keeps the pick.
  const bob = (await onTheList(page, names[1]).boundingBox())!;
  const bobAt = bob.y + bob.height / 2;
  await touchAt("touchStart", x, bobAt);
  await page.waitForTimeout(400);
  for (let step = 1; step <= 10; step++) await touchAt("touchMove", x, bobAt + step * 8);
  for (let step = 9; step >= 0; step--) await touchAt("touchMove", x, bobAt + step * 8);
  await touchAt("touchEnd", x, bobAt);
  await expect(page.locator("li[data-dnd-dragging]")).toHaveCount(0);
  await expect(listed(page)).toHaveText(sorted);
  await expect(onTheList(page, names[3])).toHaveAttribute("aria-pressed", "true");
  await holdOn(names[0]);
  await expect(page.getByRole("status").filter({ hasText: `${names[3]} moved up to place 3, playing.` })).toBeAttached();
  await expect(onTheList(page, names[3])).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: pickWords.cancel, exact: true })).toHaveCount(0);
});
