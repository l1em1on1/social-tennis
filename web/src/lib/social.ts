import type { components } from "@/lib/api/schema";
import { sayDate } from "@/lib/dates";
import { ordinal } from "@/lib/ordinal";
import { hhmm, type Weekday } from "@/lib/times";

type Schemas = components["schemas"];

export type SocialFormat = Schemas["SocialFormat"];
export type RiverStart = NonNullable<Schemas["RiverStart"]>;
export type SocialSingles = Schemas["SocialSingles"];
export type SocialRatingWeight = Schemas["SocialRatingWeight"];
export type SocialGender = NonNullable<Schemas["PlayerGender"]>;
export type SocialWeekStatus = Schemas["SocialSessionStatus"];
export type CourtSurface = Schemas["CourtSurface"];
/** A court a Social or a week picks, the top court first: for a week, to its managers, with the closure it's in that day. */
export type SocialCourt = Schemas["SocialCourt"];
/** One of a Club's courts, as its managers list them, with its closures not over yet. */
export type ClubCourt = Schemas["ClubCourt"];
/** Days a court is closed: from the first, until the last or until further notice. A heads-up only (ADR-0045). */
type Closure = Schemas["SocialCourtClosure"];
/** One of the Club's courts another Social has at the same time: a heads-up beside it once picked (ADR-0045). */
export type CourtClash = Schemas["SocialCourtClash"];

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

/** A court's number at its Club: Court.MinNumber to Court.MaxNumber. */
export const COURT_NUMBERS = { min: 1, max: 99 } as const;

export const COURT_SURFACES: CourtSurface[] = ["Astro", "Acrylic"];

/** "Court 6": a court by its number at the Club, as members say it. */
export const courtName = (number: number | string) => `Court ${Number(number)}`;

/** "Court 6 · Astro · Lights": a court, with its surface and its lights if it has them. */
export const describeCourt = (court: { number: number | string; surface: CourtSurface; lights: boolean }) =>
  [courtName(court.number), court.surface, ...(court.lights ? ["Lights"] : [])].join(" · ");

/** "Courts 6, 2 and 5", or "Court 6": the courts a week plays on, or a Social's usual ones, the top court first. */
export function describeCourts(courts: readonly SocialCourt[]): string {
  const numbers = courts.map((court) => String(Number(court.number)));
  if (numbers.length === 0) return "No courts";
  return numbers.length === 1 ? courtName(numbers[0]) : `Courts ${andList(numbers)}`;
}

/** A closure's days: "3–10 March", "3 March", or "from 3 March" until further notice. */
export function describeClosure({ firstDay, lastDay }: Closure): string {
  const day = (date: string) => sayDate(date, { day: "numeric", month: "long" });
  if (lastDay === null) return `from ${day(firstDay)}`;
  if (lastDay === firstDay) return day(firstDay);
  const sameMonth = firstDay.slice(0, 7) === lastDay.slice(0, 7);
  return `${sameMonth ? sayDate(firstDay, { day: "numeric" }) : day(firstDay)}–${day(lastDay)}`;
}

/**
 * The closure a court is in on a day, of those given: the one that ends last, and of those the one that began first,
 * as the API picks for a week (`CourtClosure.On`).
 */
export function closureOn<C extends Closure>(closures: readonly C[], date: string): C | null {
  const ends = (closure: Closure) => closure.lastDay ?? "9999-12-31";
  const on = closures.filter((closure) => closure.firstDay <= date && date <= ends(closure));
  return on.sort((a, b) => ends(b).localeCompare(ends(a)) || a.firstDay.localeCompare(b.firstDay))[0] ?? null;
}

/**
 * "Heads-up: Mixed Doubles has Court 3 then too.": the other Socials with a court at the same time, by name, or null
 * for none.
 */
export function describeClash(court: { id: string; number: number | string }, clashes: readonly CourtClash[]): string | null {
  const names = clashes.filter((clash) => clash.courtId === court.id).map((clash) => clash.socialName);
  if (names.length === 0) return null;
  return `Heads-up: ${andList(names)} ${names.length === 1 ? "has" : "have"} ${courtName(court.number)} then too.`;
}

/** How the games are drawn, with what each means, in the club-mate voice. */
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

/** How much a Social's games count toward ratings, set while it keeps scores (ADR-0044), with what each means. */
export const SOCIAL_RATING_WEIGHTS: { value: SocialRatingWeight; label: string; rule: string }[] = [
  { value: "Full", label: "In full", rule: "As much as a league game." },
  { value: "Half", label: "Half", rule: "Half as much as a league game, since social games are shorter." },
  { value: "None", label: "Not at all", rule: "Its scores don't change anyone's rating." },
];

const formatLabel = (format: SocialFormat) => SOCIAL_FORMATS.find((option) => option.value === format)?.label ?? format;

/** "Up and down the river, by level": the format, and for the river how round 1 is drawn. */
export function describeFormat(format: SocialFormat, riverStart: RiverStart | null): string {
  const start = RIVER_STARTS.find((option) => option.value === riverStart);
  return format === "UpAndDownTheRiver" && start ? `${formatLabel(format)}, ${start.label.toLowerCase()}` : formatLabel(format);
}

export const describeSingles = (singles: SocialSingles) =>
  ({ None: "No singles", Allowed: "Singles allowed", Only: "Singles only" })[singles];

/** Who a Social is for: "Levels 3–5 · Women", "Level 2 · Men", or "Anyone". */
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
const minutesOf = (time: string) => (/^\d{2}:\d{2}/.test(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null);

/** How many rounds a week makes: its length over the round's, or 0 when either isn't known yet. */
export function roundsIn(startTime: string, endTime: string, roundMinutes: number): number {
  const from = minutesOf(startTime);
  const to = minutesOf(endTime);
  return from !== null && to !== null && to > from && roundMinutes > 0 ? Math.floor((to - from) / roundMinutes) : 0;
}

export const courtCount = (courts: number | string) => `${Number(courts)} ${Number(courts) === 1 ? "court" : "courts"}`;

/** A game whose week has fewer courts now than when it was drawn has none: its managers draw again. */
const NO_COURT = "No court now";

/**
 * A game's court, or a round's, as members read it: "Court 6", by its number at the Club. The draw's court 1,
 * the top court, is the week's first pick, and a singles court comes after the doubles.
 */
export const courtLabel = (game: { courtNumber?: number | string | null }) =>
  game.courtNumber === null || game.courtNumber === undefined ? NO_COURT : courtName(game.courtNumber);

/** A date in two parts, so the weekday has no comma after it, as the app writes days ("Friday 20 November"). */
function sayDay(date: string, length: "long" | "short"): string {
  return `${sayDate(date, { weekday: length })} ${sayDate(date, { day: "numeric", month: length, year: "numeric" })}`;
}

/** "Thursday 26 November 2026": a week, named by its date, as its page's heading says it. */
export const formatWeekDate = (date: string) => sayDay(date, "long");

/** "Thu 26 Nov 2026": a week in a list of weeks. */
export const formatWeekShort = (date: string) => sayDay(date, "short");

/** A week's status, as its members and managers read it: what it means for replies and the list. */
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
 * The most weeks to come a Social has, so they fit one page: four weeks past today, as the API runs them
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
 * The weeks to come a member sees on a Social's page: the next one played (the open one, or tonight's on the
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
 * The places on a week, as the API cuts them (`Domain/SocialPlaces.cs`), for a list its managers can sort: how many
 * from the top play, on how many courts of each kind. The rest wait.
 * - Singles only: two a court, as many courts as the list fills.
 * - Otherwise doubles courts first, four a court, as many as the list fills; with singles allowed, exactly two left
 *   over with a court free take it for singles, if at least two of the Ins ticked "Happy to play singles", anywhere on
 *   the list. The draw puts those who ticked on it in turns.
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

/** Why nothing about a Social changes any more, wherever a change to it is refused (`social-ended`). */
export const SOCIAL_ENDED = "This social has ended, so nothing about it changes now.";

/** A change to a Social or one of its weeks refused with no words of its own: the page was out of date. */
export const THINGS_MOVED = "Things moved while you were looking. Have a look and try again.";

export type SocialAnswer = NonNullable<Schemas["SocialAnswer"]>;
export type SocialLimit = NonNullable<Schemas["SocialLimit"]>;
type SessionList = Schemas["SocialSessionList"];
type ListEntry = Schemas["SocialListEntry"];
export type SocialDraw = Schemas["SocialSessionDraw"];
export type DrawPlace = Schemas["SocialGamePlace"];
export type PlayerRound = Schemas["SocialPlayerRound"];

export type GameScore = Schemas["SocialGameScore"];

/**
 * The names holding a place in a week's draw now: its places' holders, who play the rounds still to score. A round
 * with a score keeps who played it, so someone who left after it is in that round but holds no place.
 */
function drawHolders(draw: SocialDraw): Set<string> {
  return new Set(draw.places.flatMap((place) => (place.entryId ? [place.entryId] : [])));
}

export function drawPlaces(draw: SocialDraw): { places: number; empty: number } {
  return { places: draw.places.length, empty: draw.places.filter((place) => place.empty).length };
}

/** "6–4": a game's score, side 1's games first. */
export const scoreText = (score: Pick<GameScore, "side1" | "side2">) => `${Number(score.side1)}–${Number(score.side2)}`;

/** A side by its names, as a score says it: "Jo Bennett & Nia Brooks", "an empty place". */
export const sideNames = (side: readonly DrawPlace[]) => side.map(nameInDraw).join(" & ");

/**
 * A game's score from one side, their games first: "Won 6–4", "Lost 3–6", "Drew 5–5". `side` is theirs, 1 or 2.
 */
export function resultFor(score: Pick<GameScore, "side1" | "side2">, side: number | string): string {
  const [own, theirs] = Number(side) === 1 ? [Number(score.side1), Number(score.side2)] : [Number(score.side2), Number(score.side1)];
  return `${own > theirs ? "Won" : own < theirs ? "Lost" : "Drew"} ${own}–${theirs}`;
}

/** Whether a game is on a court of the river, not the singles court beside it: there it can't end level. */
export const inTheRiver = (draw: Pick<SocialDraw, "format" | "doublesCourts" | "singlesCourts">, court: number | string) =>
  draw.format === "UpAndDownTheRiver" &&
  Number(court) <= (Number(draw.doublesCourts) > 0 ? Number(draw.doublesCourts) : Number(draw.singlesCourts));

/** What the river's scores do, said above its draw where the week keeps scores. */
export const RIVER_SCORES = "Put each score in as the game ends: the next round comes once every court's in.";

/**
 * Who's waiting for a place in a week's draw: the Ins holding none, in list order. Once there's a draw it says who
 * plays, not the list's cut by the courts: after someone leaves with nobody waiting the draw keeps its places, so a
 * name the list cuts can still hold one.
 */
export function waitingForDraw(list: SessionList, draw: SocialDraw): ListEntry[] {
  const held = drawHolders(draw);
  return [...list.playing, ...list.waiting].filter((entry) => !held.has(entry.id));
}

/** A place in a game, by who holds it, or "an empty place". */
export const nameInDraw = (place: DrawPlace) => (place.empty || !place.name ? "an empty place" : place.name);

/** "Jo Bennett and Nia Brooks", "Jo, Nia and Alex": names as a sentence says them. */
const andList = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);

/** The week as a draw made now would see it: its format and times. */
type DrawnWeek = { format: SocialFormat; riverStart: RiverStart | null; startTime: string; endTime: string; roundMinutes: number | string };

/**
 * Why a draw is out of date, in sentences: what a draw made now would do differently, as the API compares them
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

/** Who a draw made again would change, from its `nowIn` and `nowOut`: "Made again, Dee would get a place, and Ella would wait." */
export function whoMovesIfRedrawn(draw: Pick<SocialDraw, "nowIn" | "nowOut">): string | null {
  const gain = draw.nowIn.length > 0 ? `${andList(draw.nowIn.map((entry) => entry.name))} would get a place` : null;
  const wait = draw.nowOut.length > 0 ? `${andList(draw.nowOut.map((entry) => entry.name))} would wait` : null;
  return gain || wait ? `Made again, ${[gain, wait].filter(Boolean).join(", and ")}.` : null;
}

/** The three replies a member gives (CONTEXT.md's RSVP), in the order the buttons show them. */
export const SOCIAL_ANSWERS: SocialAnswer[] = ["In", "Maybe", "Out"];

/**
 * Where one of a member's Players stands on a week:
 * - `playing`: given a place;
 * - `waiting`: In with every place taken, so in line for one, counted from the first one waiting;
 * - `filling`: In with a court still free but too few in to fill it (fewer than four on a week of doubles), so nobody
 *   plays on it yet;
 * - `maybe`, `out`, or `none` for no reply yet.
 */
export type SocialPlace =
  { kind: "playing" } | { kind: "waiting"; line: number } | { kind: "filling" } | { kind: "maybe" } | { kind: "out" } | { kind: "none" };

/**
 * A Player's place, from the API's answers. Once there's a draw, the draw says it: a Player with rounds in it is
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
  const full = Number(list.doublesCourts) + Number(list.singlesCourts) >= week.courts.length;
  const line = list.waiting.findIndex((entry) => entry.playerId === player.playerId);
  return full && line >= 0 ? { kind: "waiting", line: line + 1 } : { kind: "filling" };
}

export type PlaceTone = "neutral" | "accent" | "success" | "warning" | "info";

/**
 * A place in a word or two, for a badge: "You're playing", "Waiting: 3rd", "Maybe". Said as the week stands: once it's
 * been played, who played and who didn't get a place; on a week that's off, nobody plays or waits, though the list is
 * kept for its coming back; and no reply is no longer "yet" once replies have closed.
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
 * Why someone In isn't playing though a court is free: too few in to fill it. "Yet" while the week can still
 * change: not once it's under way or played (`over`).
 */
export const notEnoughIn = (singles: SocialSingles, over = false) =>
  `Not enough in for a court${over ? "" : " yet"}: ${singles === "Only" ? "two" : "four"} make one.`;

/** A week under way or played: replies are closed, so nothing on its list is "yet" (its managers may still change it under way). */
export const isOver = (status: SocialWeekStatus) => status === "Started" || status === "Ended";

type Limits = { minLevel: number | string | null; maxLevel: number | string | null; gender: SocialGender | null };

/** Who a Social is for, in a sentence: "women at levels 2 to 4", "levels 2 to 4", "level 3", "men", "anyone". */
function forWhom(social: Limits): string {
  const min = social.minLevel === null ? null : Number(social.minLevel);
  const max = social.maxLevel === null ? null : Number(social.maxLevel);
  const levels = min === null || max === null ? null : min === max ? `level ${min}` : `levels ${min} to ${max}`;
  const gender = social.gender === "Female" ? "women" : social.gender === "Male" ? "men" : null;
  return gender && levels ? `${gender} at ${levels}` : (gender ?? levels ?? "anyone");
}

/** The limit that keeps a Player from replying In or Maybe, in a word or two, for a badge. */
export function keptOutLabel(limit: SocialLimit, gender: SocialGender | null): string {
  if (limit === "Gender") return gender === "Male" ? "For men" : "For women";
  return limit === "NoLevel" ? "Needs a level" : "Not your level";
}

/** Why a Player can't reply In or Maybe: who the Social is for, and for one with no level, who gives it. */
export function describeKeptOut(limit: SocialLimit, social: Limits): string {
  const who = forWhom(social);
  return limit === "NoLevel"
    ? `This one's for ${who}, and you haven't got a level yet. A club manager sets levels.`
    : `This one's for ${who}.`;
}

/** Why a week takes no replies now, by its status, as a member reads it. */
export const REPLIES_CLOSED: Record<Exclude<SocialWeekStatus, "Open">, string> = {
  Upcoming: "It opens for replies when the week before it ends.",
  Started: "It's under way, so replies are closed.",
  Ended: "It's been played.",
  Cancelled: "It's off this week, so replies are closed.",
};
