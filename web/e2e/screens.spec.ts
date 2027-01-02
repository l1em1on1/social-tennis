import { closeWord, stepperWords } from "@/words/controls";
import { socialListWords } from "@/words/social-list";
import { socialScoreNotices } from "@/words/social-score-notices";
import { weekNow } from "@/words/social-running";
import { addGameWords, socialScoreWords } from "@/words/social-scores";
import { socialWeekWords } from "@/words/social-week";
import { courtName, courtWords } from "@/words/courts";
import { homeWords } from "@/words/home";
import { leagueManagerWords } from "@/words/league-management";
import { leagueSetupWords } from "@/words/league-setup";
import { leagueStartWords } from "@/words/league-start";
import { pageErrorWords } from "@/words/page-errors";
import { uploadWords } from "@/words/past-upload";
import { signInWords } from "@/words/sign-in";
import { stageCloseWords } from "@/words/stage-close";
import { clubEventWords } from "@/words/club-events";
import { socialWords, socialSettingsWords, nextSocialWords } from "@/words/socials";
import { navigationWords, switcherWords } from "@/words/navigation";
import { mainNav, adminLinks } from "./support/nav";
import { gameListWords } from "@/words/game-lists";
import { expect, PICTURED, test } from "./support/chromatic";
import { clubStatsWords } from "../src/words/club-stats";
import { socialDrawWords, emptyPlaces } from "@/words/social-draw";
import { socialReplyWords } from "@/words/social-replies";
import { socialStatsWords, weekStatsWords } from "../src/words/social-week-stats";
import { weekShareWords } from "../src/words/social-week-share";
import type { Page, TestInfo, Locator } from "@playwright/test";
import { leagueWords } from "@/words/leagues";
import { availabilityWords } from "@/words/availability";
import { standingsWords } from "@/words/standings";
import { ladderWords } from "@/words/ladder";
import {
  FIXTURE_ADMIN,
  FIXTURE_CHALLENGE_IDS,
  FIXTURE_UNANSWERED,
  FIXTURE_PAST_CANCELLED_WEEK,
  FIXTURE_CHILD_PLAYER_ID,
  FIXTURE_DOUBLES_LEAGUE_ID,
  FIXTURE_EMPTY_PLACE_WEEK,
  FIXTURE_ENDED_SOCIAL_ID,
  FIXTURE_FOURSOMES_GAME_IDS,
  FIXTURE_FOURSOMES_LEAGUE_ID,
  FIXTURE_FRIDAY_OPEN_WEEK,
  FIXTURE_FRIDAY_PLAYED_WEEK,
  FIXTURE_FRIDAY_SOCIAL_ID,
  FIXTURE_GAME_IDS,
  FIXTURE_HELD_UP_LEAGUE_ID,
  FIXTURE_JOIN_CODE,
  FIXTURE_LEAGUE_MANAGER,
  FIXTURE_MANAGER,
  FIXTURE_MEMBER,
  FIXTURE_MEMBER_PLAYER_ID,
  FIXTURE_NEWCOMER,
  FIXTURE_OPEN_DOUBLES_LEAGUE_ID,
  FIXTURE_OPEN_WEEK,
  FIXTURE_OUTSIDER,
  FIXTURE_PLAYED_WEEK,
  FIXTURE_RUNNING_GAME_IDS,
  FIXTURE_RUNNING_LEAGUE_ID,
  FIXTURE_SOCIAL_ID,
  FIXTURE_STARTED_LEAGUE_ID,
  FIXTURE_STARTED_WEEK,
  FIXTURE_TODAY,
  FIXTURE_WAITING,
  RIVERSIDE,
} from "../mock-api/fixture";
import { logIn, requestSignInLink } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { challengeWords } from "@/words/challenges";
import { coachingWords, manageCoachingWords } from "@/words/coaching";
import { replyWords } from "@/words/replies";
import { notificationWords } from "@/words/notifications";
import { profileWords, usualWeekWords } from "@/words/profiles";
import { gamesOf } from "./support/score";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";
import {
  arrangeWords,
  arrangementNotices,
  confirmScoreWords,
  gameStatusWords,
  gameWords,
  resultWords,
  scoreFormClosedNotices,
  subWords,
} from "@/words/game";
import { conflictWords } from "@/words/writes";

/**
 * The app's screens, from the mock API's fixed world: one test per
 * screen and state, each as the person who sees it. Nothing here changes
 * anything, so each runs alone and looks the same every time. What the
 * screens do is tested against the real API, by the other specs.
 * The Manager's and Admin's pages are in manager-pages.spec.ts.
 */
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "mock", "the fixed data is the mock's");
});

const h1 = (page: Page, name: string | RegExp): Locator => page.getByRole("heading", { name, level: 1 });

/** A row of cards scrolls on its own. */
async function expectPhoneWidth(page: Page, where: string): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${where} at 360px`).toBeLessThanOrEqual(0);
}

/** Keeps the page's scripts from running until the function it returns is called. */
async function holdScripts(page: Page): Promise<() => void> {
  let run = (): void => {};
  const held = new Promise<void>((resolve) => (run = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await held;
    await route.continue();
  });
  return run;
}

async function as(page: Page, testInfo: TestInfo, email: string, path: string): Promise<void> {
  await logIn(page, testInfo, email);
  if (path !== "/") await page.goto(path);
}

test.describe("signed out", () => {
  test("a signed-out visitor following a week link still needs to sign in", async ({ page }) => {
    await page.goto(`/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`);
    await expect(page.getByRole("button", { name: signInWords.request })).toBeVisible();
    await expect(page.getByRole("heading", { name: socialDrawWords.title })).toHaveCount(0);
  });

  test("the login page", PICTURED, async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: signInWords.request })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("the login page once a link is sent", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(signInWords.email).fill("alex.morgan@example.com");
    await page.getByRole("button", { name: signInWords.request }).click();
    await expect(page.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();
  });

  test("the page an emailed sign-in link opens", async ({ page }) => {
    await page.goto(`/auth/verify?token=${encodeURIComponent(FIXTURE_MEMBER)}`);
    await expect(page.getByRole("button", { name: signInWords.signIn, exact: true })).toBeVisible();
  });

  test("the privacy notice", async ({ page }) => {
    await page.goto("/privacy");
    await expect(h1(page, "Privacy notice")).toBeVisible();
  });

  test("a Club's join link, signed out", async ({ page }) => {
    await page.goto(`/join/${FIXTURE_JOIN_CODE}`);
    await expect(page.getByText(signInWords.join)).toBeVisible();
  });
});

test("a join link that doesn't work", async ({ page }, testInfo) => {
  await as(page, testInfo, FIXTURE_OUTSIDER, "/join/NoSuchCodeAnyWhere123");
  await expect(page.getByRole("heading", { name: homeWords.expired })).toBeVisible();
});

test.describe("someone new", () => {
  test("Home on a first sign-in, asking who plays", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_NEWCOMER, "/");
    await expect(page.getByRole("heading", { name: homeWords.welcome })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Profiles before there is a Player", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_NEWCOMER, "/profiles");
    await expect(h1(page, profileWords.title)).toBeVisible();
  });

  test("Home for a Player in no Club", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_OUTSIDER, "/");
    await expect(page.getByRole("heading", { name: homeWords.findClub })).toBeVisible();
  });

  test("a Club's join link, for a Player in no Club", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_OUTSIDER, `/join/${FIXTURE_JOIN_CODE}`);
    await expect(page.getByRole("button", { name: homeWords.submit(RIVERSIDE.name) })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Home while a request to join waits", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_WAITING, "/");
    await expect(page.getByRole("heading", { name: homeWords.waiting })).toBeVisible();
  });
});

// Home, Leagues and Socials, as every other page: a read that fails reaches the error boundary, which offers Try again.
test.describe("a list page whose read fails", () => {
  test("shows the error boundary, with Try again", async ({ page }, testInfo) => {
    // Not logIn: it waits for Home, which is one of the pages that fails.
    await page.goto(await requestSignInLink(page, testInfo, FIXTURE_UNANSWERED));
    await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
    for (const path of ["/", "/leagues", "/socials"]) {
      if (path !== "/") await page.goto(path);
      const failed = page.getByRole("alert").filter({ hasText: pageErrorWords.page });
      await expect(failed, path).toContainText(pageErrorWords.retryHint);
      await expect(failed.getByRole("button", { name: pageErrorWords.retry }), path).toBeVisible();
    }
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game page whose ladder or subs don't load shows the error boundary too", async ({ page }, testInfo) => {
    await page.goto(await requestSignInLink(page, testInfo, FIXTURE_UNANSWERED));
    await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
    // Signed in once Home, which fails too, says so.
    await expect(page.getByRole("alert").filter({ hasText: pageErrorWords.page })).toBeVisible();
    // A Foursomes Game reads its Division's ladder for the ties to settle; this one reads who could stand in.
    for (const gameId of [FIXTURE_FOURSOMES_GAME_IDS.joAlex, FIXTURE_RUNNING_GAME_IDS.chrisAlex]) {
      await page.goto(`/games/${gameId}`);
      const failed = page.getByRole("alert").filter({ hasText: pageErrorWords.page });
      await expect(failed.getByRole("button", { name: pageErrorWords.retry }), gameId).toBeVisible();
    }
  });
});

test.describe("a member, with a child on the same login", () => {
  test("Home with games to score", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    await expect(page.getByRole("link", { name: clubStatsWords.title }).first()).toBeInViewport();
    // Alex's Games in both Leagues: one to play, one still to arrange, and those played.
    await expect(page.getByRole("list", { name: gameListWords.play.label }).getByRole("listitem")).toHaveText([
      new RegExp(`^v Chris Lee${gameStatusWords.pending}Summer Ladder${arrangeWords.agreedFor("Thu 19 Nov, 18:30 · 6 - astro")}$`),
    ]);
    await expect(
      page.getByRole("region", { name: gameListWords.arrange.title }).getByRole("link", { name: gameListWords.arrangeGame }),
    ).toBeVisible();
    await expect(page.getByRole("list", { name: gameListWords.results.label }).getByRole("listitem")).toHaveText([
      new RegExp(`^v Sam Morgan${gameStatusWords.played}Summer Ladder${gameListWords.lost}`),
      new RegExp(
        `^${gameListWords.withPartners(["Ella Grant"])} v Jo Bennett & Nia Brooks${gameStatusWords.played}Thursday Foursomes${gameListWords.lost}`,
      ),
      new RegExp(
        `^${gameListWords.withPartners(["Nia Brooks"])} v Jo Bennett & Ella Grant${gameStatusWords.played}Thursday Foursomes${gameListWords.won}`,
      ),
    ]);
    await expect(page.getByRole("list", { name: gameListWords.arrange.label }).getByRole("listitem")).toHaveText([
      new RegExp(`^${gameListWords.withPartners(["Jo Bennett"])} v Nia Brooks & Ella Grant${gameStatusWords.pending}Thursday Foursomes$`),
    ]);
    // Each League's Division, with Alex's standing in it, as its ladder ranks it.
    await expect(page.getByRole("region", { name: "Summer Ladder", exact: true })).toContainText(`${gameListWords.division(2)} · 3rd of 3`);
    await expect(page.getByRole("region", { name: "Thursday Foursomes", exact: true })).toContainText(
      `${gameListWords.division(1)} · 2nd of 4`,
    );
    // Alex's next social: Friday Mornings, under way today, where Alex plays, and starts on court 1.
    const social = page.getByRole("region", { name: nextSocialWords.title });
    await expect(social).toContainText("Friday Mornings");
    await expect(social).toContainText("Friday 20 November 2026, 10:00–12:00");
    await expect(social).toContainText(socialReplyWords.playing);
    await expect(social).toContainText("First up: Court 1 at 10:00.");
    await expect(social.getByRole("link", { name: "See the week" })).toHaveAttribute(
      "href",
      `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`,
    );
    // Alex's next coaching: Improvers, on Tuesday.
    const coaching = page.getByRole("region", { name: coachingWords.next.title });
    await expect(coaching).toContainText("Improvers");
    await expect(coaching).toContainText("Tuesday 24 November 2026, 19:00–20:30");
    await expect(coaching).toContainText(coachingWords.you.said.In);
    // Standing in as a sub, for Nia in a Division Alex doesn't play in: Alex's to arrange, with no day agreed yet.
    const standingIn = page.getByRole("region", { name: gameListWords.standingIn.title });
    await expect(standingIn.getByRole("listitem")).toContainText(new RegExp(`v Ella Grant.*${gameListWords.forPlayer("Nia Brooks")}`));
    await expect(standingIn.getByRole("link", { name: gameListWords.arrangeGame })).toHaveAttribute(
      "href",
      `/games/${FIXTURE_RUNNING_GAME_IDS.ellaNia}`,
    );
    await expectNoSeriousA11yViolations(page);
  });

  test("Home's challenges, and the one to answer", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    const rows = page.getByRole("list", { name: challengeWords.card.label }).getByRole("listitem");
    await expect(rows).toHaveText([
      new RegExp(`^v Chris Lee${gameStatusWords.confirm}Thu 19 Nov, 19:00`),
      new RegExp(`^v Jo Bennett${challengeWords.state.yours}Wed 25 Nov, 18:30 · 6 - astro`),
      new RegExp(`^${gameListWords.withPartners(["Nia Brooks"])} v Chris Lee & Ella Grant${challengeWords.state.On}Sat 28 Nov`),
    ]);
    await rows.nth(1).getByRole("link").click();
    await expect(page.getByRole("button", { name: challengeWords.answer.yes.one })).toBeVisible();
    await expectPhoneWidth(page, "a challenge");
    await expectNoSeriousA11yViolations(page);
  });

  test("a challenge that's on", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/challenges/${FIXTURE_CHALLENGE_IDS.on}`);
    await expect(page.getByText(challengeWords.on)).toBeVisible();
  });

  test("a challenge's score to confirm, a different one, and the results", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/challenges/${FIXTURE_CHALLENGE_IDS.scored}`);
    await expect(page.getByRole("button", { name: confirmScoreWords.asked.confirm })).toBeVisible();
    await expectPhoneWidth(page, "a challenge's score");
    await expectNoSeriousA11yViolations(page);
    await page.getByRole("link", { name: confirmScoreWords.asked.query }).click();
    await expect(h1(page, scorePageWords.heading.query)).toBeVisible();
    await expectPhoneWidth(page, "a challenge's score form");
    await expectNoSeriousA11yViolations(page);
    // From past the end, as when some have gone since.
    await page.goto("/challenges?offset=20");
    await expect(page).toHaveURL("/challenges");
    await expect(page.getByRole("list", { name: challengeWords.results.title }).getByRole("listitem")).toHaveText(
      /Jo Bennett.*6–3 · Thu 12 Nov/,
    );
    await expectPhoneWidth(page, "the challenge results");
    await expectNoSeriousA11yViolations(page);
  });

  test("challenging someone, found by name", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/challenges/new");
    await page.getByRole("combobox", { name: challengeWords.form.opponent }).pressSequentially("benn");
    await page.getByRole("option", { name: `Jo Bennett · ${challengeWords.form.level(4)}` }).click();
    await expectPhoneWidth(page, "the challenge form");
    await expectNoSeriousA11yViolations(page);
  });

  test("what's chosen for a challenge before the page's scripts run stays chosen", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    const runScripts = await holdScripts(page);
    await page.goto("/challenges/new", { waitUntil: "commit" });
    const { form, kind } = challengeWords;
    for (const name of [form.doubles, form.games, kind.Private]) await page.locator("label", { hasText: name }).click();
    // Nothing has run yet: the form is still the singles one.
    await expect(page.getByRole("combobox", { name: form.partner })).toHaveCount(0);

    runScripts();
    await expect(page.getByRole("combobox", { name: form.partner })).toBeVisible();
    await expect(page.getByText(form.gamesHint)).toBeVisible();
    await expect(page.getByText(form.kindHint.Private)).toBeVisible();
    for (const name of [form.doubles, form.games, kind.Private]) await expect(page.getByRole("radio", { name })).toBeChecked();
  });

  test("the Leagues page: Leagues joined, and one to join with a partner", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/leagues");
    await expect(page.getByRole("region", { name: "You can join" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a ladder, as a Player in it", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`);
    await expect(page.getByRole("status")).toContainText("You're in Division 2");
    await expect(page.getByRole("region", { name: ladderWords.setup })).toContainText("Divisions of 3");
    await expectNoSeriousA11yViolations(page);
  });

  test("a Foursomes ladder, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_FOURSOMES_LEAGUE_ID}`);
    await expect(page.getByRole("status")).toContainText("You play 3 games with and against Jo Bennett, Nia Brooks and Ella Grant");
    // Ranked by games banked; Alex's own Games name Alex and the partner first.
    const standings = page
      .getByRole("table", { name: standingsWords.caption(1) })
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader") });
    await expect(standings).toHaveText([
      /^1Nia Brooks218stays$/,
      /^2Alex Morgan215stays$/,
      /^3Jo Bennett214stays$/,
      /^4Ella Grant211stays$/,
    ]);
    await expect(page.getByRole("list", { name: gameListWords.divisionGames(1) }).getByRole("listitem")).toHaveText([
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
    await expect(page.getByRole("link", { name: resultWords.none.enter })).toBeVisible();
  });

  test("a ladder whose League has ended, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);
    await expect(page.getByRole("note")).toContainText("the league's over");
    // Over: it says where Alex finished, and asks nobody to play.
    await expect(page.getByRole("status")).toContainText("You finished 3rd of 3 in Division 1.");
    await expect(page.getByText(/arrange each game|plays everyone else/)).toHaveCount(0);
  });

  test("a Game with no score, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}`);
    await expect(page.getByRole("link", { name: resultWords.none.enter })).toBeVisible();
    // Arranged: the agreed Date and Court, and the days that suit both.
    const when = page.getByRole("region", { name: arrangeWords.title });
    await expect(when.getByRole("note")).toHaveText(
      `${arrangeWords.agreedFor("Thu 19 Nov, 18:30 · 6 - astro")}, ${arrangeWords.setBy("Chris Lee")}`,
    );
    await expect(when.getByRole("list", { name: arrangeWords.shared.title }).getByRole("listitem")).toHaveText([
      "Tue 24 Nov, 18:30–22:00",
      "Fri 27 Nov, any time",
    ]);
    // Can't make it: a club member can play it for Alex.
    await expectNoSeriousA11yViolations(page);
    await page.getByRole("button", { name: subWords.pick }).click();
    await expect(page.getByRole("dialog", { name: subWords.pick }).getByRole("combobox", { name: subWords.who.forYou })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game's Date and time typed before the page's scripts run stay as typed", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    const runScripts = await holdScripts(page);
    await page.goto(`/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}`, { waitUntil: "commit" });
    const when = page.getByRole("region", { name: arrangeWords.title });
    const date = when.getByLabel(arrangeWords.date.label);
    const start = when.getByLabel(arrangeWords.start.label);
    const friday = when.getByRole("button", { name: "Fri 27 Nov, any time" });
    await date.fill("2026-11-27");
    await start.fill("20:15");
    // Nothing has run yet: the day they typed isn't marked.
    await expect(friday).toHaveAttribute("aria-pressed", "false");

    runScripts();
    await expect(friday).toHaveAttribute("aria-pressed", "true");
    await expect(date).toHaveValue("2026-11-27");
    await expect(start).toHaveValue("20:15");
    // Changing one leaves the other alone, and a day tapped after that still fills both in.
    await start.fill("20:30");
    await expect(date).toHaveValue("2026-11-27");
    await when.getByRole("button", { name: "Tue 24 Nov, 18:30–22:00" }).click();
    await expect(date).toHaveValue("2026-11-24");
    await expect(start).toHaveValue("18:30");
  });

  test("a Game the Player stands in for, as the sub", PICTURED, async ({ page }, testInfo) => {
    // Alex plays for Nia: shown as a sub, Alex enters its score, and the way back is Home, not the ladder.
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.ellaNia}`);
    await expect(h1(page, "Alex Morgan v Ella Grant")).toBeVisible();
    await expect(page.getByRole("list", { name: subWords.label, exact: true })).toHaveText(
      `${subWords.badge} Alex Morgan, ${subWords.subFor("Nia Brooks")}`,
    );
    await expect(page.getByRole("link", { name: resultWords.none.enter })).toBeVisible();
    // Not Alex's own Team's Game: nobody to name a sub for.
    await expect(page.getByRole("region", { name: subWords.label })).toHaveCount(0);
    await expect(page.getByRole("link", { name: gameWords.back.toHome })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game whose new Date was refused, as a Player in it", async ({ page }, testInfo) => {
    // Where arranging sends a Date that isn't a day, or one the API refuses.
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}?notice=arrange.invalid`);
    await expect(page.getByRole("alert").filter({ hasText: arrangementNotices.words.refused.invalid })).toBeVisible();
  });

  test("entering the score of an arranged Game, as a Player in it", async ({ page }, testInfo) => {
    // Agreed for 19 Nov, which has come (today is 20 Nov): "Date played" starts there.
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}/score`);
    await expect(page.getByLabel(scoreFormWords.playedOn.label)).toHaveValue("2026-11-19");
  });

  test("Your availability, as a Player in the League", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/leagues/${FIXTURE_RUNNING_LEAGUE_ID}/availability`);
    await expect(h1(page, availabilityWords.title)).toBeVisible();
    await expect(page.getByText("Mon–Fri 18:00–22:00 · Sat–Sun any time")).toBeVisible();
    // From today, 20 November, the first day shown: the days Alex picked, each with its time.
    await expect(page.getByRole("checkbox").first()).toHaveAccessibleName("Friday 20 November");
    await expect(page.getByRole("checkbox", { name: "Thursday 19 November" })).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: "Tuesday 24 November" })).toBeChecked();
    await expect(page.getByRole("list", { name: availabilityWords.days }).getByRole("listitem")).toHaveText([
      /^Tue 24 Nov · 18:00–22:00 usual/,
      /^Thu 26 Nov · 10:00–12:00 changed/,
      /^Fri 27 Nov · any time changed/,
      /^Sat 28 Nov · any time usual/,
    ]);
    await expectNoSeriousA11yViolations(page);
  });

  test("Your usual week, as a Player", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/profiles/${FIXTURE_MEMBER_PLAYER_ID}/default-times`);
    await expect(h1(page, usualWeekWords.title)).toBeVisible();
    await expect(page.getByLabel(availabilityWords.fromFor("Monday"))).toHaveValue("18:00");
    await expect(page.getByLabel(availabilityWords.fromFor("Saturday"))).not.toBeVisible();
    // The choice is one row of buttons, side by side, under the app's content security policy (no inline styles).
    const monday = page.getByRole("group", { name: "Monday" });
    const [anyTime, window] = await Promise.all([
      monday.getByText(usualWeekWords.anyTime).boundingBox(),
      monday.getByText(usualWeekWords.window).boundingBox(),
    ]);
    expect(window!.y).toBe(anyTime!.y);
    expect(window!.x).toBeGreaterThan(anyTime!.x);
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game two others play, as a Player in the League", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.joElla}`);
    await expect(h1(page, "Jo Bennett v Ella Grant")).toBeVisible();
    await expect(page.getByText(gameStatusWords.pending)).toHaveCount(0);
    await expect(page.getByRole("link", { name: resultWords.none.enter })).toHaveCount(0);
  });

  test("entering a score", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}/score`);
    const more = gamesOf(page, "Alex Morgan").getByRole("button", { name: stepperWords.more });
    for (let games = 0; games < 6; games++) await more.click();
    await expect(page.getByLabel(scoreFormWords.soFar)).toHaveText("0–6");
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game whose Stage has closed, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_GAME_IDS.played}`);
    await expect(page.getByRole("note")).toContainText(resultWords.score.closedHint);
  });

  test("Profiles with two Players on one login", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/profiles");
    await expect(page.getByRole("button", { name: profileWords.players.edit.title("Sam Morgan") })).toBeVisible();
    // One switch for the login, under its Players.
    await expect(page.getByRole("switch", { name: notificationWords.switches.all.label })).toBeChecked();
    await expectNoSeriousA11yViolations(page);
  });

  test("Notifications, one of them new", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/notifications");
    await expect(page.getByRole("link", { name: notificationWords.unread("1") })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "You're invited to Thursday Club Night" })).toContainText(
      notificationWords.new,
    );
    await expect(page.getByRole("link", { name: /^See the game/ })).toBeVisible();
    await expectPhoneWidth(page, notificationWords.title);
    await expectNoSeriousA11yViolations(page);
  });

  test("Notifications, with none", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_WAITING, "/notifications");
    await expect(page.getByText(notificationWords.none.title)).toBeVisible();
    await expect(page.getByRole("link", { name: notificationWords.title, exact: true })).toBeVisible();
  });

  test("the Play as sheet", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/profiles");
    await page.getByRole("button", { name: switcherWords.switchPlayer }).click();
    await expect(page.getByRole("dialog", { name: switcherWords.title })).toBeVisible();
  });

  async function playAsTheChild(page: Page): Promise<void> {
    await page.getByRole("button", { name: switcherWords.switchPlayer }).click();
    await page.getByRole("dialog", { name: switcherWords.title }).getByRole("button", { name: "Sam Morgan" }).click();
    await expect(page.getByTestId("acting-player")).toHaveAttribute("title", "Sam Morgan");
  }

  test("the Leagues page for the child, with a request waiting", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/profiles");
    await playAsTheChild(page);
    await page.goto("/leagues");
    await expect(page.getByText(leagueWords.sent)).toBeVisible();
  });

  test.describe("a write that conflicted, with no words for why", () => {
    test("says so above the page", async ({ page }, testInfo) => {
      await as(page, testInfo, FIXTURE_MEMBER, "/leagues?notice=page.conflict");
      await expect(page.getByRole("alert").filter({ hasText: conflictWords.title })).toContainText(conflictWords.description);
    });
  });

  test.describe("a Game Alex plays, acting as the child", () => {
    test("offers no score to enter, and no day to arrange (#289)", async ({ page }, testInfo) => {
      // The API's answer is about the User, who holds Alex too.
      await as(page, testInfo, FIXTURE_MEMBER, `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}`);
      await expect(page.getByRole("link", { name: resultWords.none.enter })).toBeVisible();
      await expect(page.getByRole("region", { name: arrangeWords.title })).toBeVisible();

      await page.goto("/profiles");
      await playAsTheChild(page);
      await page.goto(`/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}`);
      await expect(page.getByText(resultWords.none.notTheirs("Sam Morgan"))).toBeVisible();
      await expect(page.getByRole("link", { name: resultWords.none.enter })).toHaveCount(0);
      await expect(page.getByRole("region", { name: arrangeWords.title })).toHaveCount(0);

      // Nor by the score form's address.
      await page.goto(`/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}/score`);
      await expect(page.getByRole("alert").filter({ hasText: scoreFormClosedNotices.words.refused["not-in-game"] })).toContainText(
        gameWords.cantScore,
      );
    });
  });

  test("the Socials page: each Social's next week, with both Players' replies and places", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/socials");
    await expect(h1(page, "Socials")).toBeVisible();
    await expect(mainNav(page).getByRole("link", { name: navigationWords.socials })).toHaveAttribute("aria-current", "page");
    const clubNight = page.getByRole("region", { name: "Thursday Club Night" });
    await expect(clubNight.getByRole("listitem")).toHaveText([/^Alex Morgan\s*You're playing$/, /^Sam Morgan\s*Maybe$/]);
    // For women at levels 2 to 4: Sam has no level, but Nia put Sam on today's list.
    const friday = page.getByRole("region", { name: "Friday Mornings" });
    await expect(friday).toContainText("Fridays, 10:00–12:00 · Levels 2–4 · Women");
    await expect(friday).toContainText("Under way");
    await expect(page.getByRole("list", { name: socialWords.endedAt(RIVERSIDE.name) }).getByRole("link")).toHaveText("Summer Evenings");
    await expectNoSeriousA11yViolations(page);
  });

  test("a week's page, open, as a member with two Players", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`);
    await expect(h1(page, "Thursday 26 November 2026")).toBeVisible();
    const alex = page.getByRole("region", { name: "Alex Morgan" });
    await expect(alex.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(alex.getByRole("button", { name: `In${replyWords.now}` })).toBeVisible();
    await expect(alex.getByRole("checkbox", { name: socialReplyWords.singles })).not.toBeChecked();
    await expect(page.getByRole("region", { name: "Sam Morgan" }).getByRole("button", { name: `Maybe${replyWords.now}` })).toBeVisible();
    // The list by name, the guest's too, and no Level, gender or Rating.
    await expect(page.getByRole("list", { name: "Playing" }).getByRole("listitem")).toHaveText([
      /Jo Bennett/,
      /Nia Brooks/,
      /Alex Morgan/,
      /Pat Visitor\s*Guest/,
    ]);
    await expect(page.getByRole("list", { name: "Waiting" }).getByRole("listitem")).toHaveText([/^1\.\s*Ella Grant/, /^2\.\s*Chris Lee/]);
    await expect(page.getByText(/Rating \d/)).toHaveCount(0);
    // The draw's made: Alex's night as cards, then the full draw, with nothing to tap.
    const night = page.getByRole("list", { name: "Alex Morgan's night" }).getByRole("listitem");
    await expect(night).toHaveCount(4);
    // On court 3, the one the week picked, by its number at the Club.
    for (const words of ["19:00", socialDrawWords.round(1), "Court 3", "with Pat Visitor", "Jo Bennett & Nia Brooks"]) {
      await expect(night.first()).toContainText(words);
    }
    const draw = page.getByRole("region", { name: socialScoreWords.fullDraw });
    await expect(draw.getByRole("list")).toHaveCount(4);
    const firstRound = draw.getByRole("list", { name: socialDrawWords.courts(1) });
    await expect(firstRound.getByText("Court 3")).toBeVisible();
    await expect(firstRound.getByText("Pat Visitor")).toBeVisible();
    await expect(firstRound.getByText("Nia Brooks")).toBeVisible();
    // The week's settings say its court, its surface and its lights.
    await expect(page.getByText(`${courtName(3)} · Astro · ${courtWords.lights}`, { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sam Morgan's night" })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("button", { name: /round \d/ })).toHaveCount(0);
    await expectPhoneWidth(page, "a week's page with its draw, as a member");
    await expectNoSeriousA11yViolations(page);
  });

  test("a week's page, kept out by a limit, as a member and their child", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_FRIDAY_OPEN_WEEK}`);
    // Alex can reply; Sam has no level, so sees who it's for, and nothing to tap.
    await expect(page.getByRole("region", { name: "Alex Morgan" }).getByRole("button")).toHaveCount(3);
    const sam = page.getByRole("region", { name: "Sam Morgan" });
    await expect(sam).toContainText("Needs a level");
    await expect(sam).toContainText("This one's for women at levels 2 to 4, and you haven't got a level yet. A club manager sets levels.");
    await expect(sam.getByRole("button")).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
  });

  test("a social that keeps scores, as a member: their own ratings, and everyone's by name on its list", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}`);
    await expect(page.getByRole("link", { name: socialStatsWords.title })).toBeInViewport();
    await expect(page.getByRole("list", { name: socialWords.ratings }).getByRole("listitem")).toHaveText([
      `Alex Morgan 1509 ${socialWords.fromGames(6)}`,
      `Sam Morgan 1491 ${socialWords.fromGames(6)}`,
    ]);
    await expectPhoneWidth(page, "a social that keeps scores");
    await expectNoSeriousA11yViolations(page);
    await page.goto(`/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_FRIDAY_PLAYED_WEEK}`);
    // Nia, whom they don't hold: the number by the name, and nothing of how many games it's from.
    const nia = page.getByRole("list", { name: "Playing" }).getByRole("listitem").filter({ hasText: "Nia Brooks" });
    await expect(nia).toContainText("rating 1494");
    await expect(nia).not.toContainText("games");
  });

  test("a week's page, cancelled, as a member", async ({ page }, testInfo) => {
    // Called off with Alex in a place: the list is kept, but nobody's playing on a week that's off.
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_PAST_CANCELLED_WEEK}`);
    await expect(page.getByText(weekShareWords.title, { exact: true })).toHaveCount(0);
    await expect(page.getByText("It's off this week, so replies are closed.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Alex Morgan" })).toContainText(socialReplyWords.off);
    await expect(page.getByRole("region", { name: "Alex Morgan" })).not.toContainText(socialReplyWords.playing);
    await expect(page.getByRole("region", { name: "Sam Morgan" })).toContainText("Maybe");
    // The list beside it says so too: the Ins in order, with nobody playing.
    await expect(page.getByRole("heading", { name: /^In \(4\)/ })).toContainText(socialListWords.off);
    await expect(page.getByRole("list", { name: "In", exact: true }).getByRole("listitem")).toHaveCount(4);
    await expect(page.getByRole("list", { name: "Playing" })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  });

  test("a week's page after a reply a limit refused", async ({ page }, testInfo) => {
    await as(
      page,
      testInfo,
      FIXTURE_MEMBER,
      `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_FRIDAY_OPEN_WEEK}?player=${FIXTURE_CHILD_PLAYER_ID}&notice=reply.no-level`,
    );
    // Two Players on the page: the refusal says whose reply it was.
    await expect(page.getByRole("alert").filter({ hasText: "Sam Morgan's reply didn't save" })).toContainText(
      "This social is for set levels, and this player hasn't got one yet. A club manager sets levels.",
    );
  });

  test("a week's page once it's been played, as a member", async ({ page }, testInfo) => {
    // Club Night's 19 November, with its list: Alex played, Ella didn't get a place, and Sam didn't reply.
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_PLAYED_WEEK}`);
    await expect(page.getByText(weekNow("Ended", false, false))).toBeVisible();
    await expect(page.getByRole("region", { name: "Alex Morgan" })).toContainText(socialReplyWords.played);
    await expect(page.getByRole("region", { name: "Sam Morgan" })).toContainText("No reply");
    await expect(page.getByRole("region", { name: "Sam Morgan" })).not.toContainText(socialReplyWords.yet);
    await expect(page.getByRole("list", { name: "Playing" }).getByRole("listitem")).toHaveCount(4);
    await expect(page.getByRole("list", { name: "Waiting" }).getByRole("listitem")).toHaveText([/^1\.\s*Ella Grant/]);
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
  });

  test("a week's page under way, keeping scores, as a member (#16 PR 7)", async ({ page }, testInfo) => {
    // Friday Mornings, the river: round 1's score is in, and round 2 came from it. Alex's cards say how it went, from
    // Alex's side, and round 2's takes its score; every game's score is under them; and Alex can add a game.
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`);
    await expect(page.getByText("Up and down the river, by level · round 2 of 6 · 1 doubles court")).toBeVisible();
    const night = page.getByRole("list", { name: "Alex Morgan's night" }).getByRole("listitem");
    await expect(night).toHaveCount(2);
    await expect(night.first()).toContainText("Won 6–4");
    await expect(
      night
        .nth(1)
        .getByRole("button", { name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 2, court: courtName(1) }) }),
    ).toBeVisible();
    const scores = page.getByRole("region", { name: socialWeekWords.scores, exact: true });
    await expect(scores.getByRole("button")).toHaveCount(0);
    const firstGame = scores.getByRole("list", { name: socialDrawWords.courts(1) });
    await expect(firstGame).toContainText(/Alex Morgan.*Sam Morgan.*Nia Brooks.*Ella Grant.*6–4/);
    await expect(firstGame.getByText("6–4")).toBeVisible();
    await expect(page.getByRole("button", { name: addGameWords.triggerMember })).toBeVisible();
    await expectPhoneWidth(page, "a week's page keeping scores, as a member");
    await expectNoSeriousA11yViolations(page);

    // The score's sheet: a box for each side's games, by its names, and the river's rule. Sam, on the same login, is in
    // the same game, so Sam's card has the same button.
    await night
      .nth(1)
      .getByRole("button", { name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 2, court: courtName(1) }) })
      .click();
    const sheet = page.getByRole("dialog", { name: socialScoreWords.title({ round: 2, court: courtName(1) }) });
    await expect(sheet.getByRole("spinbutton", { name: "Alex Morgan and Ella Grant" })).toBeVisible();
    await expect(sheet).toContainText(socialScoreWords.howManyRiver);
    await expectNoSeriousA11yViolations(page);
    // Sam's sheet for the same game has boxes of its own, each by its side's names, Sam's side said from Sam's card.
    await sheet.getByRole("button", { name: closeWord }).click();
    const sams = page.getByRole("list", { name: "Sam Morgan's night" }).getByRole("listitem").nth(1);
    await sams
      .getByRole("button", { name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 2, court: courtName(1) }) })
      .click();
    const samsSheet = page.getByRole("dialog", { name: socialScoreWords.title({ round: 2, court: courtName(1) }) });
    await expect(samsSheet.getByRole("spinbutton", { name: "Alex Morgan and Ella Grant" })).toBeVisible();
    await samsSheet.getByRole("spinbutton", { name: "Sam Morgan and Nia Brooks" }).fill("6");
    await expect(samsSheet.getByRole("spinbutton", { name: "Sam Morgan and Nia Brooks" })).toHaveValue("6");
    await expectNoSeriousA11yViolations(page);
  });

  test("a week's page after a score went in, and after one was refused (#16 PR 7)", async ({ page }, testInfo) => {
    const week = `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`;
    const first = "00000000-0000-4000-8000-202611200101";
    await as(page, testInfo, FIXTURE_MEMBER, `${week}?game=${first}&notice=score.saved`);
    await expect(
      page.getByRole("status").filter({ hasText: "Got it! Round 1's score is in: Alex Morgan & Sam Morgan 6–4 Nia Brooks & Ella Grant." }),
    ).toBeVisible();
    await page.goto(`${week}?game=${first}&notice=score.score-changed`);
    await expect(page.getByRole("alert").filter({ hasText: socialScoreNotices.words.refused["score-changed"].title })).toContainText(
      socialScoreNotices.words.refused["score-changed"].description,
    );
  });

  test("a week's page once it's been played, with every score, as a member (#16 PR 7)", async ({ page }, testInfo) => {
    // Friday Mornings' last week: six rounds of the river, each from the one before, every score in.
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_FRIDAY_PLAYED_WEEK}`);
    await expect(page.getByText(weekNow("Ended", false, false))).toBeVisible();
    const night = page.getByRole("list", { name: "Alex Morgan's night" }).getByRole("listitem");
    const stats = page.getByRole("table", { name: weekStatsWords.title });
    await expect(stats.getByRole("row", { name: /Alex Morgan/ }).getByRole("cell")).toHaveText(["6", "4–0–2", "32–25", "+7"]);
    await expect(night).toHaveCount(6);
    await expect(night.nth(1)).toContainText("Lost 3–6");
    const scores = page.getByRole("region", { name: socialWeekWords.scores, exact: true });
    await expect(scores.getByRole("heading", { level: 4 })).toHaveCount(6);
    await expect(scores.getByRole("heading", { name: "Round 6 · 11:40" })).toBeVisible();
    const lastGame = scores.getByRole("list", { name: socialDrawWords.courts(6) });
    await expect(lastGame).toContainText(/Alex Morgan.*Nia Brooks.*Ella Grant.*Sam Morgan.*6–4/);
    await expectPhoneWidth(page, "a week's page played, with its scores, as a member");
    await expectNoSeriousA11yViolations(page);
  });

  test("a Social's page, as a member", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_SOCIAL_ID}`);
    await expect(page.getByRole("heading", { name: socialSettingsWords.how })).toBeVisible();
    // Coming up: the open week and the one after it, which is off, then the two its managers opened early.
    await expect(page.getByRole("list", { name: socialWords.coming }).getByRole("listitem")).toHaveText([
      /Thu 26 Nov 2026.*Open/,
      /Thu 3 Dec 2026.*Cancelled/,
      /Thu 10 Dec 2026.*Open/,
      /Thu 17 Dec 2026.*Open/,
    ]);
    await expect(page.getByRole("list", { name: socialWords.past })).toHaveCount(0);
    await expect(page.getByRole("link", { name: socialWords.manage })).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);

    // Past weeks are a tap away, with their lists, and their draws and scores.
    await page.getByRole("link", { name: socialWords.past }).click();
    await expect(page.getByRole("heading", { name: "Thursday Club Night", level: 1 })).toBeVisible();
    await expect(page.getByRole("list", { name: socialWords.past }).getByRole("link").first()).toHaveAttribute(
      "href",
      `/socials/${FIXTURE_SOCIAL_ID}/weeks/2026-11-19`,
    );
    await expect(page.getByRole("link", { name: "Back to Thursday Club Night" })).toHaveAttribute("href", `/socials/${FIXTURE_SOCIAL_ID}`);
    await expectNoSeriousA11yViolations(page);
  });

  test("a Social's page on the night, as a member", PICTURED, async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}`);
    // Today's week, under way, and the next, opened early: not the three after, which aren't open yet.
    await expect(page.getByRole("list", { name: socialWords.coming }).getByRole("listitem")).toHaveText([
      /Fri 20 Nov 2026.*Under way/,
      /Fri 27 Nov 2026.*Open/,
    ]);
    await expect(page.getByRole("heading", { name: socialWords.coming, exact: true })).toBeVisible();
  });

  test("an ended Social's page, as a member", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_ENDED_SOCIAL_ID}`);
    // Nothing coming up: only the way to the weeks it played.
    await expect(page.getByText("It's ended.")).toBeVisible();
    await expect(page.getByRole("list", { name: socialWords.coming })).toHaveCount(0);
    await expect(page.getByRole("link", { name: socialWords.past })).toHaveAttribute(
      "href",
      `/socials/${FIXTURE_ENDED_SOCIAL_ID}/past-weeks`,
    );
  });

  test("Manage, which a Player can't open", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/manage");
    await expect(h1(page, /not found|isn't here/i)).toBeVisible();
  });
});

test.describe("other members, on Socials (#15)", () => {
  test("a week's page, waiting for a place", async ({ page }, testInfo) => {
    // Ella, on Club Night's one court this week: first in line, with singles ticked.
    await as(page, testInfo, "ella.grant@example.com", `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`);
    const ella = page.getByRole("region", { name: "Ella Grant" });
    await expect(ella.getByText(socialReplyWords.waiting(1))).toBeVisible();
    await expect(ella.getByRole("checkbox", { name: socialReplyWords.singles })).toBeChecked();
    await expectNoSeriousA11yViolations(page);
  });

  test("a week's page, in the draw though the list's cut leaves her waiting, with a place empty", async ({ page }, testInfo) => {
    // Club Night's 10 December, drawn for eight before Sam went Maybe with nobody waiting: the courts' cut fills one
    // court and leaves Ella, fifth, waiting, but she holds a place in the draw, so she's playing.
    await as(page, testInfo, "ella.grant@example.com", `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_EMPTY_PLACE_WEEK}`);
    const ella = page.getByRole("region", { name: "Ella Grant" });
    await expect(ella.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(ella).not.toContainText("Waiting");
    const first = page.getByRole("list", { name: "Ella Grant's night" }).getByRole("listitem").first();
    for (const words of ["19:00", "Court 4", "with Chris Lee", "Alex Morgan & an empty place"]) {
      await expect(first).toContainText(words);
    }
    await expect(page.getByText(emptyPlaces({ empty: 1, reader: "member", someoneWaiting: false }))).toBeVisible();
    // The list says the same: seven playing, by the draw, and nobody waiting.
    await expect(page.getByRole("heading", { name: /^Playing \(7\)/ })).toContainText("a place empty");
    await expect(page.getByRole("list", { name: "Waiting" })).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
  });

  test("a week's page, kept out by gender", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_FRIDAY_OPEN_WEEK}`);
    const jo = page.getByRole("region", { name: "Jo Bennett" });
    await expect(jo).toContainText("For women");
    await expect(jo).toContainText("This one's for women at levels 2 to 4.");
    await expect(jo.getByRole("button")).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
  });

  test("the Socials page, kept out of one, and running the other", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, "/socials");
    await expect(page.getByRole("region", { name: "Friday Mornings" }).getByRole("listitem")).toHaveText(/^Jo Bennett\s*For women$/);
    await expect(page.getByRole("region", { name: "Thursday Club Night" }).getByRole("listitem")).toHaveText(
      /^Jo Bennett\s*You're playing$/,
    );
  });
});

test.describe("a League manager who plays too", () => {
  test("Home with a Stage held up", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, "/");
    await expect(page.getByRole("region", { name: gameListWords.heldUp("Spring Ladder") })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Coaching: when it is, who's in and whom to ask", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/socials");
    await page.getByRole("main").getByRole("link", { name: coachingWords.link.title }).click();
    await expect(h1(page, coachingWords.title)).toBeVisible();
    const improvers = page.getByRole("region", { name: "Improvers" });
    await expect(improvers.getByText("Tuesdays, 19:00–20:30")).toBeVisible();
    await expect(
      improvers
        .getByRole("group", { name: coachingWords.player("Alex Morgan").coming })
        .getByRole("button", { name: `In${replyWords.now}` }),
    ).toBeVisible();
    await improvers.getByText(coachingWords.laterWeeks).click();
    await expect(improvers.getByText("3 coming · Full")).toBeVisible();
    const cardio = page.getByRole("region", { name: "Cardio Tennis" });
    await expect(cardio.getByText("Levels 3–5")).toBeVisible();
    await expect(cardio.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("link", { name: coachingWords.coaches.email("Casey Lane") })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Manage's coaching: the timetable, a session and a coach", async ({ page }, testInfo) => {
    const coaching = `/manage/clubs/${RIVERSIDE.id}/coaching`;
    await as(page, testInfo, FIXTURE_MANAGER, coaching);
    await expect(page.getByText("Next: Tue 24 Nov · 2 coming · 1 place left")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await page.getByRole("link", { name: "Improvers" }).click();
    await expect(page.getByText("Sam Morgan, Chris Lee, Jo Bennett")).toBeVisible();
    await expect(page.getByLabel(manageCoachingWords.form.session.places.label)).toHaveValue("3");
    await expectNoSeriousA11yViolations(page);
    await page.goto(coaching);
    await page.getByRole("link", { name: "Casey Lane" }).click();
    await expect(page.getByLabel(manageCoachingWords.form.coach.email.label)).toHaveValue("casey.lane@example.com");
    await expectNoSeriousA11yViolations(page);
  });

  test("Manage, as a League manager", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, "/manage");
    await expect(page.getByRole("link", { name: "Summer Ladder" })).toBeVisible();
    // Jo's other League, Autumn Singles, has ended.
    await expect(page.getByRole("link", { name: `${clubEventWords.endedLeagues} (1)` })).toBeVisible();
  });

  test("a new League", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/manage/leagues/new?club=${RIVERSIDE.id}`);
    await expect(page.getByRole("button", { name: leagueSetupWords.create })).toBeVisible();
    // Subs are allowed unless the Manager unticks it.
    await expect(page.getByRole("checkbox", { name: leagueSetupWords.subs })).toBeChecked();
    // It starts today where the Club is, as the API says: the fixture's day, so the snapshot doesn't move with the clock.
    await expect(page.getByLabel(leagueSetupWords.starts)).toHaveValue(FIXTURE_TODAY);
    await expectNoSeriousA11yViolations(page);
  });

  test("a running League's page, as the League manager who runs it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`);
    await expect(page.getByRole("list", { name: leagueManagerWords.unscored })).toBeVisible();
    // Subs: allowed, and the Manager can turn them off.
    await expect(page.getByRole("switch", { name: leagueManagerWords.allowSubs })).toBeChecked();
    // Who else runs it is theirs to say too, but their own row has no Remove; Jo is Riverside's only League manager.
    await expect(page.getByRole("list", { name: leagueManagerWords.managers })).toContainText("Jo Bennett");
    await expect(page.getByRole("button", { name: leagueManagerWords.removeManager({ who: "Jo Bennett", runName: "" }) })).toHaveCount(0);
    await expect(page.getByText(/^Every league manager at .+ runs it already\./)).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a Game with no score, as the League manager", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/games/${FIXTURE_RUNNING_GAME_IDS.ellaNia}`);
    await expect(page.getByRole("button", { name: resultWords.none.markNotPlayed })).toBeVisible();
    // Alex stands in for Nia: the manager can take Alex out, or name a sub for either side.
    const subs = page.getByRole("region", { name: subWords.label });
    await expect(
      subs.getByRole("button", { name: subWords.takeOut.label({ substitute: "Alex Morgan", replaced: "Nia Brooks" }) }),
    ).toBeVisible();
    await subs.getByRole("button", { name: subWords.pick }).click();
    await expect(subs.getByRole("group", { name: subWords.whoCant }).getByRole("radio")).toHaveCount(2);
    await expectNoSeriousA11yViolations(page);
  });

  test("a ladder held up, as a Player in it", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}`);
    await expect(page.getByRole("region", { name: ladderWords.held })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("Your availability in a ladder held up, as a Player in it", async ({ page }, testInfo) => {
    // Past its deadline but open, its Games are late: the days run for the next week only.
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
  test("Share week copies the member link when there is no share menu", async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            document.documentElement.dataset.copied = text;
          },
        },
      });
    });
    const path = `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`;
    await as(page, testInfo, FIXTURE_MANAGER, "/manage" + path);
    const share = page.getByRole("button", { name: weekShareWords.title });
    const back = page.getByRole("link", { name: "Back to Thursday Club Night" });
    const button = (await share.boundingBox())!;
    const link = (await back.boundingBox())!;
    const heading = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    expect(link.x + link.width).toBeLessThanOrEqual(button.x);
    expect(link.y + link.height / 2).toBeCloseTo(button.y + button.height / 2, 0);
    expect(button.y + button.height).toBeLessThanOrEqual(heading.y);
    await share.click();
    await page.getByRole("button", { name: weekShareWords.link }).click();
    await expect(page.locator("html")).toHaveAttribute("data-copied", new URL(path, page.url()).href);
    await expect(page.getByRole("button", { name: weekShareWords.copied })).toBeVisible();
    await expectPhoneWidth(page, "sharing a week");
  });

  test("dismissing Share week leaves the clipboard alone", async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async () => {
          document.documentElement.dataset.dismissed = "true";
          throw new DOMException("Dismissed", "AbortError");
        },
      });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            document.documentElement.dataset.copied = text;
          },
        },
      });
    });
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`);
    await page.getByRole("button", { name: weekShareWords.title }).click();
    await page.getByRole("button", { name: weekShareWords.link }).click();
    await expect(page.locator("html")).toHaveAttribute("data-dismissed", "true");
    expect(await page.locator("html").getAttribute("data-copied")).toBeNull();
  });

  test("Share week opens the menu with just the member URL during play", async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async (data: ShareData) => {
          document.documentElement.dataset.shared = JSON.stringify(data);
        },
      });
    });
    const path = `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`;
    await as(page, testInfo, FIXTURE_MANAGER, "/manage" + path + "?notice=draw.session-started");
    await page.getByRole("button", { name: weekShareWords.title }).click();
    await page.getByRole("button", { name: weekShareWords.link }).click();
    const url = new URL(path, page.url()).href;
    await expect(page.locator("html")).toHaveAttribute("data-shared", JSON.stringify({ url }));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(url);
    await expect(page.getByRole("heading", { name: socialDrawWords.title, exact: true })).toBeVisible();
    await expect(page.getByText(weekShareWords.title, { exact: true })).toHaveCount(0);
  });

  test("Share week sends the draw as a picture", async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", { value: () => true });
      Object.defineProperty(navigator, "share", {
        value: async ({ files, ...rest }: ShareData) => {
          const { width, height } = await createImageBitmap(files![0]);
          document.documentElement.dataset.shared = JSON.stringify({ name: files![0].name, width, drawn: height > 300, rest });
        },
      });
    });
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`);
    await page.getByRole("button", { name: weekShareWords.title }).click();
    await expectNoSeriousA11yViolations(page);
    await page.getByRole("button", { name: weekShareWords.picture }).click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-shared",
      JSON.stringify({ name: `draw-${FIXTURE_STARTED_WEEK}.png`, width: 1080, drawn: true, rest: {} }),
    );
  });

  test("Share week saves the picture where files can't be shared", async ({ page }, testInfo) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false }));
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`);
    await page.getByRole("button", { name: weekShareWords.title }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: weekShareWords.picture }).click();
    expect((await download).suggestedFilename()).toBe(`draw-${FIXTURE_STARTED_WEEK}.png`);
    await expect(page.getByText(weekShareWords.saved)).toBeVisible();
  });

  test("a held-up League's page", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}`);
    await expect(page.getByRole("list", { name: leagueManagerWords.ties })).toBeVisible();
  });

  test("closing a Stage: a tie to order, and a Team waiting for a place", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}/close`);
    await expect(page.getByRole("button", { name: "Move Ella Grant up" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("closing a Stage with games still to settle", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}/close`);
    await expect(page.getByRole("region", { name: stageCloseWords.settle })).toBeVisible();
  });

  test("closing Thursday Foursomes' Stage", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_FOURSOMES_LEAGUE_ID}/close`);
    await expect(h1(page, stageCloseWords.heading(1))).toBeVisible();
  });

  // The API's 409 stage-closed: the League has ended, so its page, not the close's.
  test("closing a Stage of a League that has ended", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_STARTED_LEAGUE_ID}/close`);
    await expect(page).toHaveURL(`/manage/leagues/${FIXTURE_STARTED_LEAGUE_ID}`);
    await expect(h1(page, "Autumn Singles")).toBeVisible();
  });

  // The API's 409 already-started and knockout-not-yet, in the page's words.
  test("starting a League that has started, or can't start yet", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_STARTED_LEAGUE_ID}/start`);
    await expect(page.getByText(leagueStartWords.started)).toBeVisible();
    await page.goto(`/manage/leagues/${FIXTURE_DOUBLES_LEAGUE_ID}/start`);
    await expect(page.getByText(leagueStartWords.knockout)).toBeVisible();
  });

  test("starting a League with too few Teams", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_OPEN_DOUBLES_LEAGUE_ID}/start`);
    await expect(page.getByText(leagueStartWords.shortTeams)).toBeVisible();
    await expectNoSeriousA11yViolations(page);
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

  test("a Club's past results: a preview to look over, beside what's saved", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_ADMIN, `/admin/clubs/${RIVERSIDE.id}/past-results`);
    await expect(page.getByRole("heading", { name: uploadWords.checkTitle })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("the bar of tabs at 360px, with all six", async ({ page }, testInfo) => {
    // The most anyone has, Socials among them: each still a 44px target, and nothing wider than the phone.
    await as(page, testInfo, FIXTURE_ADMIN, "/socials");
    const tabs = mainNav(page).getByRole("link");
    await expect(tabs).toHaveText(adminLinks);
    for (const tab of await tabs.all()) {
      expect((await tab.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "sideways scroll at 360px").toBeLessThanOrEqual(0);
  });
});

test.describe("on a desktop screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("Home with games to score, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/");
    await expect(page.getByRole("list", { name: gameListWords.play.label })).toBeVisible();
  });

  test("the Socials page, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/socials");
    await expect(page.getByRole("region", { name: "Thursday Club Night" })).toBeVisible();
  });

  test("a week's page as a member, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_SOCIAL_ID}/weeks/${FIXTURE_OPEN_WEEK}`);
    await expect(page.getByRole("region", { name: "Alex Morgan" })).toBeVisible();
  });

  test("a week's draw as a member fits every desktop width", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, `/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`);
    const card = (name: string | RegExp): Locator => page.locator("section").filter({ has: page.getByRole("heading", { name, level: 2 }) });
    const draw = card(socialDrawWords.title);
    const list = card(/^The list/);
    await expect(draw).toBeVisible();
    // On the page twice, for the order at each size, and seen once: above the draw here.
    const week = card(socialWeekWords.title).filter({ visible: true });
    await expect(week).toHaveCount(1);
    expect((await week.boundingBox())!.y).toBeLessThan((await draw.boundingBox())!.y);
    await expect(page.getByRole("list", { name: "Playing", exact: true })).toHaveCSS("column-count", "3");
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const [above, below] = [(await draw.boundingBox())!, (await list.boundingBox())!];
      expect(below.width, `the list as wide as the draw at ${width}px`).toBe(above.width);
      expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
    }
  });

  test("a week's draw as its manager fits every desktop width", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/socials/${FIXTURE_FRIDAY_SOCIAL_ID}/weeks/${FIXTURE_STARTED_WEEK}`);
    await expect(page.getByRole("heading", { name: socialDrawWords.title, level: 2 })).toBeVisible();
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
    }
  });

  test("the Leagues page, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MEMBER, "/leagues");
    await expect(page.getByRole("region", { name: "You can join" })).toBeVisible();
  });

  test("a running League's page, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_LEAGUE_MANAGER, `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`);
    await expect(page.getByRole("list", { name: leagueManagerWords.unscored })).toBeVisible();
  });

  test("closing a Stage, on a desktop", async ({ page }, testInfo) => {
    await as(page, testInfo, FIXTURE_MANAGER, `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}/close`);
    await expect(page.getByRole("button", { name: "Move Ella Grant up" })).toBeVisible();
  });
});

test("a page another opened starts with the way back, above its title", async ({ page }, testInfo) => {
  await as(page, testInfo, FIXTURE_MANAGER, "/manage");
  const opened = await Promise.all(
    [clubEventWords.newLeague, clubEventWords.newSocial].map((name) => page.getByRole("link", { name, exact: true }).getAttribute("href")),
  );
  for (const path of [
    ...opened.map(String),
    `/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`,
    `/leagues/${FIXTURE_DOUBLES_LEAGUE_ID}`,
    `/manage/leagues/${FIXTURE_RUNNING_LEAGUE_ID}`,
    `/manage/leagues/${FIXTURE_HELD_UP_LEAGUE_ID}/close`,
    `/manage/leagues/${FIXTURE_DOUBLES_LEAGUE_ID}/start`,
    `/manage/leagues/${FIXTURE_OPEN_DOUBLES_LEAGUE_ID}/start`,
    `/games/${FIXTURE_RUNNING_GAME_IDS.chrisAlex}`,
    `/socials/${FIXTURE_SOCIAL_ID}`,
  ]) {
    await page.goto(path);
    // In the page's order: the first link or title in its content.
    await expect(page.locator("main").locator("a, h1").first(), path).toHaveText(/^Back to /);
  }
});
