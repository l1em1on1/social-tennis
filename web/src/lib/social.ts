import type { components } from "@/lib/api/schema";
import { hhmm, type Weekday } from "@/lib/times";

type Schemas = components["schemas"];

export type SocialFormat = Schemas["SocialFormat"];
export type RiverStart = NonNullable<Schemas["RiverStart"]>;
export type SocialSingles = Schemas["SocialSingles"];
export type SocialGender = NonNullable<Schemas["PlayerGender"]>;
export type SocialWeekStatus = Schemas["SocialSessionStatus"];
export type CourtSurface = Schemas["CourtSurface"];
/** A court a Social or a week picks (#352), the top court first: closed, for a Social, while it's disabled, and for a week, if it plays without it. */
export type SocialCourt = Schemas["SocialCourt"];
/** One of a Club's courts (#352), as its managers list them. */
export type ClubCourt = Schemas["ClubCourt"];

/** The API's limits (Social.NameMaxLength, MaxCourts, MinRoundMinutes, MaxRoundMinutes, SocialSession.NoteMaxLength). */
export const SOCIAL_LIMITS = {
  name: 200,
  /** How many courts a Social, or a week, picks. */
  courts: { min: 1, max: 30 },
  roundMinutes: { min: 5, max: 180 },
  note: 500,
  /** A guest's name: Player.NameMaxLength. */
  guestName: 100,
  rating: { min: 1, max: 10_000 },
} as const;

/** A court's number at its Club (#352): Court.MinNumber to Court.MaxNumber. */
export const COURT_NUMBERS = { min: 1, max: 99 } as const;

/** What a court's surface can be (#352): a fixed list. */
export const COURT_SURFACES: CourtSurface[] = ["Astro", "Acrylic"];

/** "Court 6": a court by its number at the Club, as members say it (#352). */
export const courtName = (number: number | string) => `Court ${Number(number)}`;

/** "Court 6 · Astro · Lights": a court, with its surface and its lights if it has them (#352). */
export const describeCourt = (court: { number: number | string; surface: CourtSurface; lights: boolean }) =>
  [courtName(court.number), court.surface, ...(court.lights ? ["Lights"] : [])].join(" · ");

/** The courts a week plays on (#352): those it picks that aren't closed, the top court first. */
export const playingCourts = <Court extends { closed: boolean }>(courts: readonly Court[]) => courts.filter((court) => !court.closed);

/** "Courts 6, 2 and 5", or "Court 6": the courts a week plays on, or a Social's usual ones, the top court first. */
export function describeCourts(courts: readonly SocialCourt[]): string {
  const numbers = playingCourts(courts).map((court) => String(Number(court.number)));
  if (numbers.length === 0) return "No courts";
  return numbers.length === 1 ? courtName(numbers[0]) : `Courts ${andList(numbers)}`;
}

/** "Court 6 is closed", or "Courts 6 and 2 are closed": a week's picks it plays without (#352), or null for none. */
export function describeClosed(courts: readonly SocialCourt[]): string | null {
  const numbers = courts.filter((court) => court.closed).map((court) => String(Number(court.number)));
  if (numbers.length === 0) return null;
  return numbers.length === 1 ? `${courtName(numbers[0])} is closed` : `Courts ${andList(numbers)} are closed`;
}

/** How the games are drawn (#16), with what each means, in the club-mate voice. */
export const SOCIAL_FORMATS: { value: SocialFormat; label: string; rule: string }[] = [
  { value: "FullRedraw", label: "Full redraw", rule: "Every round is mixed afresh, with even sides." },
  {
    value: "NeighbouringCourts",
    label: "Neighbouring courts",
    rule: "Similar levels share a court, and each round everyone moves to the next court along.",
  },
  {
    value: "UpAndDownTheRiver",
    label: "Up and down the river",
    rule: "We draw round 1. Then winners go up a court, losers go down, and pairs split.",
  },
];

export const RIVER_STARTS: { value: RiverStart; label: string; rule: string }[] = [
  { value: "ByLevel", label: "By level", rule: "The strongest start on court 1." },
  { value: "AtRandom", label: "At random", rule: "Anyone can start on any court." },
];

export const SOCIAL_SINGLES: { value: SocialSingles; label: string; rule: string }[] = [
  { value: "None", label: "No singles", rule: "Doubles only. Anyone left over waits." },
  {
    value: "Allowed",
    label: "Allowed",
    rule: "Two left over get a singles court if two or more tick “Happy to play singles”. Everyone who ticked takes turns on it.",
  },
  { value: "Only", label: "Singles only", rule: "Two to a court." },
];

export const SOCIAL_GENDERS: { value: "" | SocialGender; label: string }[] = [
  { value: "", label: "Anyone" },
  { value: "Female", label: "Women" },
  { value: "Male", label: "Men" },
];

export const formatLabel = (format: SocialFormat) => SOCIAL_FORMATS.find((option) => option.value === format)?.label ?? format;

/** "Up and down the river, by level": the format, and for the river how round 1 is drawn. */
export function describeFormat(format: SocialFormat, riverStart: RiverStart | null): string {
  const start = RIVER_STARTS.find((option) => option.value === riverStart);
  return format === "UpAndDownTheRiver" && start ? `${formatLabel(format)}, ${start.label.toLowerCase()}` : formatLabel(format);
}

export const describeSingles = (singles: SocialSingles) =>
  ({ None: "No singles", Allowed: "Singles allowed", Only: "Singles only" })[singles];

/** Who a Social is for (#15): "Levels 3–5 · Women", "Level 2 · Men", or "Anyone". */
export function describeWhoFor(social: {
  minLevel: number | string | null;
  maxLevel: number | string | null;
  gender: SocialGender | null;
}): string {
  const min = social.minLevel === null ? null : Number(social.minLevel);
  const max = social.maxLevel === null ? null : Number(social.maxLevel);
  const levels = min === null || max === null ? null : min === max ? `Level ${min}` : `Levels ${min}–${max}`;
  const gender = social.gender === "Female" ? "Women" : social.gender === "Male" ? "Men" : null;
  return [levels, gender].filter(Boolean).join(" · ") || "Anyone";
}

/** "Thursdays, 19:00–21:00": a Social's night, as its members know it. */
export const describeWhen = (weekday: Weekday, startTime: string, endTime: string) => `${weekday}s, ${hhmm(startTime)}–${hhmm(endTime)}`;

/** Minutes into the day of a time as the API or a time box gives it ("19:00:00", "19:00"); null if it isn't one. */
export const minutesOf = (time: string) => (/^\d{2}:\d{2}/.test(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null);

/** How many rounds a week makes (#16): its length over the round's, or 0 when either isn't known yet. */
export function roundsIn(startTime: string, endTime: string, roundMinutes: number): number {
  const from = minutesOf(startTime);
  const to = minutesOf(endTime);
  return from !== null && to !== null && to > from && roundMinutes > 0 ? Math.floor((to - from) / roundMinutes) : 0;
}

export const courtCount = (courts: number | string) => `${Number(courts)} ${Number(courts) === 1 ? "court" : "courts"}`;

/** A game whose week has fewer courts now than when it was drawn (#352) has none: its managers draw again. */
export const NO_COURT = "No court now";

/**
 * A game's court, or a round's, as members read it (#352): "Court 6", by its number at the Club. The draw's court 1,
 * the top court, is the week's first pick, and a singles court comes after the doubles.
 */
export const courtLabel = (game: { courtNumber?: number | string | null }) =>
  game.courtNumber === null || game.courtNumber === undefined ? NO_COURT : courtName(game.courtNumber);

/** A date in two parts, so the weekday has no comma after it, as the app writes days ("Friday 20 November"). */
function sayDay(date: string, length: "long" | "short"): string {
  const day = new Date(`${date}T00:00:00Z`);
  const say = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  return `${say({ weekday: length })} ${say({ day: "numeric", month: length, year: "numeric" })}`;
}

/** "Thursday 26 November 2026": a week, named by its date, as its page's heading says it. */
export const formatWeekDate = (date: string) => sayDay(date, "long");

/** "Thu 26 Nov 2026": a week in a list of weeks. */
export const formatWeekShort = (date: string) => sayDay(date, "short");

/** A week's status, as the manager reads it (#15): what it means for replies and the list. */
export const WEEK_STATUS: Record<SocialWeekStatus, { label: string; tone: "neutral" | "success" | "warning" | "info" }> = {
  Upcoming: { label: "Not open yet", tone: "neutral" },
  Open: { label: "Open", tone: "success" },
  Started: { label: "Under way", tone: "info" },
  Ended: { label: "Played", tone: "neutral" },
  Cancelled: { label: "Cancelled", tone: "warning" },
};

/** Past weeks a page, as the API pages them by default (ADR-0012). */
export const WEEKS_A_PAGE = 10;

/**
 * The most weeks to come a Social has (#342), so they fit one page: four weeks past today, as the API runs them
 * (`Social.WeeksAhead`), and today's too on its own weekday.
 */
export const WEEKS_TO_COME = 5;

/** An offset into a Social's past weeks, from its page's URL: a whole number, or the first page. */
export const weeksOffset = (value: string | string[] | undefined) =>
  typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : 0;

/** The pager's links for a Social's past weeks (`?past=`) on the page at `basePath`. */
export function pastWeeksPager(basePath: string, offset: number, total: number): { previousHref?: string; nextHref?: string } {
  const href = (to: number) => (to > 0 ? `${basePath}?past=${to}` : basePath);
  return {
    previousHref: offset > 0 ? href(Math.max(0, offset - WEEKS_A_PAGE)) : undefined,
    nextHref: offset + WEEKS_A_PAGE < total ? href(offset + WEEKS_A_PAGE) : undefined,
  };
}

/**
 * The weeks to come a member sees on a Social's page (#342): the next one played (the open one, or tonight's on the
 * night) and the one played after it, with the weeks off before and between them, and any later week already open,
 * which its managers opened early. The rest only say "Not open yet". Without a second week played in range, all of
 * them, to say the rest are off.
 */
export function comingUp<Week extends { status: SocialWeekStatus }>(weeks: Week[]): Week[] {
  const played = weeks.flatMap((week, index) => (week.status === "Cancelled" ? [] : [index]));
  const last = played.length < 2 ? weeks.length - 1 : played[1];
  return weeks.filter((week, index) => index <= last || week.status === "Open");
}

/** A week's date, as the API names a week in its path: YYYY-MM-DD. */
export const isWeekDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * The places on a week (#15, #16 "Numbers"), as the API cuts them (`Domain/SocialPlaces.cs`), for the list its manager
 * is sorting: how many from the top play, on how many courts of each kind. The rest wait.
 * - Singles only: two a court, as many courts as the list fills.
 * - Otherwise doubles courts first, four a court, as many as the list fills; with singles allowed, exactly two left
 *   over with a court free take it for singles, if at least two of the Ins ticked "Happy to play singles", anywhere on
 *   the list (the owner, 2026-12-03, #120). The draw puts those who ticked on it in turns.
 */
export function placesOf(
  singles: SocialSingles,
  courts: number,
  happyToPlaySingles: boolean[],
): { playing: number; doublesCourts: number; singlesCourts: number } {
  const count = happyToPlaySingles.length;
  if (singles === "Only") {
    const singlesCourts = Math.min(courts, Math.floor(count / 2));
    return { playing: singlesCourts * 2, doublesCourts: 0, singlesCourts };
  }
  const doublesCourts = Math.min(courts, Math.floor(count / 4));
  const placed = doublesCourts * 4;
  // Two over and a court free place everyone, so the ticks counted are everyone's.
  if (singles === "Allowed" && doublesCourts < courts && count - placed === 2 && happyToPlaySingles.filter(Boolean).length >= 2) {
    return { playing: placed + 2, doublesCourts, singlesCourts: 1 };
  }
  return { playing: placed, doublesCourts, singlesCourts: 0 };
}

/** "2 doubles courts and a singles court": what the places fill. */
export function describeCourtsFilled({ doublesCourts, singlesCourts }: { doublesCourts: number; singlesCourts: number }): string {
  const doubles = doublesCourts === 0 ? null : `${doublesCourts} doubles ${doublesCourts === 1 ? "court" : "courts"}`;
  const singles = singlesCourts === 0 ? null : singlesCourts === 1 ? "a singles court" : `${singlesCourts} singles courts`;
  return [doubles, singles].filter(Boolean).join(" and ") || "no courts yet";
}

/**
 * What a refusal on a Social's screens means, by the API's 409 type (#15, PRs 2 and 3), in the club-mate voice. The
 * limits' three (`outside-levels`, `no-level`, `other-gender`) refuse only a member's own reply, so they're said as
 * the API's titles say them (#330): a manager's add skips the limits. A member's reply has its own words for the rest
 * (`replyRefusal`).
 */
export const SOCIAL_REFUSALS: Record<string, { title: string; description: string }> = {
  "social-ended": { title: "That didn't save", description: "This social has ended, so nothing about it changes now." },
  "session-started": { title: "That didn't save", description: "This week has started, so it stays as it is now." },
  "session-ended": { title: "That didn't save", description: "This week's been played, so its list stays as it was." },
  "session-cancelled": { title: "That week didn't open", description: "It's cancelled. Bring it back first, then open it." },
  "session-not-open": {
    title: "That didn't save",
    description: "This week isn't open yet. Open it early first, then add to its list.",
  },
  "session-off": {
    title: "That didn't save",
    description: "This week's social is off, so its list stays as it is. Bring it back first.",
  },
  "list-changed": {
    title: "That didn't save",
    description: "Things moved while you were sorting the list. Have a look and try again.",
  },
  "not-a-social-manager": {
    title: "That didn't save",
    description: "They aren't a social manager here any more. Make them one again on Manage, then give them the social.",
  },
  "self-removal": {
    title: "That didn't save",
    description: "You can't take yourself off a social you run. A manager of the club can.",
  },
  "outside-levels": { title: "That reply didn't save", description: "This social is for other levels." },
  "no-level": {
    title: "That reply didn't save",
    description: "This social is for set levels, and this player hasn't got one yet. A club manager sets levels.",
  },
  "other-gender": { title: "That reply didn't save", description: "This social isn't for this player's gender." },
};

/** A refusal's words, by its type, or the page's own for one it doesn't know. */
export const socialRefusal = (type: unknown) =>
  typeof type === "string" && type in SOCIAL_REFUSALS
    ? SOCIAL_REFUSALS[type]
    : { title: "That didn't save", description: "Things moved while you were looking. Have a look and try again." };

/**
 * A refusal on a Social's page, worded for who's reading it (#341): one of its own managers can't make anyone a Social
 * manager, so isn't sent to Manage to do it.
 */
export const socialPageRefusal = (type: unknown, runsClub: boolean) =>
  type === "not-a-social-manager" && !runsClub
    ? {
        title: "That didn't save",
        description: "They aren't a social manager here any more. Only a manager of the club can make them one again.",
      }
    : socialRefusal(type);

/**
 * Why a member's reply didn't save (#15), by the API's 409 type: the week's state as a member sees it, since only its
 * managers open a week early or bring one back; and the limits, as `SOCIAL_REFUSALS` words them.
 */
const REPLY_REFUSALS: Record<string, string> = {
  "session-not-open": "This week isn't open for replies yet. It opens when the week before it ends.",
  "session-off": "This week's social is off, so replies are closed.",
  "session-started": "This week has started, so replies are closed now.",
  "social-ended": "This social has ended, so replies are closed.",
};

/**
 * A member's reply refused, in words, or the page's own for a refusal it doesn't know. With two Players on the page,
 * the title names whose reply it was.
 */
export function replyRefusal(type: unknown, name?: string): { title: string; description: string } {
  const title = name ? `${name}'s reply didn't save` : "That reply didn't save";
  if (typeof type === "string" && Object.hasOwn(REPLY_REFUSALS, type)) return { title, description: REPLY_REFUSALS[type] };
  if (type === "outside-levels" || type === "no-level" || type === "other-gender") {
    return { title, description: SOCIAL_REFUSALS[type].description };
  }
  return { title, description: "Things moved while you were replying. Have a look and try again." };
}

export type SocialAnswer = NonNullable<Schemas["SocialAnswer"]>;
export type SocialLimit = NonNullable<Schemas["SocialLimit"]>;
type SessionList = Schemas["SocialSessionList"];
type ListEntry = Schemas["SocialListEntry"];
export type SocialDraw = Schemas["SocialSessionDraw"];
export type DrawPlace = Schemas["SocialGamePlace"];
export type PlayerRound = Schemas["SocialPlayerRound"];

export type DrawGame = Schemas["SocialDrawGame"];
export type GameScore = Schemas["SocialGameScore"];

/**
 * The names holding a place in a week's draw now (#16): its places' holders, who play the rounds still to score. A
 * round with a score keeps who played it (PR 7), so someone who left after it is in that round but holds no place.
 */
export function drawHolders(draw: SocialDraw): Set<string> {
  return new Set(draw.places.flatMap((place) => (place.entryId ? [place.entryId] : [])));
}

/** A draw's places, and how many are empty now (#16). */
export function drawPlaces(draw: SocialDraw): { places: number; empty: number } {
  return { places: draw.places.length, empty: draw.places.filter((place) => place.empty).length };
}

/** "6–4": a game's score, side 1's games first (#16, PR 7). */
export const scoreText = (score: Pick<GameScore, "side1" | "side2">) => `${Number(score.side1)}–${Number(score.side2)}`;

/** A side by its names, as a score says it: "Jo Bennett & Nia Brooks", "an empty place". */
export const sideNames = (side: readonly DrawPlace[]) => side.map(nameInDraw).join(" & ");

/**
 * A game's score from one side (#16, PR 7), their games first: "Won 6–4", "Lost 3–6", "Drew 5–5". `side` is theirs, 1
 * or 2.
 */
export function resultFor(score: Pick<GameScore, "side1" | "side2">, side: number | string): string {
  const [own, theirs] = Number(side) === 1 ? [Number(score.side1), Number(score.side2)] : [Number(score.side2), Number(score.side1)];
  return `${own > theirs ? "Won" : own < theirs ? "Lost" : "Drew"} ${own}–${theirs}`;
}

/** Whether a game is on a court of the river (#16, PR 7), not the singles court beside it: there it can't end level. */
export const inTheRiver = (draw: Pick<SocialDraw, "format" | "doublesCourts" | "singlesCourts">, court: number | string) =>
  draw.format === "UpAndDownTheRiver" &&
  Number(court) <= (Number(draw.doublesCourts) > 0 ? Number(draw.doublesCourts) : Number(draw.singlesCourts));

/** What the river's scores do, said above its draw where the week keeps scores (PR 7). */
export const RIVER_SCORES = "Put each score in as the game ends: the next round comes once every court's in.";

/**
 * Why a score, or a game added, didn't save (#16, PR 7), by the API's type, in the club-mate voice. `level` and `games`
 * are the page's own, for a 400: a level score in the river, and games out of range.
 */
const SCORE_REFUSALS: Record<string, string> = {
  level: "A river game can't end level: settle it on court, then put in the winning score.",
  games: "Put in each side's games, from 0 to 99.",
  game: "Pick the round and court it was played on, and who played, two a side on a doubles court.",
  "score-changed": "Someone put a score in for this game while you were looking. Have a look at it, and change it if it's wrong.",
  "no-scores": "This week doesn't keep scores.",
  "session-not-started": "This week hasn't started yet, so there's nothing to score.",
  "session-off": "This week's social is off, so there's nothing to score.",
  "not-in-game": "Only someone in this game, or whoever runs the social, can put its score in.",
  "not-in-the-draw": "Someone you picked isn't in the draw. Pick from the names in it.",
  "game-scored": "One of these players' games in that round has a score already. Change that one instead.",
  "not-the-river": "Games are added in the river only: every round of this draw is drawn already.",
  "draw-changed": "The draw changed while you were picking. Have a look and pick again.",
  "no-draw": "There's no draw for this week any more.",
};

/**
 * What a score just put in says (#16, PR 7), from the draw as it is now: "Got it! Round 2's score is in: Jo Bennett &
 * Nia Brooks 6–4 Pat Visitor & Alex Morgan." None if the game, or its score, isn't there any more.
 */
export function scoredMessage(draw: SocialDraw | null, gameId: unknown): string | null {
  for (const round of draw?.rounds ?? []) {
    const game = round.games.find((each) => each.id === gameId);
    if (game?.score) {
      return `Got it! Round ${Number(round.round)}'s score is in: ${sideNames(game.side1)} ${scoreText(game.score)} ${sideNames(game.side2)}.`;
    }
  }
  return null;
}

/** What a game added says (#16, PR 7): it's in, and the board and the scores have it. */
export const GAME_ADDED = "Got it! Your game's in, score and all.";

/** A refusal of a score or a game added, in words; the page's own for one it doesn't know, such as a game that's gone. */
export function scoreRefusal(type: unknown, added = false): { title: string; description: string } {
  const title = added ? "That game wasn't added" : "That score didn't save";
  return typeof type === "string" && Object.hasOwn(SCORE_REFUSALS, type)
    ? { title, description: SCORE_REFUSALS[type] }
    : { title, description: "Things moved while you were looking at the draw. Have a look and try again." };
}

/**
 * Who's waiting for a place in a week's draw (#16): the Ins holding none, in list order. Once there's a draw it says
 * who plays, not the list's cut by the courts: after someone leaves with nobody waiting the draw keeps its places, so
 * a name the list cuts can still hold one (#333's notes).
 */
export function waitingForDraw(list: SessionList, draw: SocialDraw): ListEntry[] {
  const held = drawHolders(draw);
  return [...list.playing, ...list.waiting].filter((entry) => !held.has(entry.id));
}

/** A place in a game, by who holds it (#16), or "an empty place". */
export const nameInDraw = (place: DrawPlace) => (place.empty || !place.name ? "an empty place" : place.name);

/** "Jo Bennett and Nia Brooks", "Jo, Nia and Alex": names as a sentence says them. */
export const andList = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);

/** The week as a draw made now would see it: its format and times. */
type DrawnWeek = { format: SocialFormat; riverStart: RiverStart | null; startTime: string; endTime: string; roundMinutes: number | string };

/**
 * Why a draw is out of date (#16), in sentences: what a draw made now would do differently, as the API compares them
 * (`SocialDraw.OutOfDate`): its format, its rounds, or the courts the list's places fill now.
 */
export function whyOutOfDate(week: DrawnWeek, list: SessionList, draw: SocialDraw): string[] {
  const reasons: string[] = [];
  const then = describeFormat(draw.format, draw.riverStart);
  const now = describeFormat(week.format, week.riverStart);
  if (then !== now) reasons.push(`It was drawn as ${then.toLowerCase()}, and this week's ${now.toLowerCase()} now.`);
  const rounds = roundsIn(week.startTime, week.endTime, Number(week.roundMinutes));
  if (rounds !== Number(draw.roundCount)) {
    reasons.push(
      `It has ${Number(draw.roundCount)} ${Number(draw.roundCount) === 1 ? "round" : "rounds"}, and this week has ${rounds} now.`,
    );
  }
  const filled = { doublesCourts: Number(list.doublesCourts), singlesCourts: Number(list.singlesCourts) };
  const drawn = { doublesCourts: Number(draw.doublesCourts), singlesCourts: Number(draw.singlesCourts) };
  if (filled.doublesCourts !== drawn.doublesCourts || filled.singlesCourts !== drawn.singlesCourts) {
    reasons.push(`It's on ${describeCourtsFilled(drawn)}, and the list fills ${describeCourtsFilled(filled)} now.`);
  }
  return reasons.length > 0 ? reasons : ["This week's changed since the draw was made."];
}

/** Who a draw made again would change (#16), from its `nowIn` and `nowOut`: "Made again, Dee would get a place, and Ella would wait." */
export function whoMovesIfRedrawn(draw: Pick<SocialDraw, "nowIn" | "nowOut">): string | null {
  const gain = draw.nowIn.length > 0 ? `${andList(draw.nowIn.map((entry) => entry.name))} would get a place` : null;
  const wait = draw.nowOut.length > 0 ? `${andList(draw.nowOut.map((entry) => entry.name))} would wait` : null;
  return gain || wait ? `Made again, ${[gain, wait].filter(Boolean).join(", and ")}.` : null;
}

/** What its managers did to a week's draw (#16), for a refusal's words: make it (or again), take it away, or change it. */
export type DrawAction = "make" | "remove" | "change";
export const isDrawAction = (value: unknown): value is DrawAction => value === "make" || value === "remove" || value === "change";

const DRAW_REFUSED_TITLES: Record<DrawAction, string> = {
  make: "The draw wasn't made",
  remove: "The draw wasn't taken away",
  change: "That didn't save",
};

/**
 * Why a change to a week's draw was refused (#16), by what it was and the API's 409 type. A type means a different
 * thing for each: a week started can't be drawn again, but its names can still be swapped. The words are the API's
 * titles (#333), except where the page only offers what's allowed, so a refusal means things moved under it.
 */
const DRAW_REFUSALS: Record<DrawAction, Record<string, string>> = {
  make: {
    "too-few-to-draw": "There aren't enough in for a court yet, so there's nothing to draw.",
    "no-courts": "This week has no court to play on, so there's nothing to draw. Pick one for it first.",
    "session-not-open": "This week isn't open yet, so there's nobody to draw.",
    "session-off": "This week's social is off, so there's no draw to make.",
    "session-started": "This week's social has started, so the draw can't be made again. You can still swap names.",
  },
  remove: {
    "session-not-open": "This week isn't open yet, so it has no draw to take away.",
    "session-off": "This week's social is off, so its draw stays as it is.",
    "session-started": "This week's social has started, so its draw stays. You can still swap names.",
  },
  change: {
    "session-off": "This week's social is off, so its draw can't change.",
    "session-ended": "This week's been played, so its draw stays as it was.",
    "no-draw": "The draw was taken away while you were looking. Make it again, then swap names.",
    "not-waiting": "They aren't waiting any more: things moved while you were looking. Have a look and try again.",
  },
};

/** A refusal of a change to the draw, in words; the page's own for one it doesn't know, such as a draw made again under it. */
export function drawRefusal(action: DrawAction, type: unknown): { title: string; description: string } {
  const title = DRAW_REFUSED_TITLES[action];
  if (typeof type === "string" && Object.hasOwn(DRAW_REFUSALS[action], type)) return { title, description: DRAW_REFUSALS[action][type] };
  if (type === "social-ended") return { title, description: SOCIAL_REFUSALS["social-ended"].description };
  return { title, description: "Things moved while you were looking at the draw. Have a look and try again." };
}

/** The three replies a member gives (#15, CONTEXT.md's RSVP), in the order the buttons show them. */
export const SOCIAL_ANSWERS: SocialAnswer[] = ["In", "Maybe", "Out"];

/** "1st", "2nd", "3rd", "4th", "11th", "22nd": a place in line. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${n}${suffix[n % 10] ?? "th"}`;
}

/**
 * Where one of a member's Players stands on a week (#15):
 * - `playing`: given a place;
 * - `waiting`: In with every place taken, so in line for one, counted from the first one waiting;
 * - `filling`: In with a court still free but too few in to fill it (fewer than four on a week of doubles), so nobody
 *   plays on it yet;
 * - `maybe`, `out`, or `none` for no reply yet.
 */
export type SocialPlace =
  { kind: "playing" } | { kind: "waiting"; line: number } | { kind: "filling" } | { kind: "maybe" } | { kind: "out" } | { kind: "none" };

/**
 * A Player's place, from the API's answers. Once there's a draw (#16), the draw says it: a Player with rounds in it is
 * playing, and anyone else In waits, counted among those with no place in it, since after someone leaves with nobody
 * waiting the draw keeps a name the list's cut would leave waiting. Before it, the list's cut by the courts says it.
 */
export function placeOf(
  week: { list: SessionList; courts: readonly SocialCourt[]; draw: SocialDraw | null },
  player: { playerId: string; answer: SocialAnswer | null; rounds: readonly PlayerRound[] },
): SocialPlace {
  if (player.answer === "Maybe") return { kind: "maybe" };
  if (player.answer === "Out") return { kind: "out" };
  if (player.answer !== "In") return { kind: "none" };
  const { list, draw } = week;
  if (draw) {
    if (player.rounds.length > 0) return { kind: "playing" };
    const line = waitingForDraw(list, draw).findIndex((entry) => entry.playerId === player.playerId);
    return line >= 0 ? { kind: "waiting", line: line + 1 } : { kind: "filling" };
  }
  if (list.playing.some((entry) => entry.playerId === player.playerId)) return { kind: "playing" };
  const full = Number(list.doublesCourts) + Number(list.singlesCourts) >= playingCourts(week.courts).length;
  const line = list.waiting.findIndex((entry) => entry.playerId === player.playerId);
  return full && line >= 0 ? { kind: "waiting", line: line + 1 } : { kind: "filling" };
}

export type PlaceTone = "neutral" | "accent" | "success" | "warning" | "info";

/**
 * A place in a word or two, for a badge (#15): "You're playing", "Waiting: 3rd", "Maybe". Said as the week stands: once
 * it's been played, who played and who didn't get a place; on a week that's off, nobody plays or waits, though the list
 * is kept for its coming back (#332 review); and no reply is no longer "yet" once replies have closed.
 */
export function describePlace(place: SocialPlace, status: SocialWeekStatus): { label: string; tone: PlaceTone } {
  const played = status === "Ended";
  if (status === "Cancelled" && (place.kind === "playing" || place.kind === "waiting" || place.kind === "filling")) {
    return { label: "It's off", tone: "neutral" };
  }
  switch (place.kind) {
    case "playing":
      return played ? { label: "You played", tone: "success" } : { label: "You're playing", tone: "success" };
    case "waiting":
      return played ? { label: "Didn't get a place", tone: "neutral" } : { label: `Waiting: ${ordinal(place.line)}`, tone: "warning" };
    case "filling":
      return played ? { label: "Didn't get a place", tone: "neutral" } : { label: "You're in", tone: "accent" };
    case "maybe":
      return { label: "Maybe", tone: "info" };
    case "out":
      return { label: "Out", tone: "neutral" };
    case "none":
      return { label: status === "Open" || status === "Upcoming" ? "No reply yet" : "No reply", tone: "neutral" };
  }
}

/**
 * Why someone In isn't playing though a court is free (#15): too few in to fill it. "Yet" while the week can still
 * change: not once it's under way or played (`over`).
 */
export const notEnoughIn = (singles: SocialSingles, over = false) =>
  `Not enough in for a court${over ? "" : " yet"}: ${singles === "Only" ? "two" : "four"} make one.`;

/** A week under way or played: replies are closed, so nothing on its list is "yet" (its managers may still change it under way, #120). */
export const isOver = (status: SocialWeekStatus) => status === "Started" || status === "Ended";

type Limits = { minLevel: number | string | null; maxLevel: number | string | null; gender: SocialGender | null };

/** Who a Social is for, in a sentence (#15): "women at levels 2 to 4", "levels 2 to 4", "level 3", "men", "anyone". */
export function forWhom(social: Limits): string {
  const min = social.minLevel === null ? null : Number(social.minLevel);
  const max = social.maxLevel === null ? null : Number(social.maxLevel);
  const levels = min === null || max === null ? null : min === max ? `level ${min}` : `levels ${min} to ${max}`;
  const gender = social.gender === "Female" ? "women" : social.gender === "Male" ? "men" : null;
  return gender && levels ? `${gender} at ${levels}` : (gender ?? levels ?? "anyone");
}

/** The limit that keeps a Player from replying In or Maybe (#15), in a word or two, for a badge. */
export function keptOutLabel(limit: SocialLimit, gender: SocialGender | null): string {
  if (limit === "Gender") return gender === "Male" ? "For men" : "For women";
  return limit === "NoLevel" ? "Needs a level" : "Not your level";
}

/** Why a Player can't reply In or Maybe (#15): who the Social is for, and for one with no level, who gives it. */
export function describeKeptOut(limit: SocialLimit, social: Limits): string {
  const who = forWhom(social);
  return limit === "NoLevel"
    ? `This one's for ${who}, and you haven't got a level yet. A club manager sets levels.`
    : `This one's for ${who}.`;
}

/** Why a week takes no replies now (#15), by its status, as a member reads it. */
export const REPLIES_CLOSED: Record<Exclude<SocialWeekStatus, "Open">, string> = {
  Upcoming: "It opens for replies when the week before it ends.",
  Started: "It's under way, so replies are closed.",
  Ended: "It's been played.",
  Cancelled: "It's off this week, so replies are closed.",
};
