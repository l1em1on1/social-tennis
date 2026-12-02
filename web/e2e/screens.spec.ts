// Chromatic's test captures a DOM snapshot at the end of every test (mock project only;
// see playwright.config.ts), through e2e/support/chromatic.ts. Otherwise identical to
// @playwright/test.
import { expect, test } from "./support/chromatic";
import type { Page, TestInfo } from "@playwright/test";
import {
  FIXTURE_ADMIN,
  FIXTURE_FOURSOMES_GAME_IDS,
  FIXTURE_FOURSOMES_LEAGUE_ID,
  FIXTURE_GAME_IDS,
  FIXTURE_HELD_UP_LEAGUE_ID,
  FIXTURE_JOIN_CODE,
  FIXTURE_LEAGUE_MANAGER,
  FIXTURE_MANAGER,
  FIXTURE_MEMBER,
  FIXTURE_MEMBER_PLAYER_ID,
  FIXTURE_NEWCOMER,
  FIXTURE_OUTSIDER,
  FIXTURE_RUNNING_GAME_IDS,
  FIXTURE_RUNNING_LEAGUE_ID,
  FIXTURE_STARTED_LEAGUE_ID,
  FIXTURE_TODAY,
  FIXTURE_WAITING,
  RIVERSIDE,
} from "../mock-api/fixture";
import { logIn } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

/**
 * The app's screens, from the mock API's fixed world (#234): one snapshot per
 * screen and state, each as the person who sees it. Nothing here changes
 * anything, so each runs alone and looks the same every time. What the
 * screens do is tested against the real API, by the other specs.
 * The Manager's and Admin's pages are in manager-pages.spec.ts.
 */
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
});

const h1 = (page: Page, name: string | RegExp) => page.getByRole("heading", { name, level: 1 });

async function as(page: Page, testInfo: TestInfo, email: string, path: string) {
  await logIn(page, testInfo, email);
  if (path !== "/") await page.goto(path);
}

test.describe("signed out", () => {
  test("the login page", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("the login page once a link is sent", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill("alex.morgan@example.com");
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  });

  test("the page an emailed sign-in link opens", async ({ page }) => {
    await page.goto(`/auth/verify?token=${encodeURIComponent(FIXTURE_MEMBER)}`);
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  });

  test("the privacy notice", async ({ page }) => {
    await page.goto("/privacy");
    await expect(h1(page, "Privacy notice")).toBeVisible();
  });

  test("a Club's join link, signed out", async ({ page }) => {
    await page.goto(`/join/${FIXTURE_JOIN_CODE}`);
    await expect(page.getByText("Sign in first, then you can ask to join the club.")).toBeVisible();
  });
});

test("a join link that doesn't work", async ({ page }, testInfo) => {
  await as(page, testInfo, FIXTURE_OUTSIDER, "/join/NoSuchCodeAnyWhere123");
  await expect(page.getByRole("heading", { name: "This link doesn't work any more" })).toBeVisible();
});

test.describe("someone new", () => {
  test("Home on a first sign-in, asking for a name", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_NEWCOMER, "/");
    await expect(page.getByRole("heading", { name: "Welcome! What's your name?" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Profiles before there is a Player", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_NEWCOMER, "/profiles");
    await expect(h1(page, "Profiles")).toBeVisible();
  });

  test("Home for a Player in no Club", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_OUTSIDER, "/");
    await expect(page.getByRole("heading", { name: "Join your club" })).toBeVisible();
  });

  test("a Club's join link, for a Player in no Club", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_OUTSIDER, `/join/${FIXTURE_JOIN_CODE}`);
    await expect(page.getByRole("button", { name: `Ask to join ${RIVERSIDE.name}` })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Home while a request to join waits", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_WAITING, "/");
    await expect(page.getByRole("heading", { name: "Waiting to join" })).toBeVisible();
  });
});

test.describe("a member, with a child on the same login", () => {
  test("Home with games to score", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    await expect(page.getByRole("list", { name: "Your games in Summer Ladder" })).toBeVisible();
    // Standing in as a sub (#11), for Nia in a Division Alex doesn't play in: Alex's to score.
    const standingIn = page.getByRole("region", { name: "Standing in" });
    await expect(standingIn.getByRole("listitem")).toContainText("For Nia Brooks: v Ella Grant");
    await expect(standingIn.getByRole("link", { name: "Enter score" })).toHaveAttribute(
      "href",
      `/games/${FIXTURE_RUNNING_GAME_IDS.ellaNia}/score`,
    );
    await expectNoSeriousA11yViolations(page);
  });

  test("the Leagues page: Leagues joined, and one to join with a partner", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/leagues");
    await expect(page.getByRole("region", { name: "You can join" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a ladder, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`);
    await expect(page.getByRole("status")).toContainText("You're in Division 2");
    await expectNoSeriousA11yViolations(page);
  });

  test("a Foursomes ladder, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_FOURSOMES_LEAGUE_ID}`);
    await expect(page.getByRole("status")).toContainText("You play 3 games with and against Jo Bennett, Nia Brooks and Ella Grant");
    // Ranked by games banked; Alex's own Games name Alex and the partner first (#14).
    const standings = page
      .getByRole("table", { name: "Division 1 standings" })
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader") });
    await expect(standings).toHaveText([
      /^1Nia Brooks218stays$/,
      /^2Alex Morgan215stays$/,
      /^3Jo Bennett214stays$/,
      /^4Ella Grant211stays$/,
    ]);
    await expect(page.getByRole("list", { name: "Division 1 Games" }).getByRole("listitem")).toHaveText([
      // Each score from Alex's pair's side: lost 6–9, then won 9–5.
      /^Alex Morgan & Ella Grant v Jo Bennett & Nia Brooks6–9/,
      /^Alex Morgan & Nia Brooks v Jo Bennett & Ella Grant9–5/,
      /^Alex Morgan & Jo Bennett v Nia Brooks & Ella Grant/,
    ]);
    await expectNoSeriousA11yViolations(page);
  });

  test("a Foursomes Game, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_FOURSOMES_GAME_IDS.joAlex}`);
    await expect(h1(page, "Jo Bennett & Alex Morgan v Nia Brooks & Ella Grant")).toBeVisible();
    await expect(page.getByRole("link", { name: "Enter score" })).toBeVisible();
  });

  test("a ladder whose League has ended, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);
    await expect(page.getByRole("note")).toContainText("the league's over");
  });

  test("a Game with no score, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}`);
    await expect(page.getByRole("link", { name: "Enter score" })).toBeVisible();
    // Arranged (#9): the agreed Date and Court, and the days that suit both.
    const when = page.getByRole("region", { name: "When to play" });
    await expect(when.getByRole("note")).toHaveText("Agreed for Thu 19 Nov, 18:30 · 6 - astro, set by Chris Lee");
    await expect(when.getByRole("list", { name: "Days that suit everyone" }).getByRole("listitem")).toHaveText([
      "Tue 24 Nov, 18:30–22:00",
      "Fri 27 Nov, any time",
    ]);
    // Can't make it (#11): a club member can play it for Alex.
    await expect(page.getByRole("region", { name: "Subs" }).getByRole("combobox", { name: "Who's playing for you?" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game the Player stands in for, as the sub", async ({ page }, testInfo) => {
    // Alex plays for Nia (#11): shown as a sub, Alex enters its score, and the way back is Home, not the ladder.
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.ellaNia}`);
    await expect(h1(page, "Alex Morgan v Ella Grant")).toBeVisible();
    await expect(page.getByRole("list", { name: "Subs", exact: true })).toHaveText("Sub Alex Morgan, sub for Nia Brooks");
    await expect(page.getByRole("link", { name: "Enter score" })).toBeVisible();
    // Not Alex's own Team's Game: nobody to name a sub for.
    await expect(page.getByRole("region", { name: "Subs" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game whose new Date was refused, as a Player in it", async ({ page }, testInfo) => {
    // Where arranging sends a Date that isn't a day, or one the API refuses (#9).
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}?refused=arrange-invalid`);
    await expect(page.getByRole("status").filter({ hasText: "Pick a day from the Stage's start to the league's end" })).toBeVisible();
  });

  test("entering the score of an arranged Game, as a Player in it", async ({ page }, testInfo) => {
    // Agreed for 19 Nov, which has come (today is 20 Nov): "Date played" starts there.
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}/score`);
    await expect(page.getByLabel("Date played")).toHaveValue("2026-11-19");
  });

  test("Your availability, as a Player in the League", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_RUNNING_LEAGUE_ID}/availability`);
    await expect(h1(page, "Your availability")).toBeVisible();
    await expect(page.getByText("Mon–Fri 18:00–22:00 · Sat–Sun any time")).toBeVisible();
    // From today, 20 November, the first day shown: the days Alex picked, each with its time.
    await expect(page.getByRole("checkbox").first()).toHaveAccessibleName("Friday 20 November");
    await expect(page.getByRole("checkbox", { name: "Thursday 19 November" })).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: "Tuesday 24 November" })).toBeChecked();
    await expect(page.getByRole("list", { name: "Your days" }).getByRole("listitem")).toHaveText([
      /^Tue 24 Nov · 18:00–22:00 usual/,
      /^Thu 26 Nov · 10:00–12:00 changed/,
      /^Fri 27 Nov · any time changed/,
      /^Sat 28 Nov · any time usual/,
    ]);
    await expectNoSeriousA11yViolations(page);
  });

  test("Your usual week, as a Player", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/profiles/${FIXTURE_MEMBER_PLAYER_ID}/default-times`);
    await expect(h1(page, "Your usual week")).toBeVisible();
    await expect(page.getByLabel("Monday, from")).toHaveValue("18:00");
    await expect(page.getByLabel("Saturday, from")).not.toBeVisible();
    // The choice is one row of buttons, side by side, under the app's content security policy (no inline styles).
    const monday = page.getByRole("group", { name: "Monday" });
    const [anyTime, window] = await Promise.all([monday.getByText("Any time").boundingBox(), monday.getByText("From – to").boundingBox()]);
    expect(window!.y).toBe(anyTime!.y);
    expect(window!.x).toBeGreaterThan(anyTime!.x);
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game two others play, as a Player in the League", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.joElla}`);
    await expect(h1(page, "Jo Bennett v Ella Grant")).toBeVisible();
    await expect(page.getByRole("link", { name: "Enter score" })).toHaveCount(0);
  });

  test("entering a score", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}/score`);
    const more = page.getByRole("group", { name: "Set, Alex Morgan" }).getByRole("button", { name: "One more" });
    for (let games = 0; games < 6; games++) await more.click();
    await expect(page.getByLabel("Score so far")).toHaveText("0–6");
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game whose Stage has closed, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_GAME_IDS.played}`);
    await expect(page.getByRole("note")).toContainText("can't be changed any more");
  });

  test("Profiles with two Players on one login", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/profiles");
    await expect(page.getByRole("button", { name: "Edit Sam Morgan" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("the Play as sheet", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/profiles");
    await page.getByRole("button", { name: /switch player/ }).click();
    await expect(page.getByRole("dialog", { name: "Play as" })).toBeVisible();
  });

  test("the Leagues page for the child, with a request waiting", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/profiles");
    await page.getByRole("button", { name: /switch player/ }).click();
    await page.getByRole("dialog", { name: "Play as" }).getByRole("button", { name: "Sam Morgan" }).click();
    await expect(page.getByTestId("acting-player")).toHaveText("Sam Morgan");
    await page.goto("/leagues");
    await expect(page.getByText("Request sent")).toBeVisible();
  });

  test("Manage, which a Player can't open", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/manage");
    await expect(h1(page, /not found|isn't here/i)).toBeVisible();
  });
});

test.describe("a League manager who plays too", () => {
  test("Home with a Stage held up", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, "/");
    await expect(page.getByRole("region", { name: "Spring Ladder: Stage held up" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Manage, as a League manager", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, "/manage");
    await expect(page.getByRole("link", { name: "Summer Ladder" })).toBeVisible();
  });

  test("a new League", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/manage/leagues/new?club=${RIVERSIDE.id}`);
    await expect(page.getByRole("button", { name: "Create League" })).toBeVisible();
    // Subs are allowed unless the Manager unticks it (#11).
    await expect(page.getByRole("checkbox", { name: /Subs allowed/ })).toBeChecked();
    // It starts today where the Club is, as the API says: the fixture's day, so the snapshot doesn't move with the clock.
    await expect(page.getByLabel("Starts")).toHaveValue(FIXTURE_TODAY);
    await expectNoSeriousA11yViolations(page);
  });

  test("a running League's page, as the League manager who runs it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`);
    await expect(page.getByRole("list", { name: "Games with no score" })).toBeVisible();
    // Subs (#11): allowed, and the Manager can turn them off.
    await expect(page.getByRole("button", { name: "Turn subs off" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game with no score, as the League manager", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/games/${FIXTURE_RUNNING_GAME_IDS.ellaNia}`);
    await expect(page.getByRole("button", { name: "Mark not played (manager)" })).toBeVisible();
    // Alex stands in for Nia (#11): the manager can take Alex out, or name a sub for either side.
    const subs = page.getByRole("region", { name: "Subs" });
    await expect(subs.getByRole("button", { name: "Take out Alex Morgan, sub for Nia Brooks" })).toBeVisible();
    await expect(subs.getByRole("group", { name: "Who can't play?" }).getByRole("radio")).toHaveCount(2);
    await expectNoSeriousA11yViolations(page);
  });

  test("a ladder held up, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}`);
    await expect(page.getByRole("region", { name: "Stage held up" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Your availability in a ladder held up, as a Player in it", async ({ page }, testInfo) => {
    // Past its deadline but open (#10), its Games are late: the days run for the next week only (owner, 2026-11-29).
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}/availability`);
    await expect(page.getByText("Which days could you play?")).toBeVisible();
    const days = page.getByRole("checkbox");
    await expect(days).toHaveCount(7);
    await expect(days.first()).toHaveAccessibleName("Friday 20 November");
    await expect(days.last()).toHaveAccessibleName("Thursday 26 November");
    await expectNoSeriousA11yViolations(page);
  });
});

test.describe("a Club's manager", () => {
  test("a held-up League's page", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}`);
    await expect(page.getByRole("list", { name: "Ties that decide who moves" })).toBeVisible();
  });

  test("closing a Stage: a tie to order, and a Team waiting for a place", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}/close`);
    await expect(page.getByRole("button", { name: "Move Ella Grant up" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("closing a Stage with games still to settle", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}/close`);
    await expect(page.getByRole("region", { name: "Settle these first" })).toBeVisible();
  });
});

test.describe("an Admin", () => {
  test("Admin, searched for one name", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_ADMIN, "/admin?q=morgan");
    await expect(page.getByText(/matching “morgan”/)).toBeVisible();
  });

  test("Admin, one Club's Users", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_ADMIN, `/admin?club=${RIVERSIDE.id}`);
    await expect(page.getByLabel("Club", { exact: true })).toHaveValue(RIVERSIDE.id);
  });
});

/** The wide layouts (#225): Chromatic snapshots each test at its own viewport. */
test.describe("on a desktop screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("Home with games to score, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    await expect(page.getByRole("list", { name: "Your games in Summer Ladder" })).toBeVisible();
  });

  test("the Leagues page, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/leagues");
    await expect(page.getByRole("region", { name: "You can join" })).toBeVisible();
  });

  test("a running League's page, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`);
    await expect(page.getByRole("list", { name: "Games with no score" })).toBeVisible();
  });

  test("closing a Stage, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}/close`);
    await expect(page.getByRole("button", { name: "Move Ella Grant up" })).toBeVisible();
  });
});
