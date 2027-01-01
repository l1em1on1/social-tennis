import { socialFormModeWords, socialFormWords } from "@/words/social-form";
import { invitationWords, socialManagerWords } from "@/words/social-management";
import { socialRunningWords } from "@/words/social-running";
import { listAddWords, listPlannerWords } from "@/words/social-list-planner";
import { addGameWords, socialScoreWords } from "@/words/social-scores";
import { formatDayAndMonth } from "@/lib/dates";
import { courtName, courtWords } from "@/words/courts";
import { homeWords } from "@/words/home";
import { ladderWords } from "@/words/ladder";
import { leagueManagerWords } from "@/words/league-management";
import { partnerNotices, partnerWords } from "@/words/league-partners";
import { leagueSetupWords } from "@/words/league-setup";
import { leagueStartWords } from "@/words/league-start";
import { signInWords } from "@/words/sign-in";
import { stageCloseWords } from "@/words/stage-close";
import { clubEventWords } from "@/words/club-events";
import { grantRole, ROLE_NAMES, memberActionWords } from "@/words/club-roles";
import { manageWords } from "@/words/manage";
import { navigationWords } from "@/words/navigation";
import { withdrawalWords } from "@/words/league-withdrawal";
import { leagueWords } from "@/words/leagues";
import { memberWords, levelWords, saveLevelLabel } from "@/words/members";
import { memberSearchWords } from "@/words/member-search";
import { availabilityWords } from "@/words/availability";
import { switcherWords } from "@/words/navigation";
import { gameListWords } from "@/words/game-lists";
import { closeSync, mkdirSync, openSync, writeFileSync, writeSync } from "node:fs";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { coachingWords, manageCoachingWords } from "@/words/coaching";
import { api, type Api } from "../support/api";
import { signInThroughApi, takeNewestMagicLink } from "../support/auth";
import { playerFormWords, profileWords, usualWeekWords, weekNotices } from "@/words/profiles";
import { socialDrawWords, drawTapWords } from "@/words/social-draw";
import { socialReplyWords } from "@/words/social-replies";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";
import { arrangeWords, arrangementNotices, confirmScoreWords, resultWords, scoreNotices, subNotices, subWords } from "@/words/game";
import { stepperWords } from "@/words/controls";

/**
 * The screenshots of the how-to guides. Everyone in them is made up. Needs an
 * empty database, and the API on the story's clock (docker-compose.guide.yml).
 */

const OUT = process.env.GUIDE_OUT ?? "/guide";
/** Shown in place of the test stack's own address. */
const SHOWN_ADDRESS = "https://your-club.example";

const CLUB = "Riverside Tennis Club";
const LEAGUE = "Winter Singles";
const people = {
  morgan: { name: "Morgan Ellis", email: "morgan.ellis@example.com" },
  jo: { name: "Jo Bennett", email: "jo.bennett@example.com" },
  alex: { name: "Alex Carter", email: "alex.carter@example.com" },
  /**
   * Let in ahead of time by the club's manager; signs in later, and stands in
   * for Alex as a sub.
   */
  dana: { name: "Dana Price", email: "dana.price@example.com" },
};
const players = ["Priya Shah", "Tom Okafor", "Nia Brooks", "Ella Grant", "Chris Lee", "Maya Ross", "Ben Whitfield"];
const emailOf = (name: string): string => `${name.toLowerCase().replace(" ", ".")}@example.com`;
const emailFor = (name: string): string => Object.values(people).find((person) => person.name === name)?.email ?? emailOf(name);

const DOUBLES = "Winter Doubles";
const CLUB_NIGHT = "Club Night";
const RIVER_NIGHT = "River Night";
const SQUAD = "Morning Squad";
const socialPlayers = [
  { name: "Hana Mori", level: 4 },
  { name: "Leo Hart", level: 3 },
  { name: "Ruth Adams", level: 2 },
  { name: "Sid Khan", level: 3 },
  { name: "Zoe Quinn", level: 4 },
];
/** Someone with no account. */
const GUEST = "Lou Fisher";
const courts: { number: number; surface: components["schemas"]["CourtSurface"]; lights: boolean }[] = [
  { number: 1, surface: "Astro", lights: false },
  { number: 2, surface: "Astro", lights: true },
  { number: 3, surface: "Acrylic", lights: true },
];
const courtLabel = ({ number, surface, lights }: { number: number; surface: string; lights: boolean }): string =>
  [courtName(number), surface, ...(lights ? [courtWords.lights] : [])].join(" · ");

const iso = (date: Date): string => date.toISOString().slice(0, 10);
/** A Friday in winter, when London's time is UTC, so the pictures' dates are the same whenever they're taken. */
const today = new Date("2027-01-15T18:00:00Z");
const RIVER_STARTS = "19:00";
/** Sets the API's clock, which runs on from there. Written over in place, since the API has the file mapped (clock.c). */
function setClock(to: Date): void {
  const seconds = Buffer.alloc(8);
  seconds.writeBigInt64LE(BigInt(Math.round((to.getTime() - Date.now()) / 1000)));
  const file = openSync("/clock/offset", "r+");
  writeSync(file, seconds);
  closeSync(file);
}
const ahead = (n: number): string => iso(new Date(today.getTime() + n * 86_400_000));
/** Started two weeks ago, so on any day Stage 1, its first month, has days behind it to score and days ahead to pick. */
const startDay = new Date(today.getTime() - 14 * 86_400_000);
const starts = iso(startDay);
const ends = iso(new Date(Date.UTC(startDay.getUTCFullYear(), startDay.getUTCMonth() + 3, startDay.getUTCDate() - 1)));
/** As the availability calendar labels its box: "Thursday 3 December". */
const longDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const weekdayOf = (day: string): components["schemas"]["Weekday"] => longDay(day).split(" ")[0] as components["schemas"]["Weekday"];

/** For setting up what no guide shows. */
const signedIn = async (email: string): Promise<Api> => api((await signInThroughApi(email)).token);

async function newPage(browser: Browser): Promise<Page> {
  return await (await browser.newContext()).newPage();
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(signInWords.email).fill(email);
  await page.getByRole("button", { name: signInWords.request }).click();
  await expect(page.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();
  await page.goto(`/auth/verify?token=${encodeURIComponent(await takeNewestMagicLink(email))}`);
  await finishSignIn(page, page.getByRole("button", { name: signInWords.signIn, exact: true }));
  await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();
}

/**
 * Presses `finish`, and keeps the session for as long as the browser is open: its cookie ends by the story's clock, and
 * the browser, on the real one, drops a cookie whose end is past.
 */
async function finishSignIn(page: Page, finish: Locator): Promise<void> {
  await page.route("**/auth/verify*", async (route) => {
    if (route.request().method() !== "POST") return await route.fallback();
    const response = await route.fetch({ maxRedirects: 0 });
    const headers = response.headersArray();
    const isCookie = ({ name }: { name: string }): boolean => name.toLowerCase() === "set-cookie";
    for (const { value } of headers.filter(isCookie)) {
      const [, name, held] = /^([^=]+)=([^;]*)/.exec(value)!;
      if (held === "") continue;
      await page.context().addCookies([{ name, value: held, url: new URL(response.url()).origin, httpOnly: true }]);
    }
    const others = headers.filter((header) => !isCookie(header)).map(({ name, value }) => [name, value]);
    await route.fulfill({ response, headers: Object.fromEntries(others) });
  });
  await finish.click();
  await page.waitForURL((url) => url.pathname !== "/auth/verify");
  await page.unroute("**/auth/verify*");
}

/** Manage, once it has moved on to its Club's page: a picture can't be taken while the page changes. */
async function openManage(page: Page): Promise<void> {
  await page.goto("/manage");
  await page.waitForURL(/\/manage\/clubs\//);
}

/** A browser page of our own that turns a screenshot into WebP: less than half the PNG's size. */
let converter: Page;

async function toWebp(png: Buffer): Promise<Buffer> {
  const url = await converter.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.75);
  }, png.toString("base64"));
  return Buffer.from(url.split(",")[1], "base64");
}

/**
 * `top` is scrolled to just under the header, and `ring` is what the guide says
 * to press. Rings are drawn by the page's own script (CSSOM), as its
 * Content-Security-Policy allows no style of ours.
 */
async function shot(page: Page, name: string, { top, ring }: { top?: Locator; ring?: Locator | Locator[] } = {}): Promise<void> {
  const rings = ring ? (Array.isArray(ring) ? ring : [ring]) : [];
  await page.evaluate((shown) => {
    if (document.activeElement instanceof HTMLElement && !document.activeElement.closest("dialog")) document.activeElement.blur();
    for (const input of document.querySelectorAll("input")) {
      if (input.value.startsWith(location.origin)) input.value = input.value.replace(location.origin, shown);
    }
  }, SHOWN_ADDRESS);
  if (top) {
    await top.evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 72));
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  // A sheet scrolls on its own: what's ringed in it is brought into view.
  for (const target of rings) {
    if (await target.evaluate((element) => element.closest("dialog") !== null)) await target.scrollIntoViewIfNeeded();
  }
  for (const target of rings) {
    await target.evaluate((element: HTMLElement) => {
      element.dataset.guideRing = element.style.boxShadow;
      // Inside its own box at the screen's edge, around it everywhere else.
      // Orange, which neither the court's blue nor the ball's yellow is.
      element.style.boxShadow = element.closest("nav") ? "inset 0 0 0 4px #e8590c" : "0 0 0 3px #ffffff, 0 0 0 7px #e8590c";
    });
  }
  await page.waitForTimeout(250);
  writeFileSync(`${OUT}/${name}.webp`, await toWebp(await page.screenshot({ animations: "disabled", caret: "hide" })));
  for (const target of rings) {
    await target.evaluate((element: HTMLElement) => {
      element.style.boxShadow = element.dataset.guideRing ?? "";
    });
  }
}

const card = (page: Page, title: string | RegExp): Locator =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title }) })
    .first();

test("the guides' screenshots", async ({ browser }) => {
  test.setTimeout(900_000);
  setClock(today);
  mkdirSync(OUT, { recursive: true });
  converter = await newPage(browser);

  // Nothing the guides show: an Admin makes the club and its manager, who signs in and takes a name.
  const admin = await signedIn("admin@example.com");
  const club = (await admin.POST("/clubs", { body: { name: CLUB } })).data!;
  const clubPath = { path: { clubId: club.id } };
  const morgan = await newPage(browser);
  await signIn(morgan, people.morgan.email);
  await morgan.getByLabel(homeWords.name).fill(people.morgan.name);
  await morgan.getByRole("button", { name: homeWords.save, exact: true }).click();
  await expect(morgan.getByTestId("acting-player")).toHaveAttribute("title", people.morgan.name);
  const userId = async (email: string): Promise<string> =>
    (await admin.GET("/users", { params: { query: { q: email } } })).data!.users.find((user) => user.email === email)!.id;
  await admin.PUT("/clubs/{clubId}/managers/{userId}", {
    params: { path: { clubId: club.id, userId: await userId(people.morgan.email) } },
  });

  // ---- Club manager: the club, and its join link.
  await openManage(morgan);
  await expect(morgan.getByRole("heading", { name: CLUB, level: 2 })).toBeVisible();
  await shot(morgan, "club-01-manage", { ring: morgan.getByRole("link", { name: navigationWords.manage, exact: true }) });
  const turnOn = morgan.getByRole("switch", { name: manageWords.toggle });
  await turnOn.click();
  const link = morgan.getByLabel(manageWords.linkLabel(CLUB));
  await expect(link).toBeVisible();
  const joinPath = new URL(await link.inputValue()).pathname;
  await shot(morgan, "club-03-link-on", { top: morgan.getByRole("heading", { name: manageWords.link }), ring: link });

  // ---- Member: from the club's link to being in.
  const alex = await newPage(browser);
  await alex.goto(joinPath);
  await expect(alex.getByText(signInWords.join)).toBeVisible();
  await alex.getByLabel(signInWords.email).fill(people.alex.email);
  await shot(alex, "member-01-sign-in", { ring: alex.getByRole("button", { name: signInWords.request }) });
  await alex.getByRole("button", { name: signInWords.request }).click();
  await expect(alex.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();
  await shot(alex, "member-02-check-email");
  const code = joinPath.split("/").at(-1);
  await alex.goto(`/auth/verify?token=${encodeURIComponent(await takeNewestMagicLink(people.alex.email))}&join=${code}`);
  const finish = alex.getByRole("button", { name: signInWords.signIn, exact: true });
  await shot(alex, "member-03-finish", { ring: finish });
  await finishSignIn(alex, finish);
  await alex.getByLabel(homeWords.name).fill(people.alex.name);
  await shot(alex, "member-04-name", { ring: alex.getByRole("button", { name: homeWords.save, exact: true }) });
  await alex.getByRole("button", { name: homeWords.save, exact: true }).click();
  const ask = alex.getByRole("button", { name: homeWords.submit(CLUB) });
  await expect(ask).toBeVisible();
  await shot(alex, "member-05-ask", { ring: ask });
  await ask.click();
  await expect(alex.getByRole("heading", { name: homeWords.approval })).toBeVisible();
  await shot(alex, "member-06-waiting");

  // ---- Club manager: who is asking, adding someone, and the members.
  await openManage(morgan);
  const approve = morgan.getByRole("button", { name: manageWords.approve(people.alex.name) });
  await shot(morgan, "club-04-asking", { top: morgan.getByRole("heading", { name: manageWords.asking }), ring: approve });
  await approve.click();
  await expect(approve).toHaveCount(0);
  const addHeading = morgan.getByRole("heading", { name: manageWords.addSomeone });
  await morgan.getByLabel(manageWords.email).fill(people.jo.email);
  await morgan.getByLabel(manageWords.name).fill(people.jo.name);
  await shot(morgan, "club-05-add", { top: addHeading, ring: morgan.getByRole("button", { name: manageWords.add, exact: true }) });
  await morgan.getByRole("button", { name: manageWords.add, exact: true }).click();
  await expect(morgan.getByRole("status")).toContainText(people.jo.name);
  for (const name of players) {
    await admin.POST("/clubs/{clubId}/players", { params: clubPath, body: { name, email: emailOf(name) } });
  }
  // Someone let in ahead of time, with no player yet.
  await admin.POST("/clubs/{clubId}/invites", { params: clubPath, body: { email: people.dana.email } });
  // Most have signed in and said a little about themselves; the rest show "Not signed in yet". Their levels put the
  // first four in Winter Singles' Division 1, as a new league's ladder goes by rating.
  for (const [index, name] of players.slice(0, 5).entries()) {
    const them = await signedIn(emailOf(name));
    const [held] = (await them.GET("/players")).data!.players;
    const gender = (["Female", "Male", "Female", "Female", "Male"] as const)[index];
    await them.PUT("/players/{playerId}", { params: { path: { playerId: held.id } }, body: { name, gender } });
    // A level is the club's to give, each club its own.
    await admin.PUT("/clubs/{clubId}/members/{playerId}/level", {
      params: { path: { clubId: club.id, playerId: held.id } },
      body: { level: [5, 4, 4, 4, 3][index] },
    });
  }
  const jo = await newPage(browser);
  await signIn(jo, people.jo.email);

  const membersPath = `/manage/clubs/${club.id}/members`;
  await morgan.goto(membersPath);
  await shot(morgan, "club-07-members", { top: card(morgan, memberWords.current) });
  await morgan.getByRole("button", { name: memberActionWords.removePlayer(players[6]) }).click();
  await shot(morgan, "club-08-remove", { ring: morgan.getByRole("button", { name: memberActionWords.confirm }) });
  await morgan.keyboard.press("Escape");

  // ---- Club manager: a League manager.
  const role = morgan.getByRole("button", { name: memberActionWords.roleFor(people.jo.email) });
  await shot(morgan, "club-10-role", { top: role, ring: role });
  await role.click();
  const make = morgan.getByRole("button", { name: grantRole("LeagueManager") });
  await shot(morgan, "club-11-make", { ring: make });
  await make.click();
  await expect(morgan.getByText(ROLE_NAMES.LeagueManager, { exact: true })).toBeVisible();
  await openManage(morgan);
  await shot(morgan, "club-12-managers", { top: morgan.getByRole("heading", { name: /^Managers/ }) });

  // ---- Member: in the club.
  await alex.goto("/");
  await expect(alex.getByText(homeWords.noGames)).toBeVisible();
  await alex.goto("/profiles");
  await alex.getByRole("button", { name: profileWords.players.edit.title(people.alex.name) }).click();
  const edit = alex.getByRole("dialog", { name: profileWords.players.edit.title(people.alex.name) });
  await edit.getByLabel(playerFormWords.gender.label).selectOption("Female");
  await edit.getByRole("button", { name: profileWords.players.edit.submit }).click();
  await expect(alex.getByText(profileWords.players.noGender)).toBeHidden();

  // ---- League manager: a league of their own.
  await openManage(jo);
  await expect(jo.getByText(clubEventWords.noLeaguesToRun)).toBeVisible();
  await shot(jo, "league-01-manage", { ring: jo.getByRole("link", { name: clubEventWords.newLeague }) });
  await jo.getByRole("link", { name: clubEventWords.newLeague }).click();
  await jo.getByLabel(leagueSetupWords.name, { exact: true }).fill(LEAGUE);
  await jo.getByLabel(leagueSetupWords.starts).fill(starts);
  await jo.getByLabel(leagueSetupWords.ends).fill(ends);
  await shot(jo, "league-02-new");
  await shot(jo, "league-03-format", { top: jo.getByRole("group", { name: leagueSetupWords.standings }) });
  // Subs are allowed unless the League manager unticks the box; this league keeps them.
  const subsAllowed = jo.getByRole("checkbox", { name: leagueSetupWords.subs });
  await expect(subsAllowed).toBeChecked();
  const create = jo.getByRole("button", { name: leagueSetupWords.create });
  await create.click();
  await expect(jo.getByRole("heading", { name: LEAGUE, level: 1 })).toBeVisible();
  const leaguePath = new URL(jo.url()).pathname;
  const leagueId = leaguePath.split("/").at(-1)!;

  // ---- League manager: adding members; the rest are added the same way.
  const pick = jo.getByLabel(leagueManagerWords.player, { exact: true });
  await pick.selectOption({ label: players[0] });
  await shot(jo, "league-06-add", {
    top: card(jo, leagueManagerWords.addMember),
    ring: jo.getByRole("button", { name: leagueManagerWords.add }),
  });
  await jo.getByRole("button", { name: leagueManagerWords.add }).click();
  await expect(jo.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(players[0]);
  const addable = (await admin.GET("/leagues/{leagueId}/addable-players", { params: { path: { leagueId } } })).data!;
  for (const name of players.slice(1)) {
    const playerId = addable.players.find((player) => player.name === name)!.playerId;
    await admin.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path: { leagueId, playerId } } });
  }

  // ---- Member: asking to join it.
  await alex.goto("/leagues");
  const askLeague = alex.getByRole("button", { name: leagueWords.askLabel(LEAGUE) });
  await shot(alex, "member-08-join-league", { top: alex.getByRole("heading", { name: leagueWords.joinable }), ring: askLeague });
  await askLeague.click();
  await expect(alex.getByRole("button", { name: leagueWords.askLabel(LEAGUE) })).toHaveCount(0);

  // ---- League manager: who is asking, and starting it.
  await jo.goto(leaguePath);
  const approveLeague = jo.getByRole("button", { name: leagueManagerWords.approve(people.alex.name) });
  await shot(jo, "league-07-requests", { top: card(jo, leagueManagerWords.requests), ring: approveLeague });
  await approveLeague.click();
  await expect(jo.getByRole("list", { name: leagueManagerWords.inLeague })).toContainText(people.alex.name);
  const startLink = jo.getByRole("link", { name: leagueManagerWords.start });
  await startLink.click();
  await expect(jo.getByRole("heading", { name: leagueStartWords.ladder })).toBeVisible();
  await shot(jo, "league-09-ladder", { top: jo.getByRole("heading", { name: leagueStartWords.ladder }) });
  const start = jo.getByRole("button", { name: leagueStartWords.submit });
  await shot(jo, "league-10-start", { top: jo.getByRole("list", { name: "Division 2" }), ring: start });
  await start.click();
  await expect(jo.getByText("has started.")).toBeVisible();

  // ---- Member: this Stage's games.
  await alex.goto("/");
  await expect(alex.getByRole("heading", { name: LEAGUE, level: 2 })).toBeVisible();
  await shot(alex, "member-10-home-games");
  const ladder = (await admin.GET("/leagues/{leagueId}/ladder", { params: { path: { leagueId } } })).data!;
  const games = ladder.divisions.flatMap((division) =>
    division.games.map((game) => ({
      id: game.id,
      sides: [game.firstTeamId, game.secondTeamId].map((team) => division.competitors.find((entry) => entry.teamId === team)!.players[0]),
    })),
  );
  const gameOf = (one: string, two: string): (typeof games)[number] => {
    const found = games.find((game) => [one, two].every((name) => game.sides.some((side) => side.name === name)));
    if (!found) throw new Error(`${one} and ${two} don't play each other`);
    return found;
  };
  /** In the Stage, and not after today. */
  const day = (n: number): string => iso(new Date(Math.min(today.getTime(), Date.parse(starts) + n * 86_400_000)));

  const [priya, tom, nia, ella, chris, maya, ben] = players;

  // ---- Member: when they can play. Their usual week first, on Profiles: weekday evenings, weekends any time.
  await alex.goto("/profiles");
  await alex.getByRole("link", { name: usualWeekWords.title }).click();
  await expect(alex.getByRole("heading", { name: usualWeekWords.title, level: 1 })).toBeVisible();
  for (const weekday of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) {
    await alex.getByRole("group", { name: weekday }).getByText(usualWeekWords.window).click();
    await alex.getByLabel(availabilityWords.fromFor(weekday)).fill("18:00");
    await alex.getByLabel(availabilityWords.toFor(weekday)).fill("21:00");
  }
  await alex.getByRole("button", { name: usualWeekWords.submit }).click();
  await expect(alex.getByRole("status").filter({ hasText: weekNotices.words.done.saved })).toBeVisible();

  // Then the days Alex could play this Stage, from Home: four, one of them at a time of its own.
  const alexDays = [1, 3, 6, 8].map(ahead);
  const dayBox = (page: Page, day: string): Locator => page.getByRole("checkbox", { name: longDay(day), exact: true }).locator("xpath=..");
  await alex.goto("/");
  await alex.getByRole("link", { name: arrangeWords.yourAvailability }).click();
  await expect(alex.getByRole("heading", { name: availabilityWords.title, level: 1 })).toBeVisible();
  for (const day of alexDays) await dayBox(alex, day).click();
  await expect(alex.getByRole("list", { name: availabilityWords.days }).getByRole("listitem")).toHaveCount(alexDays.length);
  await shot(alex, "member-12-availability", { ring: alexDays.map((day) => dayBox(alex, day)) });
  const ownDay = longDay(alexDays[3]);
  await alex.getByRole("button", { name: `Change ${ownDay}` }).click();
  await alex.getByRole("group", { name: ownDay }).getByText("From – to").click();
  await alex.getByLabel(availabilityWords.fromFor(ownDay)).fill("17:00");
  await alex.getByLabel(availabilityWords.toFor(ownDay)).fill("21:00");
  const saveDays = alex.getByRole("button", { name: availabilityWords.save });
  await saveDays.click();
  await expect(alex.getByRole("status").filter({ hasText: "Got it!" })).toBeVisible();

  // Maya says when she's free, which no guide shows; then Alex opens their game, sees the days that suit both, and
  // agrees the first. Her evening on ahead(3) meets Alex's usual time on any weekday, and any time at the weekend, so
  // two days suit both whichever day the story runs.
  const mayaGame = gameOf(people.alex.name, maya);
  await (
    await signedIn(emailOf(maya))
  ).PUT("/leagues/{leagueId}/players/{playerId}/availability", {
    params: { path: { leagueId, playerId: mayaGame.sides.find((side) => side.name === maya)!.playerId } },
    body: {
      days: [
        { date: ahead(3), times: "Window", from: "18:30", to: "21:00" },
        { date: ahead(8), times: "AnyTime", from: null, to: null },
        { date: ahead(9), times: "AnyTime", from: null, to: null },
      ],
    },
  });
  await alex.goto(`/games/${mayaGame.id}`);
  const when = card(alex, arrangeWords.title);
  await expect(when.getByRole("list", { name: arrangeWords.shared.title }).getByRole("listitem")).toHaveCount(2);
  await when.getByLabel(arrangeWords.court.label).fill("Court 3");
  const agree = when.getByRole("button", { name: arrangeWords.save, exact: true });
  // From under the heading, so Save fits.
  await shot(alex, "member-15-when-to-play", { top: when.getByText(arrangeWords.shared.title), ring: agree });
  await agree.click();
  await expect(alex.getByRole("status").filter({ hasText: arrangementNotices.words.done.arranged })).toBeVisible();

  // Jo asks for confirmation for Alex and Chris's game.
  await jo.goto(leaguePath);
  const confirmScores = jo.getByRole("switch", { name: ladderWords.confirm });
  await confirmScores.click();
  await expect(jo.getByRole("status").filter({ hasText: "the other side is asked to confirm each score" })).toBeVisible();

  // ---- Member: a game played, and its score.
  await alex.goto(`/games/${gameOf(people.alex.name, chris).id}`);
  const enter = alex.getByRole("link", { name: resultWords.none.enter });
  await enter.click();
  await expect(alex.getByRole("heading", { name: scorePageWords.heading.enter })).toBeVisible();
  const games6 = async (page: Page, name: string, count: number): Promise<void> => {
    const more = page
      .getByRole("group", { name: new RegExp(`, ${name}$`) })
      .first()
      .getByRole("button", { name: stepperWords.more });
    for (let n = 0; n < count; n++) await more.click();
  };
  await games6(alex, people.alex.name, 6);
  await games6(alex, chris, 3);
  const save = alex.getByRole("button", { name: scoreFormWords.save.enter });
  await expect(save).toBeEnabled();
  await shot(alex, "member-21-score", { top: alex.getByLabel(scoreFormWords.playedOn.label), ring: save });
  await save.click();
  await expect(alex.getByRole("heading", { name: resultWords.score.title, level: 2 })).toBeVisible();

  const opponent = await newPage(browser);
  await signIn(opponent, emailOf(chris));
  await opponent.getByRole("list", { name: gameListWords.confirm.label }).getByRole("link").click();
  const confirm = opponent.getByRole("button", { name: confirmScoreWords.asked.confirm });
  await expect(confirm).toBeVisible();
  await shot(opponent, "member-22-confirm", {
    top: opponent.getByRole("heading", { name: resultWords.score.title, level: 2 }),
    ring: confirm,
  });
  await confirm.click();
  await expect(opponent.getByRole("status").filter({ hasText: scoreNotices.words.done.confirm })).toBeVisible();
  await opponent.context().close();
  await confirmScores.click();
  await expect(jo.getByRole("status").filter({ hasText: "New scores stand" })).toBeVisible();

  // The rest of the Stage, entered by the winners, or a winner's sub, but for two games the League manager settles.
  const submit = async (
    winner: string,
    loser: string,
    won: number,
    lost: number,
    n: number,
    tiebreak?: [number, number],
    sub?: { email: string; playerId: string },
  ): Promise<void> => {
    const game = gameOf(winner, loser);
    const email = sub?.email ?? (winner === people.alex.name ? people.alex.email : emailOf(winner));
    const first = game.sides[0].name === winner;
    await (
      await signedIn(email)
    ).POST("/games/{gameId}/players/{playerId}/score", {
      params: { path: { gameId: game.id, playerId: sub?.playerId ?? game.sides.find((side) => side.name === winner)!.playerId } },
      body: {
        playedOn: day(n),
        sets: [
          {
            first: first ? won : lost,
            second: first ? lost : won,
            firstTiebreak: tiebreak ? (first ? tiebreak[0] : tiebreak[1]) : null,
            secondTiebreak: tiebreak ? (first ? tiebreak[1] : tiebreak[0]) : null,
          },
        ],
        retirementWinner: null,
      },
    });
  };
  await submit(people.alex.name, maya, 6, 4, 9);

  // ---- Member: a sub. Dana, let in ahead of time, signs in and is in the club at once; she's in no league.
  const dana = await newPage(browser);
  await signIn(dana, people.dana.email);
  await dana.getByLabel(homeWords.name).fill(people.dana.name);
  await dana.getByRole("button", { name: homeWords.save, exact: true }).click();
  await expect(dana.getByText(homeWords.noGames)).toBeVisible();
  // Alex can't make the game against Ben, and picks Dana to play it.
  const benGame = gameOf(people.alex.name, ben);
  await alex.goto(`/games/${benGame.id}`);
  const cantMakeIt = card(alex, subWords.title);
  await cantMakeIt.getByRole("button", { name: subWords.pick }).click();
  await cantMakeIt.getByRole("combobox", { name: subWords.who.forYou }).fill(people.dana.name);
  await cantMakeIt.getByRole("option", { name: people.dana.name }).click();
  const saveSub = cantMakeIt.getByRole("button", { name: subWords.submit });
  await shot(alex, "member-17-cant-make-it", { ring: saveSub });
  await saveSub.click();
  // The game is theirs now: its heading names Dana for Alex.
  await expect(alex.getByRole("heading", { name: new RegExp(people.dana.name), level: 1 })).toBeVisible();
  await expect(alex.getByRole("status").filter({ hasText: subNotices.words.done.named })).toBeVisible();
  await shot(alex, "member-18-sub-named", {
    ring: alex.getByRole("button", { name: subWords.takeOut.label({ substitute: people.dana.name, replaced: people.alex.name }) }),
  });
  // Dana has it on her Home, to arrange and score.
  await dana.goto("/");
  const standingIn = dana.getByRole("region", { name: gameListWords.standingIn.title });
  await expect(standingIn).toContainText(gameListWords.forPlayer(people.alex.name));
  await shot(dana, "member-19-standing-in", { ring: standingIn.getByRole("link", { name: gameListWords.arrangeGame }) });
  // Dana plays it and enters the score; the win is Alex's.
  const [danaPlayer] = (await (await signedIn(people.dana.email)).GET("/players")).data!.players;
  await submit(people.alex.name, ben, 6, 2, 16, undefined, { email: people.dana.email, playerId: danaPlayer.id });
  await submit(chris, maya, 6, 5, 12, [7, 4]);
  await submit(chris, ben, 6, 1, 14);
  await submit(priya, tom, 6, 4, 5);
  await submit(priya, nia, 6, 2, 8);
  await submit(priya, ella, 6, 3, 13);
  await submit(tom, nia, 6, 4, 10);
  await submit(tom, ella, 6, 5, 15, [7, 5]);
  await alex.goto(`/leagues/${leagueId}`);
  await shot(alex, "member-24-standings", { top: alex.getByRole("heading", { name: leagueWords.division(2) }) });

  // ---- League manager: what is left, and closing the Stage.
  await jo.goto(leaguePath);
  const settle = jo.getByRole("list", { name: leagueManagerWords.unscored }).getByText(leagueManagerWords.settle, { exact: true }).first();
  await shot(jo, "league-14-todo", { top: card(jo, leagueManagerWords.beforeClose), ring: settle });
  await jo.goto(`/games/${gameOf(nia, ella).id}`);
  const record = jo.getByRole("link", { name: resultWords.none.record });
  const notPlayed = jo.getByRole("button", { name: resultWords.none.markNotPlayed });
  await shot(jo, "league-15-settle", { ring: [record, notPlayed] });
  await record.click();
  await expect(jo.getByRole("heading", { name: scorePageWords.heading.record })).toBeVisible();
  await games6(jo, nia, 6);
  await games6(jo, ella, 4);
  await jo.getByRole("button", { name: scoreFormWords.save.record }).click();
  await expect(jo.getByRole("heading", { name: resultWords.score.title, level: 2 })).toBeVisible();
  await jo.goto(`/games/${gameOf(maya, ben).id}`);
  await jo.getByRole("button", { name: resultWords.none.markNotPlayed }).click();
  await expect(jo.getByRole("button", { name: resultWords.notPlayed.undo })).toBeVisible();
  await jo.goto(`/games/${gameOf(people.alex.name, chris).id}`);
  const override = jo.getByRole("link", { name: resultWords.score.override });
  await shot(jo, "league-17-override", { ring: override });
  await jo.goto(leaguePath);
  const close = jo.getByRole("link", { name: stageCloseWords.heading(1) });
  await shot(jo, "league-19-ready", { top: card(jo, leagueManagerWords.beforeClose), ring: close });
  await close.click();
  await expect(jo.getByRole("heading", { name: stageCloseWords.heading(1) })).toBeVisible();
  await shot(jo, "league-20-close");
  const closeButton = jo.getByRole("button", { name: stageCloseWords.next(1) });
  await shot(jo, "league-21-next-stage", { top: jo.getByRole("heading", { name: "Stage 2", level: 2 }), ring: closeButton });
  await closeButton.click();
  await expect(jo.getByText(/Stage 1 is closed/)).toBeVisible();

  // ---- Member: up a Division.
  await alex.goto(`/leagues/${leagueId}`);
  await expect(alex.getByText(/^You're in/)).toBeVisible();
  await shot(alex, "member-25-promoted");

  // ---- Club manager: every league, and who runs each.
  await morgan.goto(leaguePath);
  const give = morgan.getByLabel(leagueManagerWords.give);
  await shot(morgan, "club-14-give", { top: card(morgan, /^Managers/), ring: give });

  // Everyone from here on replies, asks and signs in through the API as themselves, each with a session of their own.
  const sessions = new Map<string, Promise<Api>>();
  const apiOf = (name: string): Promise<Api> => {
    const email = emailFor(name);
    if (!sessions.has(email)) sessions.set(email, signedIn(email));
    return sessions.get(email)!;
  };
  const playerOf = async (name: string): Promise<string> =>
    (await (await apiOf(name)).GET("/players")).data!.players.find((player) => player.name === name)!.id;

  // More members, for the doubles league and the socials: the club's manager adds them, with a level each.
  for (const { name, level } of socialPlayers) {
    const added = (await admin.POST("/clubs/{clubId}/players", { params: clubPath, body: { name, email: emailOf(name) } })).data!;
    await admin.PUT("/clubs/{clubId}/members/{playerId}/level", {
      params: { path: { clubId: club.id, playerId: added.playerId } },
      body: { level },
    });
  }
  const [hana, leo, ruth, sid, zoe] = socialPlayers.map((player) => player.name);

  // ---- League manager: a doubles league, and people leaving it. Jo sets it up as on Winter Singles, which no guide
  // shows twice: four teams in one Division, started.
  const joApi = await apiOf(people.jo.name);
  const doubles = (
    await joApi.POST("/clubs/{clubId}/leagues", {
      params: clubPath,
      body: {
        name: DOUBLES,
        type: "DoublesMix",
        structure: "Divisional",
        startDate: starts,
        endDate: ends,
        stageLength: { count: 1, unit: "Months" },
        stageRoll: "Manual",
        scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
        standingsMode: "Standard",
        substitutesAllowed: true,
      },
    })
  ).data!;
  const doublesId = { path: { leagueId: doubles.id } };
  const doublesPath = `/manage/leagues/${doubles.id}`;
  const teams = [
    [people.alex.name, tom],
    [priya, chris],
    [nia, ben],
    [ella, maya],
  ];
  for (const name of teams.flat()) {
    await joApi.PUT("/leagues/{leagueId}/participants/{playerId}", {
      params: { path: { leagueId: doubles.id, playerId: await playerOf(name) } },
    });
  }
  for (const [first, second] of teams) {
    await joApi.POST("/leagues/{leagueId}/teams", {
      params: doublesId,
      body: { firstPlayerId: await playerOf(first), secondPlayerId: await playerOf(second) },
    });
  }
  const proposal = (await joApi.GET("/leagues/{leagueId}/start", { params: doublesId })).data!;
  await joApi.POST("/leagues/{leagueId}/start", {
    params: doublesId,
    body: {
      ladder: proposal.competitors.map((competitor) => competitor.teamId),
      divisions: [proposal.competitors.length],
      leftOut: [],
      removed: [],
    },
  });
  /** Either way round: "Nia Brooks & Ben Whitfield". */
  const teamOf = (name: string): string => {
    const pair = teams.find((team) => team.includes(name))!;
    return `(${pair[0]} & ${pair[1]}|${pair[1]} & ${pair[0]})`;
  };

  // ---- Member: asking to leave a league, and taking it back.
  await alex.goto("/leagues");
  const alexDoubles = alex.getByRole("region", { name: DOUBLES });
  await alexDoubles.getByRole("button", { name: withdrawalWords.ask, exact: true }).click();
  const leaving = alex.getByRole("dialog", { name: withdrawalWords.title(DOUBLES) });
  await shot(alex, "member-29-ask-to-leave", { ring: leaving.getByRole("button", { name: withdrawalWords.askLabel(DOUBLES) }) });
  await leaving.getByRole("button", { name: withdrawalWords.askLabel(DOUBLES) }).click();
  const takeBack = alexDoubles.getByRole("button", { name: withdrawalWords.cancel(DOUBLES) });
  await expect(takeBack).toBeVisible();
  await takeBack.click();
  await expect(alexDoubles.getByRole("button", { name: withdrawalWords.ask, exact: true })).toBeVisible();

  // Chris and Ben ask to leave it too, which no guide shows twice.
  for (const name of [chris, ben]) {
    await (
      await apiOf(name)
    ).POST("/leagues/{leagueId}/players/{playerId}/withdrawal", {
      params: { path: { ...doublesId.path, playerId: await playerOf(name) } },
    });
  }

  // ---- League manager: who asks to leave, a team kept with a new partner, and a team withdrawn.
  await jo.goto(doublesPath);
  const asking = card(jo, leagueManagerWords.asking);
  const requests = jo.getByRole("list", { name: leagueManagerWords.leaveRequests }).getByRole("listitem");
  await expect(requests).toHaveCount(2);
  await shot(jo, "league-23-asking-to-leave", {
    top: asking,
    ring: [
      requests.first().getByRole("button", { name: /^Approve / }),
      requests.first().getByRole("button", { name: /^Decline/ }),
      requests.first().getByRole("button", { name: leagueManagerWords.keepTeam }),
    ],
  });
  // Ben's team leaves: Nia and Ben keep their place until the close.
  await requests
    .filter({ hasText: ben })
    .getByRole("button", { name: /^Approve / })
    .click();
  const accepting = jo.getByRole("dialog", { name: new RegExp(`^${teamOf(ben)} leaving\\?$`) });
  await shot(jo, "league-24-accept", { ring: accepting.getByRole("button", { name: /^Approve: / }) });
  await accepting.getByRole("button", { name: /^Approve: / }).click();
  await expect(requests).toHaveCount(1);
  // Chris's team stays, with Dana as Priya's new partner.
  await requests.filter({ hasText: chris }).getByRole("button", { name: leagueManagerWords.keepTeam }).click();
  const keeping = jo.getByRole("dialog", { name: new RegExp(`^Change ${teamOf(chris)}'s partner\\?$`) });
  await keeping.getByLabel(partnerWords.newPartner, { exact: true }).selectOption({ label: people.dana.name });
  await shot(jo, "league-25-keep-the-team", { ring: keeping.getByRole("button", { name: partnerWords.submit }) });
  await keeping.getByRole("button", { name: partnerWords.submit }).click();
  await expect(jo.getByRole("status").filter({ hasText: partnerNotices.words.done.swapped })).toBeVisible();
  // Withdrawing a team straight away, without being asked: Ella and Maya's, which Jo doesn't do in the end.
  await jo
    .getByRole("button", { name: new RegExp(`^${leagueManagerWords.withdrawNamed(teamOf(ella))}$`) })
    .first()
    .click();
  const withdrawing = jo.getByRole("dialog", { name: new RegExp(`^Withdraw ${teamOf(ella)}\\?$`) });
  await shot(jo, "league-26-withdraw", { ring: withdrawing.getByRole("button", { name: leagueManagerWords.leave }) });
  await jo.keyboard.press("Escape");

  // ---- League manager: Tom leaves at the close; Alex plays on until then, with subs when needed.
  await jo.getByRole("button", { name: new RegExp(`^${partnerWords.trigger(teamOf(tom))}$`) }).click();
  const partner = jo.getByRole("dialog", { name: new RegExp(`^Change ${teamOf(tom)}'s partner\\?$`) });
  await partner.getByRole("radio", { name: tom }).check();
  await partner.getByRole("radio", { name: new RegExp(partnerWords.close) }).check();
  const atClose = partner.getByRole("button", { name: partnerWords.saveLater(tom) });
  await shot(jo, "league-27-partner", { ring: atClose });
  await atClose.click();
  await expect(jo.getByRole("status").filter({ hasText: partnerNotices.words.done.leaving })).toBeVisible();

  // ---- Member: what Alex sees of it.
  await alex.goto("/leagues");
  await expect(alexDoubles).toContainText(withdrawalWords.leaving);
  await shot(alex, "member-31-partner-leaving", { top: alexDoubles });

  // ---- League manager: naming Alex's new partner, from To do.
  await jo.goto(doublesPath);
  const partnersLeaving = jo.getByRole("list", { name: stageCloseWords.leavingList });
  await shot(jo, "league-28-name-partner", {
    top: card(jo, leagueManagerWords.beforeClose),
    ring: partnersLeaving.getByRole("button", { name: stageCloseWords.partner }),
  });
  await partnersLeaving.getByRole("button", { name: stageCloseWords.partner }).click();
  const naming = jo.getByRole("dialog", { name: partnerWords.replace(tom) });
  await naming.getByLabel(partnerWords.newPartner, { exact: true }).selectOption({ label: hana });
  await naming.getByRole("button", { name: partnerWords.submit }).click();
  await expect(jo.getByRole("status").filter({ hasText: partnerNotices.words.done.swapped })).toBeVisible();

  // ---- Club manager: the club's courts. Three are listed already, added the same way.
  for (const court of courts) await admin.POST("/clubs/{clubId}/courts", { params: clubPath, body: court });
  await openManage(morgan);
  await morgan.getByRole("button", { name: courtWords.addTo(CLUB) }).click();
  const addingCourt = morgan.getByRole("dialog", { name: courtWords.add, exact: true });
  await addingCourt.getByLabel(courtWords.number).fill("4");
  await addingCourt.getByLabel(courtWords.surface).selectOption("Acrylic");
  await addingCourt.getByRole("checkbox", { name: courtWords.lights }).check();
  await shot(morgan, "club-15-add-court", { ring: addingCourt.getByRole("button", { name: courtWords.submit }) });
  await addingCourt.getByRole("button", { name: courtWords.submit }).click();
  await expect(morgan.getByRole("status").filter({ hasText: courtName(4) })).toBeVisible();

  // ---- Club manager: a Social manager, and a member's level.
  await morgan.goto(membersPath);
  const niaRole = morgan.getByRole("button", { name: memberActionWords.roleFor(emailOf(nia)) });
  await niaRole.click();
  const makeSocial = morgan
    .getByRole("dialog", { name: memberActionWords.roleFor(nia) })
    .getByRole("button", { name: grantRole("SocialManager") });
  await makeSocial.click();
  await expect(morgan.getByText(ROLE_NAMES.SocialManager, { exact: true })).toBeVisible();
  await morgan.getByRole("button", { name: levelWords.open(people.alex.name) }).click();
  const grading = morgan.getByRole("dialog", { name: levelWords.title(people.alex.name) });
  await grading.getByLabel(memberSearchWords.level).selectOption("3");
  const saveLevel = grading.getByRole("button", { name: saveLevelLabel(people.alex.name) });
  await shot(morgan, "club-18-level", { ring: saveLevel });
  await saveLevel.click();
  await expect(morgan.getByRole("status").getByText(people.alex.name, { exact: true })).toBeVisible();
  // Jo runs socials too, which no guide shows twice.
  await admin.PUT("/clubs/{clubId}/social-managers/{userId}", {
    params: { path: { clubId: club.id, userId: await userId(people.jo.email) } },
  });

  // ---- Social manager: Nia creates Club Night, three days from now, on courts 1 to 3.
  const niaPage = await newPage(browser);
  await signIn(niaPage, emailOf(nia));
  await openManage(niaPage);
  const newSocial = niaPage.getByRole("link", { name: clubEventWords.newSocial });
  await shot(niaPage, "social-01-manage", { ring: newSocial });
  await newSocial.click();
  await expect(niaPage.getByRole("heading", { name: clubEventWords.newSocial, level: 1 })).toBeVisible();
  await niaPage.getByLabel("Name", { exact: true }).fill(CLUB_NIGHT);
  const clubNightDay = weekdayOf(ahead(3));
  await niaPage.getByLabel("Day", { exact: true }).selectOption(clubNightDay);
  await niaPage.getByLabel("Starts", { exact: true }).fill("19:00");
  await niaPage.getByLabel("Ends", { exact: true }).fill("21:00");
  await niaPage.getByLabel(socialFormWords.round, { exact: true }).fill("30");
  await shot(niaPage, "social-02-new");
  for (const court of courts) await niaPage.getByRole("checkbox", { name: courtLabel(court), exact: true }).check();
  const picked = niaPage.getByRole("list", { name: courtWords.picker.picked });
  await expect(picked.getByRole("listitem")).toHaveCount(courts.length);
  await shot(niaPage, "social-03-courts", { top: niaPage.getByRole("group", { name: courtWords.title, exact: true }), ring: picked });
  await niaPage.getByRole("group", { name: "Singles" }).getByText("Allowed", { exact: true }).click();
  const createSocial = niaPage.getByRole("button", { name: socialFormModeWords.create.save });
  await shot(niaPage, "social-04-format", {
    top: niaPage.getByText("From level", { exact: true }),
    ring: createSocial,
  });
  await createSocial.click();
  await expect(niaPage.getByRole("heading", { name: CLUB_NIGHT, level: 1 })).toBeVisible();
  await expect(niaPage.getByRole("status").filter({ hasText: "is open for replies now" })).toBeVisible();
  const clubNightId = /\/manage\/socials\/([0-9a-f-]+)/.exec(niaPage.url())![1];
  const clubNightPath = `/manage/socials/${clubNightId}`;
  const weekLinks = niaPage.getByRole("list", { name: "Weeks to come" }).getByRole("link");
  const dateOf = async (link: Locator): Promise<string> => /\/weeks\/(\d{4}-\d{2}-\d{2})$/.exec((await link.getAttribute("href"))!)![1];
  const night = await dateOf(weekLinks.first());
  const nextWeek = await dateOf(weekLinks.nth(1));
  await shot(niaPage, "social-05-created");
  // She gives it to Jo too, to run beside her.
  const giveSocial = niaPage.getByLabel(socialManagerWords.give);
  await giveSocial.selectOption({ label: people.jo.name });
  const giveThem = niaPage.getByRole("button", { name: socialManagerWords.submit });
  await shot(niaPage, "social-22-give", { top: card(niaPage, /^Managers/), ring: [giveSocial, giveThem] });
  await giveThem.click();
  await expect(niaPage.getByRole("list", { name: socialManagerWords.list(CLUB_NIGHT) })).toContainText(people.jo.name);

  // River Night, played today on courts 1 and 2: up and down the river, by level, keeping scores, in three rounds of 20
  // minutes. The club's manager creates it, which no guide shows, and gives it to Nia. Its list replies and is drawn
  // before it starts; its scores come later in the story.
  const clubCourts = (await admin.GET("/clubs/{clubId}/courts", { params: clubPath })).data!.courts;
  const courtId = (number: number): string => clubCourts.find((court) => court.number === number)!.id;
  const river = (
    await admin.POST("/clubs/{clubId}/socials", {
      params: clubPath,
      body: {
        name: RIVER_NIGHT,
        weekday: weekdayOf(iso(today)),
        startTime: RIVER_STARTS,
        endTime: "20:00",
        roundMinutes: 20,
        courtIds: [courtId(1), courtId(2)],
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
  const riverWeekPath = { path: { socialId: river.id, date: river.firstDate } };
  const reply = async (socialId: string, date: string, name: string, answer: "In" | "Maybe" | "Out", singles = false): Promise<void> => {
    await (
      await apiOf(name)
    ).PUT("/socials/{socialId}/sessions/{date}/replies/{playerId}", {
      params: { path: { socialId, date, playerId: await playerOf(name) } },
      body: { answer, happyToPlaySingles: singles },
    });
  };
  for (const name of [people.alex.name, priya, tom, ella, chris, hana, leo, zoe]) await reply(river.id, river.firstDate, name, "In");
  await admin.PUT("/socials/{socialId}/sessions/{date}/draw", { params: riverWeekPath });
  await admin.PUT("/socials/{socialId}/managers/{userId}", {
    params: { path: { socialId: river.id, userId: await userId(emailOf(nia)) } },
  });

  // ---- Morgan lists a coaching session and Alex finds it through Socials.
  await openManage(morgan);
  await morgan.getByRole("link", { name: manageCoachingWords.section.manage }).click();
  await morgan.getByRole("link", { name: manageCoachingWords.timetable.add }).click();
  const session = "Improvers";
  await morgan.getByLabel(manageCoachingWords.form.session.name.label).fill(session);
  await morgan.getByLabel(manageCoachingWords.form.session.places.label).fill("8");
  await morgan.getByRole("button", { name: manageCoachingWords.form.save }).click();
  await expect(morgan.getByRole("link", { name: session })).toBeVisible();
  await alex.goto("/socials");
  await alex.getByRole("main").getByRole("link", { name: coachingWords.link.title }).click();
  const coaching = alex.getByRole("region", { name: session });
  const coming = coaching.getByRole("group", { name: coachingWords.you.coming }).first();
  await shot(alex, "member-39-coaching", { top: coaching, ring: coming.getByRole("button", { name: "In", exact: true }) });

  // ---- Member: Club Night's replies. Three are in already; Alex is fourth, which makes a court, and happy to play singles.
  for (const name of [priya, tom, ella]) await reply(clubNightId, night, name, "In");
  await alex.goto("/socials");
  const clubNightCard = alex.getByRole("region", { name: CLUB_NIGHT });
  const replyLink = clubNightCard.getByRole("link", { name: /^Reply: / });
  await shot(alex, "member-32-socials", { top: clubNightCard, ring: replyLink });
  await replyLink.click();
  const alexReply = alex.getByRole("region", { name: people.alex.name });
  await alexReply.getByText(socialReplyWords.singles, { exact: true }).click();
  await expect(alexReply.getByRole("checkbox")).toBeChecked();
  const replyIn = alexReply.getByRole("button", { name: "In", exact: true });
  await shot(alex, "member-33-reply", { top: card(alex, "Your reply"), ring: replyIn });
  await replyIn.click();
  await expect(alex.getByRole("status").filter({ hasText: `Got it! ${people.alex.name} is in.` })).toBeVisible();
  await expect(alexReply).toContainText("You're playing");
  await shot(alex, "member-34-in", { ring: alexReply.getByText("You're playing").first() });
  // The rest reply: thirteen in for twelve places, so Dana waits; Sid's happy to play singles, and Maya's a maybe.
  for (const name of [chris, hana, leo, ruth, sid, zoe, ben, people.jo.name, people.dana.name])
    await reply(clubNightId, night, name, "In", name === sid);
  await reply(clubNightId, night, maya, "Maybe");

  // ---- Social manager: the week's page, and its list.
  const onTheList = (name: string): Locator =>
    niaPage.getByRole("list", { name: listPlannerWords.list }).getByRole("button", { name: new RegExp(`^${name}, place \\d`) });
  const listed = niaPage.getByRole("list", { name: listPlannerWords.list }).getByRole("listitem");
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  await expect(listed).toHaveCount(13);
  await shot(niaPage, "social-07-week", { ring: niaPage.getByRole("button", { name: "Change", exact: true }) });
  // A guest comes along: on the list, at the end.
  await niaPage.getByRole("button", { name: listAddWords.trigger }).click();
  const addToList = niaPage.getByRole("dialog", { name: listAddWords.title });
  await addToList.getByLabel(listAddWords.guest).fill(GUEST);
  await addToList.getByLabel(listAddWords.level).selectOption("3");
  await shot(niaPage, "social-08-add", { ring: addToList.getByRole("button", { name: listAddWords.submitGuest }) });
  await addToList.getByRole("button", { name: listAddWords.submitGuest }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: `${GUEST} is on the list, at the end` })).toBeVisible();
  await expect(listed).toHaveCount(14);
  // She moves the guest up to Jo's place, twelfth, by tapping one then the other: Lou plays, and Jo waits.
  await onTheList(GUEST).click();
  await expect(onTheList(GUEST)).toHaveAttribute("aria-pressed", "true");
  await shot(niaPage, "social-09-sort", { top: onTheList(people.alex.name), ring: [onTheList(GUEST), onTheList(people.jo.name)] });
  await onTheList(people.jo.name).click();
  await expect(listed.nth(11)).toContainText(GUEST);
  await expect(niaPage.getByRole("list", { name: listPlannerWords.list })).not.toHaveAttribute("aria-busy");
  // Taking someone off: Nia looks, and leaves Dana on.
  await niaPage.getByRole("button", { name: listPlannerWords.takeOff(people.dana.name), exact: true }).click();
  const takingOff = niaPage.getByRole("dialog", { name: listPlannerWords.takeOffTitle(people.dana.name) });
  await shot(niaPage, "social-10-take-off", { ring: takingOff.getByRole("button", { name: listPlannerWords.takeOffConfirm }) });
  await niaPage.keyboard.press("Escape");

  // ---- Social manager: the week after, and opening it early.
  await niaPage.goto(`${clubNightPath}/weeks/${nextWeek}`);
  await niaPage.getByRole("button", { name: "Change", exact: true }).click();
  await shot(niaPage, "social-11-change", { ring: niaPage.getByRole("button", { name: socialRunningWords.open }) });

  // ---- Social manager: Club Night's draw, a swap, and a place given to someone waiting.
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  const makeDraw = niaPage.getByRole("button", { name: socialDrawWords.make });
  await shot(niaPage, "social-13-make-draw", { top: card(niaPage, socialDrawWords.title), ring: makeDraw });
  await makeDraw.click();
  await expect(niaPage.getByRole("status").filter({ hasText: "The draw's made, and members can see their rounds now." })).toBeVisible();
  const roundTwo = niaPage.getByRole("list", { name: socialDrawWords.courts(2) }).getByRole("button");
  await roundTwo.nth(0).click();
  await expect(roundTwo.nth(0)).toHaveAttribute("aria-pressed", "true");
  await shot(niaPage, "social-15-swap", {
    top: niaPage.getByRole("list", { name: socialDrawWords.courts(2) }),
    ring: [roundTwo.nth(0), roundTwo.nth(2)],
  });
  await roundTwo.nth(2).click();
  await expect(niaPage.getByRole("status").filter({ hasText: /swapped, in round 2\.$/ })).toBeVisible();
  await expect(niaPage.locator("[aria-busy=true]")).toHaveCount(0);
  // Jo, waiting, takes Zoe's place for the evening: tap Jo, then Zoe in any round.
  const waitingJo = niaPage.getByRole("button", { name: socialDrawWords.waitingName(people.jo.name) });
  await waitingJo.click();
  const zoeInRound4 = niaPage.getByRole("button", { name: new RegExp(`^${zoe}, round 4, `) });
  await shot(niaPage, "social-16-give-place", {
    top: niaPage.getByRole("list", { name: socialDrawWords.courts(4) }),
    ring: [waitingJo, zoeInRound4],
  });
  await zoeInRound4.click();
  await expect(
    niaPage.getByRole("status").filter({ hasText: drawTapWords(false).gives({ player: people.jo.name, holder: zoe }) }),
  ).toBeVisible();
  await expect(niaPage.locator("[aria-busy=true]")).toHaveCount(0);
  // Tom can't come after all: his place is empty, and Nia gives it to Zoe, waiting.
  await reply(clubNightId, night, tom, "Out");
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  await niaPage.getByRole("button", { name: /^Empty place: tap to fill, round 1, / }).click();
  await niaPage.getByRole("button", { name: socialDrawWords.waitingName(zoe) }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: drawTapWords(false).gives({ player: zoe, holder: null }) })).toBeVisible();
  await expect(niaPage.locator("[aria-busy=true]")).toHaveCount(0);

  // ---- Club manager: court 3 closes on the night, for its lights to be fixed. Club Night still plays on it.
  await openManage(morgan);
  await morgan.getByRole("button", { name: courtWords.edit(3) }).click();
  const courtThree = morgan.getByRole("dialog", { name: courtName(3), exact: true });
  const closing = courtThree.getByRole("group", { name: courtWords.close, exact: true });
  await closing.getByLabel(courtWords.first).fill(night);
  await closing.getByLabel(courtWords.last).fill(night);
  await shot(morgan, "club-19-close-court", { top: closing, ring: closing.getByRole("button", { name: courtWords.closeCourt(3) }) });
  await closing.getByRole("button", { name: courtWords.closeCourt(3) }).click();
  await expect(morgan.getByRole("status").filter({ hasText: courtName(3) })).toBeVisible();

  // ---- Social manager: the week gives her a heads-up. She takes court 3 off it, and the draw's out of date; then
  // she picks court 4 in its place.
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  await expect(niaPage.getByRole("main")).toContainText("Heads-up: Court 3 is closed");
  await niaPage.getByRole("link", { name: socialRunningWords.pickCourts(1) }).click();
  const weekCourts = niaPage.getByRole("group", { name: courtWords.title, exact: true });
  await weekCourts.getByRole("checkbox", { name: courtLabel(courts[2]), exact: true }).uncheck();
  await niaPage.getByRole("button", { name: socialFormModeWords.week.save }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();
  await shot(niaPage, "social-18-out-of-date", { top: card(niaPage, socialDrawWords.title) });
  await niaPage.goto(`${clubNightPath}/weeks/${night}/edit`);
  await weekCourts.getByRole("checkbox", { name: `${courtName(4)} · Acrylic · ${courtWords.lights}`, exact: true }).check();
  await niaPage.getByRole("button", { name: socialFormModeWords.week.save }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();
  // Out of date still, the draw's made again from the list as it is now.
  if (await niaPage.getByText(socialDrawWords.staleTitle).isVisible()) {
    await niaPage.getByRole("button", { name: socialDrawWords.remake }).click();
    await niaPage
      .getByRole("dialog", { name: socialDrawWords.remakeTitle })
      .getByRole("button", { name: socialDrawWords.confirmRemake })
      .click();
    await expect(niaPage.getByText(socialDrawWords.staleTitle)).toHaveCount(0);
  }

  // ---- Club manager: court 3's lights are fixed early, so its closure goes.
  await morgan.getByRole("button", { name: courtWords.edit(3) }).click();
  await courtThree.getByRole("button", { name: `${courtWords.remove} ${courtWords.closure(formatDayAndMonth(night))}` }).click();
  await expect(morgan.getByRole("status").filter({ hasText: courtName(3) })).toBeVisible();

  // ---- Member: Alex's evening at Club Night.
  await alex.goto(`/socials/${clubNightId}/weeks/${night}`);
  await expect(alex.getByRole("list", { name: `${people.alex.name}'s night` }).getByRole("listitem")).toHaveCount(4);
  await shot(alex, "member-35-night", { top: card(alex, socialDrawWords.title) });

  // ---- River Night: once it's under way, scores go in, and round 2 follows from round 1's.
  const riverWeek = async (): Promise<components["schemas"]["GetSocialSessionResponse"]> =>
    (await admin.GET("/socials/{socialId}/sessions/{date}", { params: riverWeekPath })).data!;
  setClock(new Date(`${iso(today)}T${RIVER_STARTS}:30Z`));
  await expect.poll(async () => (await riverWeek()).status).toBe("Started");
  await alex.goto(`/socials/${river.id}/weeks/${river.firstDate}`);
  const putIn = alex.getByRole("button", { name: /^Put the score in, round 1, / });
  await putIn.click();
  const scoring = alex.getByRole("dialog", { name: /^Round 1 · / });
  // Alex's side wins, whichever side of the net the draw put it.
  const alexSide = scoring.getByRole("spinbutton", { name: people.alex.name });
  await alexSide.fill("6");
  for (const box of await scoring.getByRole("spinbutton").all()) if ((await box.inputValue()) === "") await box.fill("4");
  await shot(alex, "member-37-social-score", { ring: scoring.getByRole("button", { name: socialScoreWords.save }) });
  await scoring.getByRole("button", { name: socialScoreWords.save }).click();
  await expect(alex.getByRole("status").filter({ hasText: /^Got it! Round 1's score is in/ })).toBeVisible();
  // The other court's score, from one of its players.
  const roundOne = (await riverWeek()).draw!.rounds[0];
  const other = roundOne.games.find((game) => game.score === null)!;
  const scorer = other.side1[0].name!;
  await (
    await apiOf(scorer)
  ).PUT("/socials/{socialId}/sessions/{date}/games/{gameId}/score", {
    params: { path: { ...riverWeekPath.path, gameId: other.id } },
    body: { side1: 6, side2: 2 },
  });
  await alex.reload();
  await expect(alex.getByRole("list", { name: `${people.alex.name}'s night` }).getByRole("listitem")).toHaveCount(2);
  await shot(alex, "member-38-social-scored", { top: card(alex, socialDrawWords.title) });

  // ---- Social manager: the river, its scores, and adding a game played otherwise.
  await niaPage.goto(`/manage/socials/${river.id}/weeks/${river.firstDate}`);
  await expect(niaPage.getByRole("heading", { name: /^Round 2/ })).toBeVisible();
  await shot(niaPage, "social-20-river", { top: niaPage.getByRole("heading", { name: /^Round 1/ }) });
  await niaPage.getByRole("button", { name: addGameWords.title }).click();
  const addGame = niaPage.getByRole("dialog", { name: addGameWords.title });
  const oneSide = addGame.getByRole("group", { name: addGameWords.one });
  const otherSide = addGame.getByRole("group", { name: addGameWords.other });
  await oneSide.getByLabel(addGameWords.first).selectOption({ label: people.alex.name });
  await oneSide.getByLabel(addGameWords.partner).selectOption({ label: priya });
  await oneSide.getByLabel(addGameWords.games).fill("6");
  await otherSide.getByLabel(addGameWords.first).selectOption({ label: hana });
  await otherSide.getByLabel(addGameWords.partner).selectOption({ label: leo });
  await otherSide.getByLabel(addGameWords.games).fill("3");
  await shot(niaPage, "social-21-add-game", { ring: addGame.getByRole("button", { name: addGameWords.submit }) });
  await niaPage.keyboard.press("Escape");

  // ---- Member: a child on the same login. Last, so the socials' pages answer for Alex alone.
  await alex.goto("/profiles");
  await alex.getByRole("button", { name: profileWords.players.add.another }).click();
  const child = alex.getByRole("dialog", { name: profileWords.players.add.title });
  await child.getByLabel(profileWords.players.add.nameLabel).fill("Sam Carter");
  await shot(alex, "member-27-child", { ring: child.getByRole("button", { name: profileWords.players.add.submit }) });
  await child.getByRole("button", { name: profileWords.players.add.submit }).click();
  await expect(alex.getByRole("button", { name: profileWords.players.edit.title("Sam Carter") })).toBeVisible();
  await alex.getByRole("button", { name: switcherWords.switchPlayer }).click();
  await shot(alex, "member-28-switch", {
    ring: alex.getByRole("dialog", { name: switcherWords.title }).getByRole("button", { name: "Sam Carter" }),
  });

  // ---- Social manager: Morning Squad, invitation only. The club's manager creates it, which no guide shows, and
  // gives it to Nia, who makes it invitation only and invites members.
  const squad = (
    await admin.POST("/clubs/{clubId}/socials", {
      params: clubPath,
      body: {
        name: SQUAD,
        weekday: clubNightDay,
        startTime: "10:00",
        endTime: "12:00",
        roundMinutes: 30,
        courtIds: [courtId(1), courtId(2)],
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
  await admin.PUT("/socials/{socialId}/managers/{userId}", {
    params: { path: { socialId: squad.id, userId: await userId(emailOf(nia)) } },
  });
  await niaPage.goto(`/manage/socials/${squad.id}/edit`);
  const invitationOnly = niaPage.getByRole("checkbox", { name: /^Invitation only/ });
  await invitationOnly.check();
  const saveSettings = niaPage.getByRole("button", { name: socialFormModeWords.edit.save });
  await saveSettings.click();
  await expect(niaPage.getByRole("heading", { name: SQUAD, level: 1 })).toBeVisible();
  const invitations = niaPage.getByRole("region", { name: invitationWords.label });
  const inviteMember = invitations.getByLabel(invitationWords.invite);
  const inviteThem = invitations.getByRole("button", { name: invitationWords.submit });
  await inviteMember.selectOption({ label: priya });
  await inviteThem.click();
  await expect(niaPage.getByRole("status").filter({ hasText: `All set! ${priya} is invited.` })).toBeVisible();
  await inviteMember.selectOption({ label: people.alex.name });
  await shot(niaPage, "social-24-invite", { top: invitations, ring: [inviteMember, inviteThem] });
});
