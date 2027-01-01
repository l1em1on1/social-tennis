import { pagerWords, pickWords, searchWord, closeWord } from "@/words/controls";
import { drawNotices, listNotices } from "@/words/social-week-notices";
import { socialFormModeWords } from "@/words/social-form";
import { socialManagerWords } from "@/words/social-management";
import { socialRunningWords, weekNow } from "@/words/social-running";
import { listAddWords, listPlannerWords, listRowWords } from "@/words/social-list-planner";
import { addGameWords, socialScoreWords } from "@/words/social-scores";
import { socialListWords } from "@/words/social-list";
import { adminWords } from "@/words/admin";
import { addAccountWords } from "@/words/add-account";
import { courtName, courtWords } from "@/words/courts";
import { homeWords } from "@/words/home";
import { leagueManagerWords } from "@/words/league-management";
import { leagueStartWords } from "@/words/league-start";
import { clubEventWords } from "@/words/club-events";
import { memberActionWords } from "@/words/club-roles";
import { manageWords } from "@/words/manage";
import { standingsWords } from "@/words/standings";
import { leagueWords } from "@/words/leagues";
import { socialWords } from "@/words/socials";
import { clubRatingsWords } from "@/words/club-ratings";
import { memberWords, levelWords } from "@/words/members";
import { guestWords } from "@/words/guest-results";
import { gameListWords } from "@/words/game-lists";
// Chromatic's test captures a DOM snapshot at the end of each test marked PICTURED (mock project only;
// see playwright.config.ts), through e2e/support/chromatic.ts, which keeps the bottom
// nav off a long page's content. Otherwise identical to @playwright/test.
import { navigationWords } from "@/words/navigation";
import { socialDrawWords, emptyPlaces, drawFillWords } from "@/words/social-draw";
import { mainNav } from "./support/nav";
import { expect, PICTURED, test } from "./support/chromatic";
import type { Page, Locator } from "@playwright/test";
import {
  FIXTURE_ADMIN,
  FIXTURE_CANCELLED_WEEK,
  FIXTURE_DOUBLES_LEAGUE_ID,
  FIXTURE_EMPTY_PLACE_WEEK,
  FIXTURE_FRIDAY_SOCIAL_ID,
  FIXTURE_GAME_IDS,
  FIXTURE_LEAGUE_ID,
  FIXTURE_MANAGER,
  FIXTURE_OPEN_WEEK,
  FIXTURE_OUT_OF_DATE_WEEK,
  FIXTURE_SOCIAL_ID,
  FIXTURE_SOCIAL_MANAGER,
  FIXTURE_STARTED_LEAGUE_ID,
  FIXTURE_STARTED_WEEK,
  HILLSIDE,
  RIVERSIDE,
} from "../mock-api/fixture";
import { logIn } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { expectButtonsApart, expectWordsWhole } from "./support/spacing";
import { memberSearchWords } from "@/words/member-search";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";
import { gameStatusWords, resultWords, scoreHistoryWords } from "@/words/game";

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${where} at ${page.viewportSize()?.width}px`).toBeLessThanOrEqual(0);
}

/**
 * The Manager and Admin pages, some of them PICTURED. The specs that use these
 * pages run the Manager in a second browser context, which Chromatic doesn't
 * archive, over data the whole suite shares. Here the persona signs in on the
 * test's own page and reads the mock's fixed world (mock-api/fixture.ts), so
 * each snapshot is the same every run. It only looks, so a retry signs in with
 * the same address.
 */

test("a Club's page, from fixed data", PICTURED, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto("/manage");

  await expect(page.getByRole("heading", { name: navigationWords.manage, level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: manageWords.other }).getByRole("link")).toHaveText([HILLSIDE.name]);
  // Each number opens what it counts.
  const numbers = page.getByRole("list", { name: manageWords.counts }).getByRole("link");
  await expect(numbers).toHaveText([`6 ${manageWords.members}`, `2 ${manageWords.asking}`, `2 ${manageWords.approved}`]);
  await numbers.filter({ hasText: manageWords.asking }).click();
  await expect(page.getByRole("heading", { name: `${manageWords.asking} (2)` })).toBeInViewport();
  await expect(page.getByRole("link", { name: "Winter Singles" })).toBeVisible();
  // Its Leagues still to end: Autumn Singles has ended, so it's behind the link.
  await expect(page.getByRole("heading", { name: `${navigationWords.leagues} (6)` })).toBeVisible();
  await expect(page.getByRole("link", { name: "Autumn Singles" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: `${clubEventWords.endedLeagues} (1)` })).toBeVisible();
  await expect(page.getByRole("button", { name: manageWords.approve("Priya Shah") })).toBeVisible();
  // A Club's manager runs every Social, the ended one too.
  await expect(page.getByRole("heading", { name: `${navigationWords.socials} (3)` })).toBeVisible();
  await expect(page.getByRole("link", { name: "Summer Evenings" })).toBeVisible();
  // Its courts, each by number, surface and lights, court 6 closed for a week while it's resurfaced. Each court's
  // closures are in its sheet, so the one seen is the badge.
  const courts = page.getByRole("region", { name: `${courtWords.title} (6)`, exact: true });
  await expect(courts.getByText(`${courtName(3)} · Astro · ${courtWords.lights}`, { exact: true })).toBeVisible();
  await expect(courts.getByText(`${courtName(6)} · Astro`, { exact: true })).toBeVisible();
  await expect(courts.getByText(courtWords.closed("14–20 December"), { exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: courtWords.edit(6) })).toBeVisible();
  await expect(page.getByRole("button", { name: courtWords.addTo(RIVERSIDE.name) })).toBeVisible();
  await expectButtonsApart(page, "Manage");
  await expectNoSidewaysScroll(page, "Manage");
  await expectNoSeriousA11yViolations(page);
});

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("Manage's right column has no gap, and links to its sections land on them", async ({ page }, testInfo) => {
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto("/manage");

    const column = [manageWords.managers, manageWords.addSomeone, courtWords.title, manageWords.link, manageWords.ratings].map((title) =>
      page.getByRole("region", { name: title }),
    );
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const boxes = await Promise.all(column.map(async (section) => (await section.boundingBox())!));
      for (const [index, box] of boxes.slice(1).entries()) {
        const above = boxes[index];
        expect(box.x).toBe(above.x);
        expect(box.y - (above.y + above.height), `above section ${index + 2} at ${width}px`).toBeLessThanOrEqual(24);
      }
    }

    await page.getByRole("link", { name: `6 ${manageWords.members}` }).click();
    await page.getByRole("link", { name: addAccountWords.shortcut }).click();
    await expect(page.getByRole("heading", { name: manageWords.addSomeone })).toBeInViewport();
  });
});

test("a Club's ended Leagues, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto("/manage");
  await page.getByRole("link", { name: `${clubEventWords.endedLeagues} (1)` }).click();

  await expect(page.getByRole("heading", { name: clubEventWords.endedLeagues, level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: `${leagueWords.ended} (1)` })).toBeVisible();
  // Its last Stage has closed: "Ended" on it, not "Started".
  const autumn = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Autumn Singles" }) });
  await expect(autumn.getByText(leagueWords.ended, { exact: true })).toBeVisible();
  await expect(autumn.getByText(clubEventWords.started)).toHaveCount(0);
  await expectNoSidewaysScroll(page, clubEventWords.endedLeagues);
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("link", { name: clubEventWords.back }).click();
  await expect(page.getByRole("heading", { name: `${navigationWords.leagues} (6)` })).toBeVisible();
});

test("a manager reviews guest results for the right player before confirming", async ({ page }, testInfo) => {
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto("/manage");
  await page.getByRole("link", { name: `6 ${manageWords.members}` }).click();
  await page.getByRole("link", { name: guestWords.open("Alex Morgan") }).click();
  await expect(page.getByLabel(guestWords.label)).toHaveValue("Alex Morgan");
  await expect(page.getByRole("button", { name: guestWords.review })).toHaveCount(0);
  await page.getByRole("checkbox", { name: /Alex Morgan.*6–2/ }).check();
  await page.getByRole("button", { name: guestWords.review }).click();
  const review = page.getByRole("dialog", { name: guestWords.confirm("Alex Morgan", false) });
  await expect(review).toContainText("Club night");
  await expect(review).toContainText(courtName(6));
  await expect(review.getByRole("button", { name: guestWords.link })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: guestWords.linked }).click();
  await expect(page.getByText(guestWords.none)).toBeVisible();
});

test("a Club's members, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto("/manage");
  await page.getByRole("link", { name: `2 ${manageWords.approved}` }).click();
  await expect(page.getByRole("heading", { name: memberWords.preApproved })).toBeInViewport();
  await page.getByRole("link", { name: memberWords.back }).click();
  await page.getByRole("link", { name: `6 ${manageWords.members}` }).click();

  await expect(page.getByRole("heading", { name: memberWords.title, level: 1 })).toBeVisible();
  const members = page.getByRole("list", { name: memberWords.playersOf("") });
  const levelFilter = page.getByLabel(memberSearchWords.level, { exact: true });
  await levelFilter.selectOption({ label: memberSearchWords.noLevel });
  await page.getByRole("button", { name: searchWord }).click();
  const family = page.getByRole("list", { name: memberWords.playersOf("alex.morgan@example.com") });
  await expect(family.getByRole("listitem")).toHaveText([/^Sam Morgan/]);

  // Two at level 3: Alex without Sam, who shares the login.
  await levelFilter.selectOption("3");
  await page.getByRole("button", { name: searchWord }).click();
  await expect(members).toHaveText([/^Alex Morgan/, /^Nia Brooks/]);
  await page.getByLabel(memberSearchWords.name).fill("brooks");
  await page.getByRole("button", { name: searchWord }).click();
  await expect(page.getByRole("status")).toHaveText(
    `${memberSearchWords.results({ range: "1–1 of 1", matching: `${memberSearchWords.quoted("brooks")}, ${memberSearchWords.levelFilter(3)}` })} ${memberSearchWords.clear}`,
  );
  await expect(members).toHaveText([/^Nia Brooks/]);
  await page.getByRole("link", { name: memberSearchWords.clear }).click();
  await expect(page.getByRole("status")).toHaveText(memberSearchWords.results({ range: "1–6 of 6", matching: "" }));
  await expect(page.getByLabel(memberSearchWords.name)).toHaveValue("");
  await expect(page.getByLabel(memberSearchWords.level, { exact: true })).toHaveValue("");
  const players = family.getByRole("listitem");
  await expect(players).toHaveCount(2);
  await expect(players).toContainText([`Alex Morgan · ${clubRatingsWords.level(3)} · Female`, `Sam Morgan · ${memberWords.unset}`]);
  // Behind the pencil, beside the Level a manager gives, the Ratings worked out from results, to read.
  await page.getByRole("button", { name: levelWords.open("Alex Morgan") }).click();
  const grading = page.getByRole("dialog", { name: levelWords.title("Alex Morgan") });
  await expect(grading.getByLabel(memberSearchWords.level, { exact: true })).toHaveValue("3");
  await expect(grading.getByRole("term")).toHaveText([levelWords.doubles, levelWords.singles]);
  await expect(grading.getByRole("definition")).toHaveText(["1,542", "1,488"]);
  await grading.getByRole("button", { name: closeWord }).click();
  await expect(grading).toBeHidden();
  await expect(page.getByRole("list", { name: memberWords.addresses }).getByRole("listitem")).toHaveCount(2);
  await expectButtonsApart(page, "a Club's members");
  await expectNoSidewaysScroll(page, "a Club's members");
  await expectNoSeriousA11yViolations(page);
});

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });

  test("four members show at once, and Tab goes along each one's row", async ({ page }, testInfo) => {
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto("/manage");
    await page.getByRole("link", { name: `6 ${manageWords.members}` }).click();
    await expect(page.getByRole("heading", { name: memberWords.title, level: 1 })).toBeVisible();

    for (const name of ["Alex Morgan", "Sam Morgan", "Chris Lee", "Ella Grant"]) {
      await expect(page.getByRole("button", { name: memberActionWords.removePlayer(name) })).toBeInViewport({ ratio: 1 });
    }

    const along = [
      page.getByRole("button", { name: memberActionWords.roleFor("chris.lee@example.com") }),
      page.getByRole("link", { name: guestWords.open("Chris Lee") }),
      page.getByRole("button", { name: levelWords.open("Chris Lee") }),
      page.getByRole("button", { name: memberActionWords.removePlayer("Chris Lee") }),
    ];
    await along[0].focus();
    let right = 0;
    for (const control of along) {
      await expect(control).toBeFocused();
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(right);
      right = box.x + box.width;
      await page.keyboard.press("Tab");
    }

    await along[0].click();
    const roles = page.getByRole("dialog", { name: memberActionWords.roleFor("Chris Lee") });
    await expect(roles).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(along[0]).toBeFocused();

    for (const width of [1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoSidewaysScroll(page, "a Club's members");
    }
    await expectNoSeriousA11yViolations(page);
  });
});

test.describe("more than one Club", () => {
  test("Manage opens at the Club opened last", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto("/manage");
    await page.getByRole("link", { name: HILLSIDE.name }).click();
    await expect(page.getByRole("heading", { name: HILLSIDE.name, level: 2 })).toBeVisible();
    // Nobody's asking: no list of them, and a number that opens nothing.
    await expect(page.getByRole("list", { name: manageWords.counts })).toContainText(`0 ${manageWords.asking}`);
    await expect(page.getByRole("link", { name: manageWords.asking })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: manageWords.asking })).toHaveCount(0);

    const nav = mainNav(page);
    await nav.getByRole("link", { name: navigationWords.home }).click();
    await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();
    await nav.getByRole("link", { name: navigationWords.manage }).click();
    await expect(page.getByRole("heading", { name: HILLSIDE.name, level: 2 })).toBeVisible();
    await expect(page.getByRole("link", { name: RIVERSIDE.name })).toBeVisible();
  });
});

test("Manage, as a Social manager, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_SOCIAL_MANAGER);
  await page.goto("/manage");

  // Nia runs Friday Mornings, and sees nothing of the Club's Leagues or members.
  await expect(page.getByRole("heading", { name: `${navigationWords.socials} (1)` })).toBeVisible();
  await expect(page.getByRole("link", { name: "Friday Mornings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Thursday Club Night" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: navigationWords.leagues })).toHaveCount(0);
  await expect(page.getByRole("link", { name: manageWords.members })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^Courts/ })).toHaveCount(0);
  await expectNoSidewaysScroll(page, "Manage, as a Social manager");
  await expectNoSeriousA11yViolations(page);
});

test("a new social, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_SOCIAL_MANAGER);
  await page.goto(`/manage/socials/new?club=${RIVERSIDE.id}`);

  await expect(page.getByRole("heading", { name: clubEventWords.newSocial, level: 1 })).toBeVisible();
  // Its courts, picked from the Club's: none yet. Court 6 can be, with a heads-up of the days it's closed.
  const courts = page.getByRole("group", { name: courtWords.title, exact: true });
  await expect(courts.getByRole("checkbox")).toHaveCount(6);
  await expect(courts.getByRole("checkbox", { name: `${courtName(3)} · Astro · ${courtWords.lights}`, exact: true })).not.toBeChecked();
  await expect(courts.getByRole("checkbox", { name: `${courtName(6)} · Astro`, exact: true })).toHaveAccessibleDescription(
    courtWords.closed("14–20 December"),
  );
  await expect(page.getByRole("button", { name: socialFormModeWords.create.save })).toBeVisible();
  await expectButtonsApart(page, "a new social");
  await expectNoSeriousA11yViolations(page);
});

test("a Social's page, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}`);

  await expect(page.getByRole("heading", { name: "Thursday Club Night", level: 1 })).toBeVisible();
  // Four weeks ahead, on one page: the open one first, then a cancelled one.
  const toCome = page.getByRole("list", { name: socialWords.future }).getByRole("listitem");
  await expect(toCome).toHaveCount(4);
  await expect(toCome.first()).toContainText("Thu 26 Nov 2026");
  await expect(toCome.first()).toContainText("Open");
  await expect(toCome.nth(1)).toContainText("Cancelled");
  await expect(toCome.last()).toContainText("Thu 17 Dec 2026");
  await expect(page.getByRole("navigation", { name: pagerWords.label("weeks to come") })).toHaveCount(0);
  await expect(page.getByRole("list", { name: socialWords.past }).getByRole("listitem").first()).toContainText("Thu 19 Nov 2026");
  // Jo runs it; a Club's manager could give it to Nia, the other Social manager.
  await expect(page.getByRole("list", { name: socialManagerWords.list("Thursday Club Night") })).toContainText("Jo Bennett");
  await expect(page.getByLabel(socialManagerWords.give)).toContainText("Nia Brooks (nia.brooks@example.com)");
  await expectButtonsApart(page, "a Social's page");
  await expectNoSidewaysScroll(page, "a Social's page");
  await expectNoSeriousA11yViolations(page);
});

test("a Social's weeks to come on its own day, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_FRIDAY_SOCIAL_ID}`);

  // Today's week, under way, and four more: five, on one page.
  const toCome = page.getByRole("list", { name: socialWords.future }).getByRole("listitem");
  await expect(toCome).toHaveCount(5);
  await expect(toCome.first()).toContainText("Fri 20 Nov 2026");
  await expect(toCome.first()).toContainText("Under way");
  await expect(toCome.last()).toContainText("Fri 18 Dec 2026");
  await expect(page.getByRole("heading", { name: "Weeks to come (5)" })).toBeVisible();
});

/** One list, in order, each marked "waiting" when it is. */
const listed = (page: Page): Locator => page.getByRole("list", { name: listPlannerWords.list }).getByRole("listitem");

/** Heard as the name, then its place. */
const onTheList = (page: Page, name: string): Locator =>
  page.getByRole("list", { name: listPlannerWords.list }).getByRole("button", { name: new RegExp(`^${name}, place \\d`) });

/** One court this week, so four play, two wait, with a Maybe. */
async function expectOpenWeek(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Thursday 26 November 2026", level: 1 })).toBeVisible();
  await expect(listed(page)).toHaveCount(6);
  await expect(listed(page).filter({ hasText: "waiting" })).toHaveText([/Ella Grant/, /Chris Lee/]);
  await expect(page.getByRole("list", { name: socialListWords.maybes }).getByRole("listitem")).toHaveCount(1);
}

test("an open week's list, from fixed data", PICTURED, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`);

  await expectOpenWeek(page);
  // The week on a line, and how it stands at a glance.
  await expect(page.getByText("Open · Court 3 · Full redraw")).toBeVisible();
  await expect(page.getByRole("list", { name: socialRunningWords.glance }).getByRole("listitem")).toHaveText([
    "Open",
    "1 court · 4 rounds",
    "4 in the draw",
    "2 waiting",
  ]);
  await expect(listed(page).nth(3)).toContainText("Pat Visitor");
  await expect(page.getByText("L4 · M · R1700", { exact: true })).toBeVisible();
  await expect(page.getByText("Just court 3 this week: the juniors have the rest.")).toBeVisible();
  // Its draw, round by round, a card a court: each name a toggle to swap, those not in it to give a place to.
  await expect(page.getByRole("heading", { name: "Round 1 · 19:00" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pat Visitor Guest, round 1, Court 3" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("list", { name: socialDrawWords.waiting }).getByRole("button")).toHaveText(["Ella Grant", "Chris Lee"]);
  await expect(page.getByRole("button", { name: socialDrawWords.remake })).toBeVisible();
  await expect(page.getByRole("button", { name: socialDrawWords.remove })).toBeVisible();
  await expect(page.getByText("· in the draw, on 1 doubles court", { exact: true })).toBeVisible();
  await expect(page.getByText(/^The draw follows the list/)).toBeVisible();
  await expectButtonsApart(page, "an open week's page");
  // Names have the row's space beside its buttons: no word is broken.
  await expectWordsWhole(listed(page).locator("span.block"));
  await expectNoSidewaysScroll(page, "an open week's page");
  await expectNoSeriousA11yViolations(page);

  // "Change ⋯" shows the week's settings and what can change, under its line.
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("link", { name: socialRunningWords.edit })).toBeVisible();
  await expect(page.getByRole("button", { name: socialRunningWords.cancel })).toBeVisible();
  await expect(page.getByText(`${courtName(3)} · Astro · ${courtWords.lights}`, { exact: true })).toBeVisible();
  // Each name has its own Take off; a name tapped is picked, and the bar pinned above the nav says where to tap next.
  await expect(page.getByRole("button", { name: listPlannerWords.takeOff("Ella Grant"), exact: true })).toBeVisible();
  await onTheList(page, "Ella Grant").click();
  await expect(onTheList(page, "Ella Grant")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: pickWords.cancel, exact: true })).toBeVisible();
  await expectButtonsApart(page, "an open week's page, with its week open and a name picked");
  await expectNoSeriousA11yViolations(page);

  // One button adds a member not In yet, or a guest, in a sheet.
  await page.getByRole("button", { name: listAddWords.trigger }).click();
  const adding = page.getByRole("dialog", { name: listAddWords.title });
  await expect(adding.getByLabel(listAddWords.member)).toContainText("Sam Morgan (alex.morgan@example.com)");
  await expect(adding.getByRole("button", { name: listAddWords.submitGuest })).toBeVisible();
  await expectButtonsApart(page, "the sheet to add to a week's list");
  await expectNoSeriousA11yViolations(page);
  await adding.getByRole("button", { name: closeWord }).click();
  await expect(adding).toBeHidden();
  // Let go and closed again, so the snapshot shows the page at rest.
  await page.getByRole("button", { name: pickWords.cancel, exact: true }).click();
  await expect(onTheList(page, "Ella Grant")).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("link", { name: socialRunningWords.edit })).toBeHidden();
});

test("an open week, after a move the list changed under, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}?notice=list.list-changed`);

  // Not the router's own announcer, which is an alert too.
  await expect(page.getByRole("alert").filter({ hasText: listNotices.words.refused["list-changed"].description })).toBeVisible();
  await expectOpenWeek(page);
});

test("a week under way, as its Social manager, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_SOCIAL_MANAGER);
  // As it comes back when its manager tapped "Make the draw again" on a page from before the start.
  await page.goto(`/manage/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}?notice=draw.session-started`);

  await expect(page.getByRole("heading", { name: "Friday 20 November 2026", level: 1 })).toBeVisible();
  // Not the router's own announcer, which is an alert too.
  await expect(page.getByRole("alert").filter({ hasText: drawNotices.words.refused["session-started"].title })).toContainText(
    drawNotices.words.refused["session-started"].description,
  );
  await expect(page.getByText(weekNow("Started", false, true))).toBeVisible();
  // Its settings stay once it's started: "Details", not "Change".
  await expect(page.getByRole("button", { name: "Details" })).toBeVisible();
  // For women: Sam's gender isn't set, which its managers see.
  await expect(listed(page).nth(3)).toContainText(listRowWords.genderUnset);
  // Its managers change the list on the night too, until the week ends: a late arrival, or someone who can't stay.
  await expect(page.getByRole("button", { name: listAddWords.trigger })).toBeVisible();
  // The river by level: its names swap on the night, but it isn't made again. Round 1's score is in, on its court's
  // card, so round 2 came from it; each card takes its score, and a game can be added.
  await expect(page.getByText("Up and down the river, by level · round 2 of 6 · 1 doubles court")).toBeVisible();
  await expect(page.getByText(socialScoreWords.river)).toBeVisible();
  await expect(page.getByRole("button", { name: "Alex Morgan, round 1, Court 1" })).toBeVisible();
  await expect(page.getByRole("list", { name: socialDrawWords.courts(1) })).toContainText("6–4");
  await expect(page.getByText(socialDrawWords.scored)).toBeVisible();
  await expect(page.getByRole("button", { name: "Change, round 1, Court 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Score, round 2, Court 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: addGameWords.title, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: socialDrawWords.remake })).toHaveCount(0);
  await expectButtonsApart(page, "a week under way, with its draw");
  await expectNoSidewaysScroll(page, "a week under way, with its draw");
  await expectNoSeriousA11yViolations(page);

  // On the night, its managers still sort the list and take anyone off.
  await expect(onTheList(page, "Alex Morgan")).toBeVisible();
  await expect(page.getByRole("button", { name: listPlannerWords.takeOff("Alex Morgan"), exact: true })).toBeVisible();
});

test("a week whose draw has a place empty, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_EMPTY_PLACE_WEEK}`);

  // Drawn for eight on two courts; Sam went Maybe with nobody waiting. The place is empty, and highlighted.
  await expect(page.getByRole("heading", { name: "Thursday 10 December 2026", level: 1 })).toBeVisible();
  await expect(page.getByText(emptyPlaces({ empty: 1, reader: "manager", someoneWaiting: false }))).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: socialDrawWords.place({ name: socialDrawWords.emptyHint(drawFillWords.nobody), round: 1, court: courtName(4) }),
    }),
  ).toBeVisible();
  await expect(page.getByRole("list", { name: socialRunningWords.glance })).toContainText("1 empty");
  await expect(page.getByRole("list", { name: socialDrawWords.waiting })).toHaveCount(0);
  // The list's line is the draw's: all seven play, though the courts' cut would fill one court.
  await expect(page.getByText("7 playing")).toBeVisible();
  await expect(page.getByText("· in the draw, on 2 doubles courts, a place empty")).toBeVisible();
  await expect(listed(page).filter({ hasText: "waiting" })).toHaveCount(0);
  await expectButtonsApart(page, "a week whose draw has a place empty");
  await expectNoSidewaysScroll(page, "a week whose draw has a place empty");
  await expectNoSeriousA11yViolations(page);
});

test("a week whose draw is out of date, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OUT_OF_DATE_WEEK}`);

  // Drawn on courts 3 and 6, with a singles court, then court 6 dropped from it: it says why, and who'd wait.
  await expect(page.getByRole("heading", { name: "Thursday 17 December 2026", level: 1 })).toBeVisible();
  await expect(page.getByText("Open · Court 3 · Full redraw")).toBeVisible();
  await expect(page.getByText(socialDrawWords.stale, { exact: true })).toBeVisible();
  await expect(page.getByText("It's on 1 doubles court and a singles court, and the list fills 1 doubles court now.")).toBeVisible();
  await expect(page.getByText("Made again, Ella Grant and Chris Lee would wait.")).toBeVisible();
  // The singles court was court 6's: it has no court now.
  await expect(page.getByText("No court now · singles").first()).toBeVisible();
  await expect(page.getByRole("button", { name: socialDrawWords.remake })).toBeVisible();
  // The list's line is still the draw's until it's made again: Ella and Chris play.
  await expect(page.getByText("6 playing")).toBeVisible();
  await expect(page.getByText("· in the draw, on 1 doubles court and a singles court")).toBeVisible();
  await expectButtonsApart(page, "a week whose draw is out of date");
  await expectNoSidewaysScroll(page, "a week whose draw is out of date");
  await expectNoSeriousA11yViolations(page);
});

test("changing a week, with a court closed that day, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OUT_OF_DATE_WEEK}/edit`);

  await expect(page.getByRole("heading", { name: "Change Thursday 17 December 2026", level: 1 })).toBeVisible();
  // Court 3 alone. Court 6 is closed that day: it says so beside it, and picked, it's played on, with a heads-up.
  const courts = page.getByRole("group", { name: courtWords.title, exact: true });
  await expect(courts.getByRole("list", { name: courtWords.picker.picked }).getByRole("listitem")).toHaveCount(1);
  const six = courts.getByRole("checkbox", { name: `${courtName(6)} · Astro`, exact: true });
  await expect(six).toHaveAccessibleDescription(courtWords.closed("14–20 December"));
  await six.check();
  await expect(courts.getByText(courtWords.picker.closedPicked)).toBeVisible();
  await expect(courts.getByRole("button", { name: courtWords.up(6) })).toBeEnabled();
  await expectButtonsApart(page, "changing a week, with a court closed that day");
  await expectNoSidewaysScroll(page, "changing a week, with a court closed that day");
  await expectNoSeriousA11yViolations(page);
});

test("a cancelled week, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_CANCELLED_WEEK}`);

  await expect(page.getByRole("heading", { name: "Thursday 3 December 2026", level: 1 })).toBeVisible();
  await expect(page.getByText("Off for the club's Christmas party.")).toBeVisible();
  await expect(page.getByText(socialListWords.yet)).toBeVisible();
  await expectButtonsApart(page, "a cancelled week's page");
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("button", { name: socialRunningWords.restore })).toBeVisible();
  await expectButtonsApart(page, "a cancelled week's page, with its week open");
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("button", { name: socialRunningWords.restore })).toBeHidden();
});

test("a League's Manager page, from fixed data", PICTURED, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/leagues/${FIXTURE_LEAGUE_ID}`);

  await expect(page.getByRole("heading", { name: "Winter Singles", level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: leagueManagerWords.inLeague }).getByRole("listitem")).toHaveCount(2);
  await expectButtonsApart(page, "a League's Manager page");
  await expectNoSeriousA11yViolations(page);
});

test("a doubles League's Manager page, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/leagues/${FIXTURE_DOUBLES_LEAGUE_ID}`);

  await expect(page.getByRole("heading", { name: "Spring Doubles", level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: leagueManagerWords.roster }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("list", { name: leagueManagerWords.singles }).getByRole("listitem")).toHaveCount(2);
  // A pair asking together, both women in mixed doubles: a warning, not a refusal.
  await expect(
    page.getByRole("button", {
      name: leagueManagerWords.approve(leagueManagerWords.pair({ player: "Nia Brooks", partner: "Ella Grant" })),
    }),
  ).toBeVisible();
  await expect(page.getByText(leagueManagerWords.mixed)).toBeVisible();
  await expectButtonsApart(page, "a doubles League's Manager page");
  await expectNoSeriousA11yViolations(page);
});

test("starting a League, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/leagues/${FIXTURE_LEAGUE_ID}/start`);

  await expect(page.getByRole("heading", { name: leagueStartWords.heading("Winter Singles"), level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Division 1" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText(/1 join request is still waiting\./)).toBeVisible();
  // Both Ratings are the same, so the proposal is the order they joined, and the screen says so.
  await expect(page.getByText(/Proposed in the order players joined, in Divisions of about 4\./)).toBeVisible();
  await expectButtonsApart(page, "the Start page");
  // Names have the row's space: no word is broken, and Leave out is a full tap target's height, but narrow.
  await expectWordsWhole(page.getByRole("list", { name: "Division 1" }).getByRole("listitem").locator("p"));
  const leaveOut = (await page.getByRole("button", { name: leagueStartWords.leave }).first().boundingBox())!;
  expect(leaveOut.height).toBe(44);
  expect(leaveOut.width).toBeLessThanOrEqual(64);
  await expectNoSeriousA11yViolations(page);
});

test("an ended League's Manager page, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/manage/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);

  await expect(page.getByRole("heading", { name: "Autumn Singles", level: 1 })).toBeVisible();
  await expect(page.getByText(leagueManagerWords.endedBadge, { exact: true })).toBeVisible();
  await expect(page.getByText("Stage 1 ran 1 Oct 2026 – 31 Oct 2026.")).toBeVisible();
  // Its one Stage has closed: nothing left to settle, and nobody to move.
  await expect(page.getByRole("region", { name: leagueManagerWords.todo })).toContainText(leagueManagerWords.ended);
  await expect(page.getByRole("region", { name: leagueManagerWords.moveTeam })).toHaveCount(0);
  // Nothing left to play: no subs to allow or stop.
  await expect(page.getByRole("heading", { name: leagueManagerWords.subs, exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: leagueManagerWords.start })).toHaveCount(0);
  const players = page.getByRole("list", { name: leagueManagerWords.inLeague });
  await expect(players.getByRole("listitem").filter({ hasText: "Chris Lee" })).toContainText("Division 1");
  // On the ladder, leaving is a Withdrawal: only Sam, left out, can be removed.
  await expect(players.getByRole("button", { name: /^Remove/ })).toHaveCount(1);
  await expect(players.getByRole("listitem").filter({ hasText: "Sam Morgan" })).toContainText(leagueWords.missing);
  await expectButtonsApart(page, "an ended League's Manager page");
  await expectNoSeriousA11yViolations(page);
});

test("an ended League's ladder, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);
  await page.goto(`/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);

  await expect(page.getByRole("heading", { name: "Autumn Singles", level: 1 })).toBeVisible();
  const division = page.getByRole("region", { name: leagueWords.division(1) });
  // Chris and Jo both won once; Chris by more games. One Division, so nobody moves.
  const standings = division
    .getByRole("table", { name: standingsWords.caption(1) })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(standings).toHaveText([/^1Chris Lee110\+2stays$/, /^2Jo Bennett211-1stays$/, /^3Alex Morgan101-1stays$/]);
  await expect(division.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem")).toHaveText([
    /Jo Bennett v Alex Morgan/,
    /Jo Bennett v Chris Lee/,
    /Alex Morgan v Chris Lee/,
  ]);
  // Each Game is a row to tap: 44px, on one line too.
  for (const row of await division
    .getByRole("list", { name: gameListWords.divisionGames(1) })
    .getByRole("listitem")
    .all()) {
    expect((await row.boundingBox())!.height, await row.innerText()).toBeGreaterThanOrEqual(44);
  }
  await expectNoSeriousA11yViolations(page);
});

test("a Game's Match screen, from fixed data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_MANAGER);

  // On the ladder: a tiebreak set, a retirement, and a Game not played.
  await page.goto(`/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);
  await expect(page.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem")).toHaveText([
    /Jo Bennett v Alex Morgan.*6–5\(4\)$/,
    new RegExp(`Jo Bennett v Chris Lee${gameStatusWords.retirement}2–4$`),
    new RegExp(`Alex Morgan v Chris Lee.*${gameStatusWords.void}`),
  ]);

  await page.goto(`/games/${FIXTURE_GAME_IDS.retirement}`);
  await expect(page.getByRole("heading", { name: "Jo Bennett v Chris Lee", level: 1 })).toBeVisible();
  const score = page.getByRole("region", { name: resultWords.score.title });
  await expect(score).toContainText(gameStatusWords.retirement);
  await expect(score).toContainText(
    `Chris Lee ${resultWords.score.wonEarly} · ${resultWords.score.playedOn("12 Oct 2026")} · ${resultWords.score.enteredBy("Jo Bennett")}`,
  );

  // Marked not played before October closed: it doesn't count, and can't be undone now.
  await page.goto(`/games/${FIXTURE_GAME_IDS.notPlayed}`);
  await expect(page.getByRole("region", { name: resultWords.notPlayed.title })).toContainText(resultWords.notPlayed.hint);
  await expect(page.getByRole("button", { name: resultWords.notPlayed.undo })).toHaveCount(0);

  // Entered, then corrected; the Manager can override it after the close.
  await page.goto(`/games/${FIXTURE_GAME_IDS.played}`);
  const rows = page
    .getByRole("region", { name: resultWords.score.title })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
  await expect(rows).toHaveText([/Jo Bennett.*6/, /Alex Morgan.*5\(4\)/]);
  await expect(page.getByRole("list", { name: scoreHistoryWords.label }).getByRole("listitem")).toHaveText([
    new RegExp(
      `Jo Bennett ${scoreHistoryWords.did.Corrected} · 9 Oct, 08:15.*5–6\\(4\\) · ${scoreHistoryWords.won("Alex Morgan")}.*6–5\\(4\\) · ${scoreHistoryWords.won("Jo Bennett")}`,
    ),
    new RegExp(`Alex Morgan ${scoreHistoryWords.did.Entered} · 8 Oct, 20:40`),
  ]);
  await expect(page.getByRole("region", { name: resultWords.score.title })).toContainText(resultWords.score.overrideAfterClose("Stage 1"));
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: resultWords.score.override }).click();
  await expect(page.getByRole("heading", { name: scorePageWords.heading.override, level: 1 })).toBeVisible();
  await expect(page.getByLabel(scoreFormWords.soFar)).toHaveText("6–5(4)");
  // Nothing to save until something changes.
  await expect(page.getByRole("status")).toHaveText(scoreFormWords.verdict.unchanged.override);
  await expect(page.getByRole("button", { name: scoreFormWords.save.override })).toBeDisabled();
});

test("Admin, from fixed data", PICTURED, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
  await logIn(page, testInfo, FIXTURE_ADMIN);
  await page.goto("/admin");

  await expect(page.getByRole("heading", { name: adminWords.title, level: 1 })).toBeVisible();
  // Who hasn't signed in yet, then who manages. The members come when asked for.
  await expect(page.getByText("1–3 of 3.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Chris Lee" })).toContainText(adminWords.unsigned);
  await expect(page.getByText("Priya Shah", { exact: true })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("link", { name: adminWords.show }).click();
  await expect(page.getByText("1–11 of 11.")).toBeVisible();
  await expect(page.getByText("Priya Shah", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: adminWords.hide }).click();
  await expect(page.getByText("1–3 of 3.")).toBeVisible();
});

/**
 * The same fixed world on a desktop screen, where the nav is a top bar and the pages lay out in columns. Not sent to
 * Chromatic for now, which is kept to a phone to save snapshots.
 */
test.describe("on a desktop screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("a Club's page, from fixed data, on a desktop", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto("/manage");

    await expect(page.getByRole("heading", { name: navigationWords.manage, level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: manageWords.approve("Priya Shah") })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("an open week's list, from fixed data, on a desktop", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto(`/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`);

    await expectOpenWeek(page);
    await expectNoSeriousA11yViolations(page);
  });

  test("an ended League's Manager page, from fixed data, on a desktop", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto(`/manage/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);

    await expect(page.getByRole("heading", { name: "Autumn Singles", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: leagueManagerWords.todo })).toContainText(leagueManagerWords.ended);
    await expectNoSeriousA11yViolations(page);
  });

  test("an ended League's ladder, from fixed data, on a desktop", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
    await logIn(page, testInfo, FIXTURE_MANAGER);
    await page.goto(`/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);

    await expect(page.getByRole("table", { name: standingsWords.caption(1) })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Admin, from fixed data, on a desktop", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
    await logIn(page, testInfo, FIXTURE_ADMIN);
    await page.goto("/admin?all=1");

    await expect(page.getByText("1–11 of 11.")).toBeVisible();
    // Every name starts at the same place, whatever badges and icons its row holds.
    const names = await page.getByText(new RegExp(`^(Chris Lee|Priya Shah|${adminWords.noPlayer})$`)).all();
    expect(names.length).toBeGreaterThan(3);
    const lefts = await Promise.all(names.map(async (name) => Math.round((await name.boundingBox())!.x)));
    expect(new Set(lefts).size).toBe(1);
    await expectNoSeriousA11yViolations(page);
  });
});
