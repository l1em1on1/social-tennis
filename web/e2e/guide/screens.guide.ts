import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { api, type Api } from "../support/api";
import { signInThroughApi, takeNewestMagicLink } from "../support/auth";

/**
 * The screenshots of the how-to guides, in the order they are taken:
 * a club is set up, a member joins it, a league is created and started, its
 * players say when they can play and bring in a sub, and it's scored and
 * closed. Then a doubles league, where players leave and a partner is swapped;
 * the club's courts, a Social manager and a level; and three socials: Club
 * Night, with its list and draw; River Night, played today, up and down the
 * river with scores; and Morning Squad, invitation only. Everyone in it is made
 * up. Needs an empty database, ten days left in the month (the days picked are
 * in this month's Stage), and to start by 21:00 in London: River Night starts a
 * few minutes after the story reaches it, and runs an hour.
 */

const OUT = process.env.GUIDE_OUT ?? "/guide";
/** What the guides show in place of the test stack's own address. */
const SHOWN_ADDRESS = "https://your-club.example";

const CLUB = "Riverside Tennis Club";
const LEAGUE = "Winter Singles";
const people = {
  morgan: { name: "Morgan Ellis", email: "morgan.ellis@example.com" },
  jo: { name: "Jo Bennett", email: "jo.bennett@example.com" },
  alex: { name: "Alex Carter", email: "alex.carter@example.com" },
  /** Let in ahead of time by the club's manager; signs in later, and stands in for Alex as a sub. */
  dana: { name: "Dana Price", email: "dana.price@example.com" },
};
const players = ["Priya Shah", "Tom Okafor", "Nia Brooks", "Ella Grant", "Chris Lee", "Maya Ross", "Ben Whitfield"];
/** The email address of a player the story adds by name. */
const emailOf = (name: string) => `${name.toLowerCase().replace(" ", ".")}@example.com`;
/** The email address anyone in the story signs in with. */
const emailFor = (name: string) => Object.values(people).find((person) => person.name === name)?.email ?? emailOf(name);

const DOUBLES = "Winter Doubles";
const CLUB_NIGHT = "Club Night";
const RIVER_NIGHT = "River Night";
/** An invitation-only social, which Nia runs. */
const SQUAD = "Morning Squad";
/** Members who come along to the socials, added once the leagues are under way, each with the level the club gave them. */
const socialPlayers = [
  { name: "Hana Mori", level: 4 },
  { name: "Leo Hart", level: 3 },
  { name: "Ruth Adams", level: 2 },
  { name: "Sid Khan", level: 3 },
  { name: "Zoe Quinn", level: 4 },
];
/** Someone with no account, whom Club Night's manager puts on its list. */
const GUEST = "Lou Fisher";
/** The club's courts, added before the socials; its manager adds a fourth on Manage. */
const courts: { number: number; surface: components["schemas"]["CourtSurface"]; lights: boolean }[] = [
  { number: 1, surface: "Astro", lights: false },
  { number: 2, surface: "Astro", lights: true },
  { number: 3, surface: "Acrylic", lights: true },
];
/** A court as the forms say it: "Court 2 · Astro · Lights". */
const courtLabel = ({ number, surface, lights }: { number: number; surface: string; lights: boolean }) =>
  [`Court ${number}`, surface, ...(lights ? ["Lights"] : [])].join(" · ");

/** The time where the club is, now: its weekday, and minutes into the day. */
function londonNow(): { weekday: components["schemas"]["Weekday"]; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((each) => each.type === type)!.value;
  return { weekday: part("weekday") as components["schemas"]["Weekday"], minutes: Number(part("hour")) * 60 + Number(part("minute")) };
}
const hhmmOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const iso = (date: Date) => date.toISOString().slice(0, 10);
const today = new Date();
/** The league runs from this month's first day to the end of the month after next, so Stage 1 is this month. */
const starts = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)));
const ends = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 3, 0)));
/** Stage 1's last day: the end of this month. */
const stageOneEnds = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)));
/** A day still to come, `n` days from today, for saying when someone could play. */
const ahead = (n: number) => iso(new Date(today.getTime() + n * 86_400_000));
/** A day as the availability calendar labels its box: "Thursday 3 December". */
const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** The API as `email`, with a session of its own, for setting up what no guide shows. */
const signedIn = async (email: string): Promise<Api> => api((await signInThroughApi(email)).token);

async function newPage(browser: Browser): Promise<Page> {
  return await (await browser.newContext()).newPage();
}

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(`/auth/verify?token=${encodeURIComponent(await takeNewestMagicLink(email))}`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
}

/** Manage, once it has moved on to its Club's page: a picture can't be taken while the page changes. */
async function openManage(page: Page) {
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
 * One screenshot: `top` is scrolled to just under the header, and `ring` is
 * what the guide says to press. Rings are drawn by the page's own script
 * (CSSOM), as its Content-Security-Policy allows no style of ours. The test
 * stack's address is shown as an example one, and nothing keeps the focus.
 */
async function shot(page: Page, name: string, { top, ring }: { top?: Locator; ring?: Locator | Locator[] } = {}) {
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

const card = (page: Page, title: string | RegExp) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title }) })
    .first();

test("the guides' screenshots", async ({ browser }) => {
  // Over the config's timeout: River Night's scores wait for it to start, which can be ten minutes off.
  test.setTimeout(1_800_000);
  // Before any picture is written over: Maya's last day, ahead(9), is the furthest anyone picks.
  if (ahead(9) > stageOneEnds) throw new Error(`Take the pictures with ten days left in the month: Stage 1 ends ${stageOneEnds}`);
  // River Night is played this evening, and ends before midnight.
  if (londonNow().minutes > 21 * 60) throw new Error("Take the pictures before 21:00 in London: River Night is played the same evening");
  mkdirSync(OUT, { recursive: true });
  converter = await newPage(browser);

  // Nothing the guides show: an Admin makes the club and its manager, who signs in and takes a name.
  const admin = await signedIn("admin@example.com");
  const club = (await admin.POST("/clubs", { body: { name: CLUB } })).data!;
  const clubPath = { path: { clubId: club.id } };
  const morgan = await newPage(browser);
  await signIn(morgan, people.morgan.email);
  await morgan.getByLabel("Your name").fill(people.morgan.name);
  await morgan.getByRole("button", { name: "Save", exact: true }).click();
  await expect(morgan.getByTestId("acting-player")).toHaveAttribute("title", people.morgan.name);
  const userId = async (email: string) =>
    (await admin.GET("/users", { params: { query: { q: email } } })).data!.users.find((user) => user.email === email)!.id;
  await admin.PUT("/clubs/{clubId}/managers/{userId}", {
    params: { path: { clubId: club.id, userId: await userId(people.morgan.email) } },
  });

  // ---- Club manager: the club, and its join link.
  await openManage(morgan);
  await expect(morgan.getByRole("heading", { name: CLUB, level: 2 })).toBeVisible();
  await shot(morgan, "club-01-manage", { ring: morgan.getByRole("link", { name: "Manage" }) });
  const turnOn = morgan.getByRole("switch", { name: "People can ask to join with a link" });
  await shot(morgan, "club-02-link-off", { top: morgan.getByRole("heading", { name: "Join link" }), ring: turnOn });
  await turnOn.click();
  const link = morgan.getByLabel(`Link to ask to join ${CLUB}`);
  await expect(link).toBeVisible();
  const joinPath = new URL(await link.inputValue()).pathname;
  await shot(morgan, "club-03-link-on", { top: morgan.getByRole("heading", { name: "Join link" }), ring: link });

  // ---- Member: from the club's link to being in.
  const alex = await newPage(browser);
  await alex.goto(joinPath);
  await expect(alex.getByText("Sign in first, then you can ask to join the club.")).toBeVisible();
  await alex.getByLabel("Email address").fill(people.alex.email);
  await shot(alex, "member-01-sign-in", { ring: alex.getByRole("button", { name: "Email me a sign-in link" }) });
  await alex.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(alex.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await shot(alex, "member-02-check-email");
  const code = joinPath.split("/").at(-1);
  await alex.goto(`/auth/verify?token=${encodeURIComponent(await takeNewestMagicLink(people.alex.email))}&join=${code}`);
  const finish = alex.getByRole("button", { name: "Sign in", exact: true });
  await shot(alex, "member-03-finish", { ring: finish });
  await finish.click();
  await alex.getByLabel("Your name").fill(people.alex.name);
  await shot(alex, "member-04-name", { ring: alex.getByRole("button", { name: "Save", exact: true }) });
  await alex.getByRole("button", { name: "Save", exact: true }).click();
  const ask = alex.getByRole("button", { name: `Ask to join ${CLUB}` });
  await expect(ask).toBeVisible();
  await shot(alex, "member-05-ask", { ring: ask });
  await ask.click();
  await expect(alex.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();
  await shot(alex, "member-06-waiting");

  // ---- Club manager: who is asking, adding someone, and the members.
  await openManage(morgan);
  const approve = morgan.getByRole("button", { name: `Approve ${people.alex.name}` });
  await shot(morgan, "club-04-asking", { top: morgan.getByRole("heading", { name: /^Asking to join/ }), ring: approve });
  await approve.click();
  await expect(approve).toHaveCount(0);
  const addHeading = morgan.getByRole("heading", { name: "Add someone" });
  await morgan.getByLabel("Their email address").fill(people.jo.email);
  await morgan.getByLabel("Name (optional)").fill(people.jo.name);
  await shot(morgan, "club-05-add", { top: addHeading, ring: morgan.getByRole("button", { name: "Add", exact: true }) });
  await morgan.getByRole("button", { name: "Add", exact: true }).click();
  await expect(morgan.getByRole("status")).toContainText(`${people.jo.name} is in the club`);
  await shot(morgan, "club-06-added", { ring: morgan.getByRole("status") });
  for (const name of players) {
    await admin.POST("/clubs/{clubId}/players", { params: clubPath, body: { name, email: emailOf(name) } });
  }
  // Someone let in ahead of time, with no player yet.
  await admin.POST("/clubs/{clubId}/invites", { params: clubPath, body: { email: people.dana.email } });
  // Most have signed in and said a little about themselves; the rest show "Not signed in yet".
  for (const [index, name] of players.slice(0, 5).entries()) {
    const them = await signedIn(emailOf(name));
    const [held] = (await them.GET("/players")).data!.players;
    const gender = (["Female", "Male", "Female", "Female", "Male"] as const)[index];
    await them.PUT("/players/{playerId}", { params: { path: { playerId: held.id } }, body: { name, gender } });
    // A level is the club's to give, each club its own.
    await admin.PUT("/clubs/{clubId}/members/{playerId}/level", {
      params: { path: { clubId: club.id, playerId: held.id } },
      body: { level: [3, 4, 2, 3, 2][index] },
    });
  }
  const jo = await newPage(browser);
  await signIn(jo, people.jo.email);

  const membersPath = `/manage/clubs/${club.id}/members`;
  await morgan.goto(membersPath);
  await shot(morgan, "club-07-members", { top: card(morgan, "In the club") });
  await morgan.getByRole("button", { name: `Remove ${players[6]}` }).click();
  await shot(morgan, "club-08-remove", { ring: morgan.getByRole("button", { name: "Remove from club" }) });
  await morgan.keyboard.press("Escape");
  await shot(morgan, "club-09-invites", { top: card(morgan, "Pre-approved, no player yet") });

  // ---- Club manager: a League manager.
  const role = morgan.getByRole("button", { name: `Role for ${people.jo.email}` });
  await shot(morgan, "club-10-role", { top: role, ring: role });
  await role.click();
  const make = morgan.getByRole("button", { name: /^Make league manager/ });
  await shot(morgan, "club-11-make", { ring: make });
  await make.click();
  await expect(morgan.getByText("League manager", { exact: true })).toBeVisible();
  await openManage(morgan);
  await shot(morgan, "club-12-managers", { top: morgan.getByRole("heading", { name: /^Managers/ }) });

  // ---- Member: in the club.
  await alex.goto("/");
  await expect(alex.getByText("No games yet")).toBeVisible();
  await alex.goto("/profiles");
  await alex.getByRole("button", { name: `Edit ${people.alex.name}` }).click();
  const edit = alex.getByRole("dialog", { name: `Edit ${people.alex.name}` });
  await edit.getByLabel("Plays as").selectOption("Female");
  await shot(alex, "member-07-profile", { ring: edit.getByRole("button", { name: "Save" }) });
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(alex.getByText("No gender yet")).toBeHidden();

  // ---- League manager: a league of their own.
  await openManage(jo);
  await expect(jo.getByText("You don't run a league here yet.")).toBeVisible();
  await shot(jo, "league-01-manage", { ring: jo.getByRole("link", { name: "New league" }) });
  await jo.getByRole("link", { name: "New league" }).click();
  await jo.getByLabel("Name", { exact: true }).fill(LEAGUE);
  await jo.getByLabel("Starts").fill(starts);
  await jo.getByLabel("Ends").fill(ends);
  await shot(jo, "league-02-new");
  await shot(jo, "league-03-format", { top: jo.getByRole("group", { name: "Standings" }) });
  // Subs are allowed unless the League manager unticks the box; this league keeps them.
  const subsAllowed = jo.getByRole("checkbox", { name: /Subs allowed/ });
  await expect(subsAllowed).toBeChecked();
  const create = jo.getByRole("button", { name: "Create League" });
  await shot(jo, "league-04-subs-allowed", {
    top: jo.getByRole("group", { name: "Sets" }),
    ring: [subsAllowed.locator("xpath=.."), create],
  });
  await create.click();
  await expect(jo.getByRole("heading", { name: LEAGUE, level: 1 })).toBeVisible();
  const leaguePath = new URL(jo.url()).pathname;
  const leagueId = leaguePath.split("/").at(-1)!;
  await shot(jo, "league-05-created");

  // ---- League manager: adding members; the rest are added the same way.
  const pick = jo.getByLabel("Player", { exact: true });
  await pick.selectOption({ label: players[0] });
  await shot(jo, "league-06-add", { top: card(jo, "Add a club member"), ring: jo.getByRole("button", { name: "Add to league" }) });
  await jo.getByRole("button", { name: "Add to league" }).click();
  await expect(jo.getByRole("list", { name: "Players in the league" })).toContainText(players[0]);
  const addable = (await admin.GET("/leagues/{leagueId}/addable-players", { params: { path: { leagueId } } })).data!;
  for (const name of players.slice(1)) {
    const playerId = addable.players.find((player) => player.name === name)!.playerId;
    await admin.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path: { leagueId, playerId } } });
  }

  // ---- Member: asking to join it.
  await alex.goto("/leagues");
  const askLeague = alex.getByRole("button", { name: /Ask to join/ });
  await shot(alex, "member-08-join-league", { top: alex.getByRole("heading", { name: "You can join" }), ring: askLeague });
  await askLeague.click();
  await expect(alex.getByRole("button", { name: /Ask to join/ })).toHaveCount(0);
  await shot(alex, "member-09-asked", { top: alex.getByRole("heading", { name: "You can join" }) });

  // ---- League manager: who is asking, and starting it.
  await jo.goto(leaguePath);
  const approveLeague = jo.getByRole("button", { name: `Approve ${people.alex.name}` });
  await shot(jo, "league-07-requests", { top: card(jo, "Join requests"), ring: approveLeague });
  await approveLeague.click();
  await expect(jo.getByRole("list", { name: "Players in the league" })).toContainText(people.alex.name);
  const startLink = jo.getByRole("link", { name: "Start the league" });
  await shot(jo, "league-08-ready", { ring: startLink });
  await startLink.click();
  await expect(jo.getByRole("heading", { name: "Starting ladder" })).toBeVisible();
  await shot(jo, "league-09-ladder", { top: jo.getByRole("heading", { name: "Starting ladder" }) });
  const start = jo.getByRole("button", { name: "Confirm and start" });
  await shot(jo, "league-10-start", { top: jo.getByRole("list", { name: "Division 2" }), ring: start });
  await start.click();
  await expect(jo.getByText("has started.")).toBeVisible();
  await shot(jo, "league-11-started");
  // Subs can be turned off at any time; the league keeps them on.
  const subsCard = card(jo, /^Subs$/);
  await shot(jo, "league-12-subs", { top: subsCard, ring: subsCard.getByRole("switch", { name: "Players can bring in a sub" }) });

  // ---- Member: this month's games, the ladder, and a score.
  await alex.goto("/");
  await expect(alex.getByRole("heading", { name: LEAGUE, level: 2 })).toBeVisible();
  await shot(alex, "member-10-home-games");
  await alex.goto(`/leagues/${leagueId}`);
  await expect(alex.getByText(/^You're in/)).toBeVisible();
  await shot(alex, "member-11-ladder");
  const ladder = (await admin.GET("/leagues/{leagueId}/ladder", { params: { path: { leagueId } } })).data!;
  const games = ladder.divisions.flatMap((division) =>
    division.games.map((game) => ({
      id: game.id,
      sides: [game.firstTeamId, game.secondTeamId].map((team) => division.competitors.find((entry) => entry.teamId === team)!.players[0]),
    })),
  );
  const gameOf = (one: string, two: string) => {
    const found = games.find((game) => [one, two].every((name) => game.sides.some((side) => side.name === name)));
    if (!found) throw new Error(`${one} and ${two} don't play each other`);
    return found;
  };
  /** A day in the Stage, and not after today, for a game played. */
  const day = (n: number) => iso(new Date(Math.min(today.getTime(), Date.parse(starts) + n * 86_400_000)));

  const [priya, tom, nia, ella, chris, maya, ben] = players;

  // ---- Member: when they can play. Their usual week first, on Profiles: weekday evenings, weekends any time.
  await alex.goto("/profiles");
  await alex.getByRole("link", { name: "Your usual week" }).click();
  await expect(alex.getByRole("heading", { name: "Your usual week", level: 1 })).toBeVisible();
  for (const weekday of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) {
    await alex.getByRole("group", { name: weekday }).getByText("From – to").click();
    await alex.getByLabel(`${weekday}, from`).fill("18:00");
    await alex.getByLabel(`${weekday}, to`).fill("21:00");
  }
  // The whole day: a ring around one segment of its control would be cut off by the control's own edge.
  await shot(alex, "member-14-usual-week", { ring: alex.getByRole("group", { name: "Monday" }) });
  await alex.getByRole("button", { name: "Save my week" }).click();
  await expect(alex.getByRole("status").filter({ hasText: "All set!" })).toBeVisible();

  // Then the days Alex could play this Stage, from Home: four, one of them at a time of its own.
  const alexDays = [1, 3, 6, 8].map(ahead);
  const dayBox = (page: Page, day: string) => page.getByRole("checkbox", { name: longDay(day), exact: true }).locator("xpath=..");
  await alex.goto("/");
  await alex.getByRole("link", { name: "Your availability" }).click();
  await expect(alex.getByRole("heading", { name: "Your availability", level: 1 })).toBeVisible();
  for (const day of alexDays) await dayBox(alex, day).click();
  await expect(alex.getByRole("list", { name: "Your days" }).getByRole("listitem")).toHaveCount(alexDays.length);
  await shot(alex, "member-12-availability", { ring: alexDays.map((day) => dayBox(alex, day)) });
  const ownDay = longDay(alexDays[3]);
  await alex.getByRole("button", { name: `Change ${ownDay}` }).click();
  await alex.getByRole("group", { name: ownDay }).getByText("From – to").click();
  await alex.getByLabel(`${ownDay}, from`).fill("17:00");
  await alex.getByLabel(`${ownDay}, to`).fill("21:00");
  const saveDays = alex.getByRole("button", { name: "Save my days" });
  await shot(alex, "member-13-your-days", { top: alex.getByRole("heading", { name: /^Your days/ }), ring: saveDays });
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
  const when = card(alex, "When to play");
  await expect(when.getByRole("list", { name: "Days that suit everyone" }).getByRole("listitem")).toHaveCount(2);
  await when.getByLabel("Court (optional)").fill("Court 3");
  const agree = when.getByRole("button", { name: "Save", exact: true });
  await shot(alex, "member-15-when-to-play", { top: when, ring: agree });
  await agree.click();
  await expect(alex.getByRole("status").filter({ hasText: "Everyone in the game can see when it's on" })).toBeVisible();
  await shot(alex, "member-16-agreed", { ring: alex.getByRole("link", { name: "Add to calendar" }) });

  // ---- Member: a game played, and its score.
  await alex.goto(`/games/${gameOf(people.alex.name, chris).id}`);
  const enter = alex.getByRole("link", { name: "Enter score" });
  await shot(alex, "member-20-match", { top: card(alex, "No score yet"), ring: enter });
  await enter.click();
  await expect(alex.getByRole("heading", { name: "Enter score" })).toBeVisible();
  const games6 = async (page: Page, name: string, count: number) => {
    const more = page
      .getByRole("group", { name: new RegExp(`, ${name}$`) })
      .first()
      .getByRole("button", { name: "One more" });
    for (let n = 0; n < count; n++) await more.click();
  };
  await games6(alex, people.alex.name, 6);
  await games6(alex, chris, 3);
  const save = alex.getByRole("button", { name: "Save score" });
  await expect(save).toBeEnabled();
  await shot(alex, "member-21-score", { top: alex.getByLabel("Date played"), ring: save });
  await save.click();
  await expect(alex.getByRole("heading", { name: "Score", level: 2 })).toBeVisible();
  await shot(alex, "member-22-saved", { ring: alex.getByRole("link", { name: "Correct the score" }) });

  // The rest of the Stage, entered by the winners, or a winner's sub, but for two games the League manager settles.
  const submit = async (
    winner: string,
    loser: string,
    won: number,
    lost: number,
    n: number,
    tiebreak?: [number, number],
    sub?: { email: string; playerId: string },
  ) => {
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
  await alex.goto("/");
  await shot(alex, "member-23-home-results");

  // ---- Member: a sub. Dana, let in ahead of time, signs in and is in the club at once; she's in no league.
  const dana = await newPage(browser);
  await signIn(dana, people.dana.email);
  await dana.getByLabel("Your name").fill(people.dana.name);
  await dana.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dana.getByText("No games yet")).toBeVisible();
  // Alex can't make the game against Ben, and picks Dana to play it.
  const benGame = gameOf(people.alex.name, ben);
  await alex.goto(`/games/${benGame.id}`);
  const cantMakeIt = card(alex, "Can't make it?");
  await cantMakeIt.getByRole("button", { name: "Pick a sub" }).click();
  await cantMakeIt.getByRole("combobox", { name: "Who's playing for you?" }).fill(people.dana.name);
  await cantMakeIt.getByRole("option", { name: people.dana.name }).click();
  const saveSub = cantMakeIt.getByRole("button", { name: "Save the sub" });
  await shot(alex, "member-17-cant-make-it", { ring: saveSub });
  await saveSub.click();
  // The game is theirs now: its heading names Dana for Alex.
  await expect(alex.getByRole("heading", { name: new RegExp(people.dana.name), level: 1 })).toBeVisible();
  await expect(alex.getByRole("status").filter({ hasText: "All set! The sub plays this game now" })).toBeVisible();
  await shot(alex, "member-18-sub-named", {
    ring: alex.getByRole("button", { name: `Take out ${people.dana.name}, sub for ${people.alex.name}` }),
  });
  // Dana has it on her Home, to arrange and score.
  await dana.goto("/");
  const standingIn = dana.getByRole("region", { name: "Standing in" });
  await expect(standingIn).toContainText(`For ${people.alex.name}`);
  await shot(dana, "member-19-standing-in", { ring: standingIn.getByRole("link", { name: "Arrange game" }) });
  // The League manager can name or take out a sub for either side.
  await jo.goto(`/games/${benGame.id}`);
  const joSubs = card(jo, "Can't make it?");
  await shot(jo, "league-13-sub", {
    top: joSubs,
    ring: [joSubs.getByRole("button", { name: /^Take out/ }), joSubs.getByRole("button", { name: "Pick a sub" })],
  });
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
  await shot(alex, "member-24-standings", { top: alex.getByRole("heading", { name: "Division 2" }) });

  // ---- League manager: what is left, and closing the Stage.
  await jo.goto(leaguePath);
  const settle = jo.getByRole("list", { name: "Games with no score" }).getByText("Settle", { exact: true }).first();
  await shot(jo, "league-14-todo", { top: card(jo, "To do before the Stage closes"), ring: settle });
  await jo.goto(`/games/${gameOf(nia, ella).id}`);
  const record = jo.getByRole("link", { name: "Record the score (manager)" });
  const notPlayed = jo.getByRole("button", { name: "Mark not played (manager)" });
  await shot(jo, "league-15-settle", { ring: [record, notPlayed] });
  await record.click();
  await expect(jo.getByRole("heading", { name: "Record the score" })).toBeVisible();
  await games6(jo, nia, 6);
  await games6(jo, ella, 4);
  await jo.getByRole("button", { name: "Save score" }).click();
  await expect(jo.getByRole("heading", { name: "Score", level: 2 })).toBeVisible();
  await jo.goto(`/games/${gameOf(maya, ben).id}`);
  await jo.getByRole("button", { name: "Mark not played (manager)" }).click();
  await expect(jo.getByRole("button", { name: /^Undo/ })).toBeVisible();
  await shot(jo, "league-16-not-played", { ring: jo.getByRole("button", { name: /^Undo/ }) });
  await jo.goto(`/games/${gameOf(people.alex.name, chris).id}`);
  const override = jo.getByRole("link", { name: "Override score (manager)" });
  await shot(jo, "league-17-override", { ring: override });
  await jo.goto(leaguePath);
  await shot(jo, "league-18-move", { top: card(jo, "Move a Team") });
  const close = jo.getByRole("link", { name: "Close Stage 1" });
  await shot(jo, "league-19-ready", { top: card(jo, "To do before the Stage closes"), ring: close });
  await close.click();
  await expect(jo.getByRole("heading", { name: "Close Stage 1" })).toBeVisible();
  await shot(jo, "league-20-close");
  const closeButton = jo.getByRole("button", { name: /^Close Stage 1 and open/ });
  await shot(jo, "league-21-next-stage", { top: jo.getByRole("heading", { name: "Stage 2", level: 2 }), ring: closeButton });
  await closeButton.click();
  await expect(jo.getByText(/Stage 1 is closed/)).toBeVisible();
  await shot(jo, "league-22-closed");

  // ---- Member: up a Division, and a score that can no longer change.
  await alex.goto(`/leagues/${leagueId}`);
  await expect(alex.getByText(/^You're in/)).toBeVisible();
  await shot(alex, "member-25-promoted");
  await alex.goto(`/games/${gameOf(people.alex.name, chris).id}`);
  await shot(alex, "member-26-locked");

  // ---- Club manager: every league, and who runs each.
  await openManage(morgan);
  await shot(morgan, "club-13-leagues", { ring: morgan.getByRole("link", { name: LEAGUE }) });
  await morgan.goto(leaguePath);
  const give = morgan.getByLabel("Give this league to");
  await shot(morgan, "club-14-give", { top: card(morgan, /^Managers/), ring: give });

  // Everyone from here on replies, asks and signs in through the API as themselves, each with a session of their own.
  const sessions = new Map<string, Promise<Api>>();
  const apiOf = (name: string) => {
    const email = emailFor(name);
    if (!sessions.has(email)) sessions.set(email, signedIn(email));
    return sessions.get(email)!;
  };
  const playerOf = async (name: string) =>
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
  /** A team as the app names it, either way round: "Nia Brooks & Ben Whitfield". */
  const teamOf = (name: string) => {
    const pair = teams.find((team) => team.includes(name))!;
    return `(${pair[0]} & ${pair[1]}|${pair[1]} & ${pair[0]})`;
  };

  // ---- Member: asking to leave a league, and taking it back.
  await alex.goto("/leagues");
  const alexDoubles = alex.getByRole("region", { name: DOUBLES });
  await alexDoubles.getByRole("button", { name: "Ask to leave", exact: true }).click();
  const leaving = alex.getByRole("dialog", { name: `Leave ${DOUBLES}?` });
  await shot(alex, "member-29-ask-to-leave", { ring: leaving.getByRole("button", { name: `Ask to leave ${DOUBLES}` }) });
  await leaving.getByRole("button", { name: `Ask to leave ${DOUBLES}` }).click();
  const takeBack = alexDoubles.getByRole("button", { name: `Take back the request to leave ${DOUBLES}` });
  await expect(takeBack).toBeVisible();
  await shot(alex, "member-30-asked-to-leave", { top: alexDoubles, ring: takeBack });
  await takeBack.click();
  await expect(alexDoubles.getByRole("button", { name: "Ask to leave", exact: true })).toBeVisible();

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
  const asking = card(jo, "Asking to leave");
  const requests = jo.getByRole("list", { name: "Requests to leave" }).getByRole("listitem");
  await expect(requests).toHaveCount(2);
  await shot(jo, "league-23-asking-to-leave", {
    top: asking,
    ring: [
      requests.first().getByRole("button", { name: /^Approve / }),
      requests.first().getByRole("button", { name: /^Decline/ }),
      requests.first().getByRole("button", { name: "Keep the team, new partner" }),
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
  await requests.filter({ hasText: chris }).getByRole("button", { name: "Keep the team, new partner" }).click();
  const keeping = jo.getByRole("dialog", { name: new RegExp(`^Change ${teamOf(chris)}'s partner\\?$`) });
  await keeping.getByLabel("New partner", { exact: true }).selectOption({ label: people.dana.name });
  await shot(jo, "league-25-keep-the-team", { ring: keeping.getByRole("button", { name: "Swap in the new partner" }) });
  await keeping.getByRole("button", { name: "Swap in the new partner" }).click();
  await expect(jo.getByRole("status").filter({ hasText: "Done! The new partner's in" })).toBeVisible();
  // Withdrawing a team straight away, without being asked: Ella and Maya's, which Jo doesn't do in the end.
  await jo
    .getByRole("button", { name: new RegExp(`^Withdraw ${teamOf(ella)}$`) })
    .first()
    .click();
  const withdrawing = jo.getByRole("dialog", { name: new RegExp(`^Withdraw ${teamOf(ella)}\\?$`) });
  await shot(jo, "league-26-withdraw", { ring: withdrawing.getByRole("button", { name: "Withdraw from the league" }) });
  await jo.keyboard.press("Escape");

  // ---- League manager: Tom leaves at the close; Alex plays on until then, with subs when needed.
  await jo.getByRole("button", { name: new RegExp(`^Partner: change ${teamOf(tom)}'s partner$`) }).click();
  const partner = jo.getByRole("dialog", { name: new RegExp(`^Change ${teamOf(tom)}'s partner\\?$`) });
  await partner.getByRole("radio", { name: tom }).check();
  await partner.getByRole("radio", { name: /At the close/ }).check();
  const atClose = partner.getByRole("button", { name: `Save: ${tom} leaves at the close` });
  await shot(jo, "league-27-partner", { ring: atClose });
  await atClose.click();
  await expect(jo.getByRole("status").filter({ hasText: "They play on, with subs when they need them" })).toBeVisible();

  // ---- Member: what Alex sees of it.
  await alex.goto("/leagues");
  await expect(alexDoubles).toContainText("Leaving at the close");
  await shot(alex, "member-31-partner-leaving", { top: alexDoubles });

  // ---- League manager: naming Alex's new partner, from To do.
  await jo.goto(doublesPath);
  const partnersLeaving = jo.getByRole("list", { name: "Partners leaving at the close" });
  await shot(jo, "league-28-name-partner", {
    top: card(jo, "To do before the Stage closes"),
    ring: partnersLeaving.getByRole("button", { name: "Name the new partner" }),
  });
  await partnersLeaving.getByRole("button", { name: "Name the new partner" }).click();
  const naming = jo.getByRole("dialog", { name: `Who takes ${tom}'s place?` });
  await naming.getByLabel("New partner", { exact: true }).selectOption({ label: hana });
  await shot(jo, "league-29-new-partner", { ring: naming.getByRole("button", { name: "Swap in the new partner" }) });
  await naming.getByRole("button", { name: "Swap in the new partner" }).click();
  await expect(jo.getByRole("status").filter({ hasText: "Done! The new partner's in" })).toBeVisible();

  // ---- Club manager: the club's courts. Three are listed already, added the same way.
  for (const court of courts) await admin.POST("/clubs/{clubId}/courts", { params: clubPath, body: court });
  await openManage(morgan);
  await morgan.getByRole("button", { name: `Add a court to ${CLUB}` }).click();
  const addingCourt = morgan.getByRole("dialog", { name: "Add a court", exact: true });
  await addingCourt.getByLabel("Number").fill("4");
  await addingCourt.getByLabel("Surface").selectOption("Acrylic");
  await addingCourt.getByRole("checkbox", { name: /^Lights/ }).check();
  await shot(morgan, "club-15-add-court", { ring: addingCourt.getByRole("button", { name: "Add the court" }) });
  await addingCourt.getByRole("button", { name: "Add the court" }).click();
  await expect(morgan.getByRole("status").filter({ hasText: "Got it! Court 4 is saved." })).toBeVisible();
  const fourCourts = morgan.getByRole("region", { name: "Courts (4)", exact: true });
  await shot(morgan, "club-16-courts", { top: fourCourts, ring: fourCourts.getByRole("button", { name: "Change Court 3" }) });

  // ---- Club manager: a Social manager, and a member's level.
  await morgan.goto(membersPath);
  const niaRole = morgan.getByRole("button", { name: `Role for ${emailOf(nia)}` });
  await niaRole.click();
  const makeSocial = morgan.getByRole("dialog", { name: `Role for ${nia}` }).getByRole("button", { name: /^Make social manager/ });
  await shot(morgan, "club-17-social-manager", { ring: makeSocial });
  await makeSocial.click();
  await expect(morgan.getByText("Social manager", { exact: true })).toBeVisible();
  await morgan.getByRole("button", { name: `Level for ${people.alex.name}` }).click();
  const grading = morgan.getByRole("dialog", { name: `${people.alex.name}'s level` });
  await grading.getByLabel("Level").selectOption("3");
  const saveLevel = grading.getByRole("button", { name: `Save ${people.alex.name}'s level` });
  await shot(morgan, "club-18-level", { ring: saveLevel });
  await saveLevel.click();
  await expect(morgan.getByRole("status").filter({ hasText: `${people.alex.name}'s level is saved` })).toBeVisible();
  // Jo runs socials too, which no guide shows twice.
  await admin.PUT("/clubs/{clubId}/social-managers/{userId}", {
    params: { path: { clubId: club.id, userId: await userId(people.jo.email) } },
  });

  // ---- Social manager: Nia creates Club Night, three days from now, on courts 1 to 3.
  const niaPage = await newPage(browser);
  await signIn(niaPage, emailOf(nia));
  await openManage(niaPage);
  const newSocial = niaPage.getByRole("link", { name: "New social" });
  await shot(niaPage, "social-01-manage", { ring: newSocial });
  await newSocial.click();
  await expect(niaPage.getByRole("heading", { name: "New social", level: 1 })).toBeVisible();
  await niaPage.getByLabel("Name", { exact: true }).fill(CLUB_NIGHT);
  const clubNightDay = new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" });
  await niaPage.getByLabel("Day", { exact: true }).selectOption(clubNightDay);
  await niaPage.getByLabel("Starts", { exact: true }).fill("19:00");
  await niaPage.getByLabel("Ends", { exact: true }).fill("21:00");
  await niaPage.getByLabel("Round (minutes)", { exact: true }).fill("30");
  await shot(niaPage, "social-02-new");
  for (const court of courts) await niaPage.getByRole("checkbox", { name: courtLabel(court), exact: true }).check();
  const picked = niaPage.getByRole("list", { name: "Picked, the top court first" });
  await expect(picked.getByRole("listitem")).toHaveCount(courts.length);
  await shot(niaPage, "social-03-courts", { top: niaPage.getByRole("group", { name: "Courts", exact: true }), ring: picked });
  await niaPage.getByRole("group", { name: "Singles" }).getByText("Allowed", { exact: true }).click();
  const createSocial = niaPage.getByRole("button", { name: "Create social" });
  await shot(niaPage, "social-04-format", { top: niaPage.getByText("Who it's for", { exact: true }).first(), ring: createSocial });
  await createSocial.click();
  await expect(niaPage.getByRole("heading", { name: CLUB_NIGHT, level: 1 })).toBeVisible();
  await expect(niaPage.getByRole("status").filter({ hasText: "is open for replies now" })).toBeVisible();
  const clubNightId = /\/manage\/socials\/([0-9a-f-]+)/.exec(niaPage.url())![1];
  const clubNightPath = `/manage/socials/${clubNightId}`;
  const weekLinks = niaPage.getByRole("list", { name: "Weeks to come" }).getByRole("link");
  const dateOf = async (link: Locator) => /\/weeks\/(\d{4}-\d{2}-\d{2})$/.exec((await link.getAttribute("href"))!)![1];
  const night = await dateOf(weekLinks.first());
  const nextWeek = await dateOf(weekLinks.nth(1));
  await shot(niaPage, "social-05-created");
  // She gives it to Jo too, to run beside her.
  const giveSocial = niaPage.getByLabel("Give this social to");
  await giveSocial.selectOption({ label: people.jo.name });
  const giveThem = niaPage.getByRole("button", { name: "Give them the social" });
  await shot(niaPage, "social-22-give", { top: card(niaPage, /^Managers/), ring: [giveSocial, giveThem] });
  await giveThem.click();
  await expect(niaPage.getByRole("list", { name: `Managers of ${CLUB_NIGHT}` })).toContainText(people.jo.name);

  // River Night, played today on courts 1 and 2: up and down the river, by level, keeping scores, in three rounds of 20
  // minutes. The club's manager creates it, which no guide shows, and gives it to Nia. Its list replies and is drawn
  // before it starts, a few minutes from now; its scores come later in the story.
  const clubCourts = (await admin.GET("/clubs/{clubId}/courts", { params: clubPath })).data!.courts;
  const courtId = (number: number) => clubCourts.find((court) => court.number === number)!.id;
  const now = londonNow();
  const riverStarts = Math.ceil((now.minutes + 6) / 5) * 5;
  const river = (
    await admin.POST("/clubs/{clubId}/socials", {
      params: clubPath,
      body: {
        name: RIVER_NIGHT,
        weekday: now.weekday,
        startTime: hhmmOf(riverStarts),
        endTime: hhmmOf(riverStarts + 60),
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
      },
    })
  ).data!;
  const riverWeekPath = { path: { socialId: river.id, date: river.firstDate } };
  const reply = async (socialId: string, date: string, name: string, answer: "In" | "Maybe" | "Out", singles = false) =>
    await (
      await apiOf(name)
    ).PUT("/socials/{socialId}/sessions/{date}/replies/{playerId}", {
      params: { path: { socialId, date, playerId: await playerOf(name) } },
      body: { answer, happyToPlaySingles: singles },
    });
  for (const name of [people.alex.name, priya, tom, ella, chris, hana, leo, zoe]) await reply(river.id, river.firstDate, name, "In");
  await admin.PUT("/socials/{socialId}/sessions/{date}/draw", { params: riverWeekPath });
  await admin.PUT("/socials/{socialId}/managers/{userId}", {
    params: { path: { socialId: river.id, userId: await userId(emailOf(nia)) } },
  });

  // ---- Member: Club Night's replies. Three are in already; Alex is fourth, which makes a court, and happy to play singles.
  for (const name of [priya, tom, ella]) await reply(clubNightId, night, name, "In");
  await alex.goto("/socials");
  const clubNightCard = alex.getByRole("region", { name: CLUB_NIGHT });
  const replyLink = clubNightCard.getByRole("link", { name: /^Reply: / });
  await shot(alex, "member-32-socials", { top: clubNightCard, ring: replyLink });
  await replyLink.click();
  const alexReply = alex.getByRole("region", { name: people.alex.name });
  await alexReply.getByText("Happy to play singles", { exact: true }).click();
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
  const onTheList = (name: string) =>
    niaPage.getByRole("list", { name: "On the list" }).getByRole("button", { name: new RegExp(`^${name}, place \\d`) });
  const listed = niaPage.getByRole("list", { name: "On the list" }).getByRole("listitem");
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  await expect(listed).toHaveCount(13);
  await shot(niaPage, "social-07-week", { ring: niaPage.getByRole("button", { name: "Change", exact: true }) });
  // A guest comes along: on the list, at the end.
  await niaPage.getByRole("button", { name: "Add a member or a guest" }).click();
  const addToList = niaPage.getByRole("dialog", { name: "Add to the list" });
  await addToList.getByLabel("A guest's name").fill(GUEST);
  await addToList.getByLabel("Their level (optional)").selectOption("3");
  await shot(niaPage, "social-08-add", { ring: addToList.getByRole("button", { name: "Add the guest" }) });
  await addToList.getByRole("button", { name: "Add the guest" }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: `${GUEST} is on the list, at the end` })).toBeVisible();
  await expect(listed).toHaveCount(14);
  // She moves the guest up to Jo's place, twelfth, by tapping one then the other: Lou plays, and Jo waits.
  await onTheList(GUEST).click();
  await expect(onTheList(GUEST)).toHaveAttribute("aria-pressed", "true");
  await shot(niaPage, "social-09-sort", { top: onTheList(people.alex.name), ring: [onTheList(GUEST), onTheList(people.jo.name)] });
  await onTheList(people.jo.name).click();
  await expect(listed.nth(11)).toContainText(GUEST);
  await expect(niaPage.getByRole("list", { name: "On the list" })).not.toHaveAttribute("aria-busy");
  // Taking someone off: Nia looks, and leaves Dana on.
  await niaPage.getByRole("button", { name: `Take off ${people.dana.name}`, exact: true }).click();
  const takingOff = niaPage.getByRole("dialog", { name: `Take ${people.dana.name} off the list?` });
  await shot(niaPage, "social-10-take-off", { ring: takingOff.getByRole("button", { name: "Take off the list" }) });
  await niaPage.keyboard.press("Escape");

  // ---- Social manager: the week after, opened early and changed for itself.
  await niaPage.goto(`${clubNightPath}/weeks/${nextWeek}`);
  await niaPage.getByRole("button", { name: "Change", exact: true }).click();
  const openEarly = niaPage.getByRole("button", { name: "Open it early" });
  await shot(niaPage, "social-11-change", { ring: openEarly });
  await openEarly.click();
  await expect(niaPage.getByRole("status").filter({ hasText: "This week is open for replies now" })).toBeVisible();
  await niaPage.getByRole("button", { name: "Change", exact: true }).click();
  await niaPage.getByRole("link", { name: "Change this week" }).click();
  await expect(niaPage.getByRole("heading", { name: /^Change /, level: 1 })).toBeVisible();
  await niaPage.getByLabel("How the games are drawn").selectOption("NeighbouringCourts");
  await niaPage.getByLabel("Note for this week (optional)").fill("Neighbouring courts this week, for a change.");
  const saveWeek = niaPage.getByRole("button", { name: "Save this week" });
  await shot(niaPage, "social-12-this-week", { top: niaPage.getByLabel("How the games are drawn"), ring: saveWeek });
  await saveWeek.click();
  await expect(niaPage.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();

  // ---- Social manager: Club Night's draw, a swap, and a place given to someone waiting.
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  const makeDraw = niaPage.getByRole("button", { name: "Make the draw" });
  await shot(niaPage, "social-13-make-draw", { top: card(niaPage, "The draw"), ring: makeDraw });
  await makeDraw.click();
  await expect(niaPage.getByRole("status").filter({ hasText: "The draw's made, and members can see their rounds now." })).toBeVisible();
  await shot(niaPage, "social-14-draw", { top: card(niaPage, "The draw") });
  const roundTwo = niaPage.getByRole("list", { name: "Round 2's courts" }).getByRole("button");
  await roundTwo.nth(0).click();
  await expect(roundTwo.nth(0)).toHaveAttribute("aria-pressed", "true");
  await shot(niaPage, "social-15-swap", {
    top: niaPage.getByRole("list", { name: "Round 2's courts" }),
    ring: [roundTwo.nth(0), roundTwo.nth(2)],
  });
  await roundTwo.nth(2).click();
  await expect(niaPage.getByRole("status").filter({ hasText: /swapped, in round 2\.$/ })).toBeVisible();
  await expect(niaPage.locator("[aria-busy=true]")).toHaveCount(0);
  // Jo, waiting, takes Zoe's place for the evening: tap Jo, then Zoe in any round.
  const waitingJo = niaPage.getByRole("button", { name: `${people.jo.name}, not in the draw` });
  await waitingJo.click();
  const zoeInRound4 = niaPage.getByRole("button", { name: new RegExp(`^${zoe}, round 4, `) });
  await shot(niaPage, "social-16-give-place", {
    top: niaPage.getByRole("list", { name: "Round 4's courts" }),
    ring: [waitingJo, zoeInRound4],
  });
  await zoeInRound4.click();
  await expect(
    niaPage.getByRole("status").filter({ hasText: `Done! ${people.jo.name} takes ${zoe}'s place, in every round.` }),
  ).toBeVisible();
  await expect(niaPage.locator("[aria-busy=true]")).toHaveCount(0);
  // Tom can't come after all: his place is empty, and Nia gives it to Zoe, waiting.
  await reply(clubNightId, night, tom, "Out");
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  await niaPage.getByRole("button", { name: /^Empty place: tap to fill, round 1, / }).click();
  await niaPage.getByRole("button", { name: `${zoe}, not in the draw` }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: `Done! ${zoe} takes the empty place, in every round.` })).toBeVisible();
  await expect(niaPage.locator("[aria-busy=true]")).toHaveCount(0);

  // ---- Club manager: court 3 closes on the night, for its lights to be fixed. Club Night still plays on it.
  await openManage(morgan);
  await morgan.getByRole("button", { name: "Change Court 3" }).click();
  const courtThree = morgan.getByRole("dialog", { name: "Court 3", exact: true });
  const closing = courtThree.getByRole("group", { name: "Close it", exact: true });
  await closing.getByLabel("First day").fill(night);
  await closing.getByLabel("Last day").fill(night);
  await shot(morgan, "club-19-close-court", { top: closing, ring: closing.getByRole("button", { name: "Close Court 3" }) });
  await closing.getByRole("button", { name: "Close Court 3" }).click();
  await expect(morgan.getByRole("status").filter({ hasText: "Got it! Court 3's closure is saved." })).toBeVisible();
  await shot(morgan, "club-20-closed", {
    top: morgan.getByRole("region", { name: "Courts (4)", exact: true }),
    ring: morgan.getByRole("button", { name: "Change Court 3" }),
  });

  // ---- Social manager: the week gives her a heads-up. She takes court 3 off it, and the draw's out of date; then
  // she picks court 4 in its place.
  await niaPage.goto(`${clubNightPath}/weeks/${night}`);
  await expect(niaPage.getByRole("main")).toContainText("Heads-up: Court 3 is closed");
  await shot(niaPage, "social-17-court-closed", { ring: niaPage.getByRole("link", { name: "Pick another court" }) });
  await niaPage.getByRole("link", { name: "Pick another court" }).click();
  const weekCourts = niaPage.getByRole("group", { name: "Courts", exact: true });
  await weekCourts.getByRole("checkbox", { name: courtLabel(courts[2]), exact: true }).uncheck();
  await niaPage.getByRole("button", { name: "Save this week" }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();
  await shot(niaPage, "social-18-out-of-date", { top: card(niaPage, "The draw") });
  await niaPage.goto(`${clubNightPath}/weeks/${night}/edit`);
  await weekCourts.getByRole("checkbox", { name: "Court 4 · Acrylic · Lights", exact: true }).check();
  await shot(niaPage, "social-19-pick-court", {
    top: weekCourts,
    ring: weekCourts.getByRole("list", { name: "Picked, the top court first" }),
  });
  await niaPage.getByRole("button", { name: "Save this week" }).click();
  await expect(niaPage.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();
  // Out of date still, the draw's made again from the list as it is now.
  if (await niaPage.getByText("The draw's out of date").isVisible()) {
    await niaPage.getByRole("button", { name: "Make the draw again" }).click();
    await niaPage.getByRole("dialog", { name: "Make the draw again?" }).getByRole("button", { name: "Make it again" }).click();
    await expect(niaPage.getByText("The draw's out of date")).toHaveCount(0);
  }

  // ---- Club manager: court 3's lights are fixed early, so its closure goes.
  await morgan.getByRole("button", { name: "Change Court 3" }).click();
  await courtThree.getByRole("button", { name: /^Remove the closure/ }).click();
  await expect(morgan.getByRole("status").filter({ hasText: "Done! Court 3's closure is gone." })).toBeVisible();

  // ---- Member: Alex's evening at Club Night, and the board.
  await alex.goto(`/socials/${clubNightId}/weeks/${night}`);
  await expect(alex.getByRole("list", { name: `${people.alex.name}'s night` }).getByRole("listitem")).toHaveCount(4);
  await shot(alex, "member-35-night", { top: card(alex, "The draw") });
  await shot(alex, "member-36-board", { top: alex.getByRole("table", { name: /^The board/ }) });

  // ---- River Night: once it's under way, scores go in, and round 2 follows from round 1's.
  const riverWeek = async () => (await admin.GET("/socials/{socialId}/sessions/{date}", { params: riverWeekPath })).data!;
  await expect.poll(async () => (await riverWeek()).status, { timeout: 1_200_000, intervals: [5_000] }).toBe("Started");
  await alex.goto(`/socials/${river.id}/weeks/${river.firstDate}`);
  const putIn = alex.getByRole("button", { name: /^Put the score in, round 1, / });
  await putIn.click();
  const scoring = alex.getByRole("dialog", { name: /^Round 1 · / });
  await scoring.getByRole("spinbutton").nth(0).fill("6");
  await scoring.getByRole("spinbutton").nth(1).fill("4");
  await shot(alex, "member-37-social-score", { ring: scoring.getByRole("button", { name: "Save the score" }) });
  await scoring.getByRole("button", { name: "Save the score" }).click();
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
  await shot(alex, "member-38-social-scored", { top: card(alex, "The draw") });

  // ---- Social manager: the river, its scores, and adding a game played otherwise.
  await niaPage.goto(`/manage/socials/${river.id}/weeks/${river.firstDate}`);
  await expect(niaPage.getByRole("heading", { name: /^Round 2/ })).toBeVisible();
  await shot(niaPage, "social-20-river", { top: card(niaPage, "The draw") });
  await niaPage.getByRole("button", { name: "Add a game" }).click();
  const addGame = niaPage.getByRole("dialog", { name: "Add a game" });
  const oneSide = addGame.getByRole("group", { name: "One side" });
  const otherSide = addGame.getByRole("group", { name: "The other side" });
  await oneSide.getByLabel("First player").selectOption({ label: people.alex.name });
  await oneSide.getByLabel("Partner").selectOption({ label: priya });
  await oneSide.getByLabel("Games won").fill("6");
  await otherSide.getByLabel("First player").selectOption({ label: hana });
  await otherSide.getByLabel("Partner").selectOption({ label: leo });
  await otherSide.getByLabel("Games won").fill("3");
  await shot(niaPage, "social-21-add-game", { ring: addGame.getByRole("button", { name: "Add the game" }) });
  await niaPage.keyboard.press("Escape");

  // ---- Member: a child on the same login. Last, so the socials' pages answer for Alex alone.
  await alex.goto("/profiles");
  await alex.getByRole("button", { name: "Add another player" }).click();
  const child = alex.getByRole("dialog", { name: "Add a player" });
  await child.getByLabel("Name").fill("Sam Carter");
  await shot(alex, "member-27-child", { ring: child.getByRole("button", { name: "Add player" }) });
  await child.getByRole("button", { name: "Add player" }).click();
  await expect(alex.getByRole("button", { name: "Edit Sam Carter" })).toBeVisible();
  await alex.getByRole("button", { name: /switch player/ }).click();
  await shot(alex, "member-28-switch", { ring: alex.getByRole("dialog", { name: "Play as" }).getByRole("button", { name: "Sam Carter" }) });

  // ---- Social manager: Morning Squad, invitation only. The club's manager creates it, which no guide shows, and
  // gives it to Nia, who makes it invitation only and invites Priya and Alex. After Sam, so Alex's login holds a player
  // who isn't invited.
  const squad = (
    await admin.POST("/clubs/{clubId}/socials", {
      params: clubPath,
      body: {
        name: SQUAD,
        weekday: clubNightDay as components["schemas"]["Weekday"],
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
      },
    })
  ).data!;
  await admin.PUT("/socials/{socialId}/managers/{userId}", {
    params: { path: { socialId: squad.id, userId: await userId(emailOf(nia)) } },
  });
  await niaPage.goto(`/manage/socials/${squad.id}/edit`);
  const invitationOnly = niaPage.getByRole("checkbox", { name: /^Invitation only/ });
  await invitationOnly.check();
  const saveSettings = niaPage.getByRole("button", { name: "Save the settings" });
  await shot(niaPage, "social-23-invitation-only", {
    top: niaPage.getByText("Who it's for", { exact: true }).first(),
    ring: niaPage.locator("label").filter({ has: invitationOnly }),
  });
  await saveSettings.click();
  await expect(niaPage.getByRole("heading", { name: SQUAD, level: 1 })).toBeVisible();
  const invitations = niaPage.getByRole("region", { name: "Invitations" });
  const inviteMember = invitations.getByLabel("Invite a member");
  const inviteThem = invitations.getByRole("button", { name: "Invite them" });
  await inviteMember.selectOption({ label: priya });
  await inviteThem.click();
  await expect(niaPage.getByRole("status").filter({ hasText: `All set! ${priya} is invited.` })).toBeVisible();
  await inviteMember.selectOption({ label: people.alex.name });
  await shot(niaPage, "social-24-invite", { top: invitations, ring: [inviteMember, inviteThem] });
  await inviteThem.click();
  await expect(niaPage.getByRole("status").filter({ hasText: `All set! ${people.alex.name} is invited.` })).toBeVisible();

  // ---- Member: Alex is invited, and Sam, on the same login, isn't.
  await alex.goto(`/socials/${squad.id}/weeks/${squad.firstDate}`);
  const samReply = alex.getByRole("region", { name: "Sam Carter" });
  await expect(samReply).toContainText("Its managers send the invitations.");
  await shot(alex, "member-39-private", { top: card(alex, "Your replies"), ring: samReply.getByText("Private", { exact: true }) });
});
