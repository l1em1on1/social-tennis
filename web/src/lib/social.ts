import { courtName, courtWords } from "@/words/courts";
import { describeCourtsFilled, socialCourtWords } from "@/words/social-courts";
import { outOfDateWords, socialDrawWords } from "@/words/social-draw";
import { formatWords, ratingWeightWords, riverStartWords, singlesWords, whoForWords } from "@/words/social-options";
import { socialScoreWords } from "@/words/social-scores";
import { socialWords } from "@/words/socials";
import type { components } from "@/lib/api/schema";
import { describeLevels } from "@/lib/club";
import { asDate, formatDayAndMonth } from "@/lib/dates";
import { hhmm, type Weekday } from "@/lib/times";
import { andList } from "@/lib/list";
import { socialReplyWords as words } from "@/words/social-replies";

export { describeKeptOut, keptOutLabel, notEnoughIn } from "@/words/social-replies";

type Schemas = components["schemas"];

export type SocialFormat = Schemas["SocialFormat"];
export type RiverStart = NonNullable<Schemas["RiverStart"]>;
export type SocialSingles = Schemas["SocialSingles"];
export type SocialRatingWeight = Schemas["SocialRatingWeight"];
export type SocialGender = NonNullable<Schemas["PlayerGender"]>;
export type SocialWeekStatus = Schemas["SocialSessionStatus"];
export type CourtSurface = Schemas["CourtSurface"];
export type SocialCourt = Schemas["SocialCourt"];
export type ClubCourt = Schemas["ClubCourt"];
/** A heads-up only: the weeks still play on the court. */
type Closure = Schemas["SocialCourtClosure"];
/** One of the Club's courts another Social has at the same time: a heads-up beside it once picked. */
export type CourtClash = Schemas["SocialCourtClash"];

/** The API's limits (Social.NameMaxLength, MaxCourts, MinRoundMinutes, MaxRoundMinutes, SocialSession.NoteMaxLength, Player.NameMaxLength). */
export const SOCIAL_LIMITS = {
  name: 200,
  courts: { min: 1, max: 30 },
  roundMinutes: { min: 5, max: 180 },
  note: 500,
  guestName: 100,
} as const;

/** The API's `Court.MinNumber` to `Court.MaxNumber`. */
export const COURT_NUMBERS = { min: 1, max: 99 } as const;

export const COURT_SURFACES: CourtSurface[] = ["Astro", "Acrylic"];

export const describeCourt = (court: { number: number; surface: CourtSurface; lights: boolean }): string =>
  [courtName(court.number), court.surface, ...(court.lights ? [courtWords.lights] : [])].join(" · ");

export function describeCourts(courts: readonly SocialCourt[]): string {
  if (courts.length === 0) return socialCourtWords.none;
  return courts.length === 1 ? courtName(courts[0].number) : socialCourtWords.several(courts.map((court) => court.number));
}

export function describeClosure({ firstDay, lastDay }: Closure): string {
  if (lastDay === null) return courtWords.from(formatDayAndMonth(firstDay));
  if (lastDay === firstDay) return formatDayAndMonth(firstDay);
  const sameMonth = firstDay.slice(0, 7) === lastDay.slice(0, 7);
  return `${sameMonth ? asDate(firstDay).getUTCDate() : formatDayAndMonth(firstDay)}–${formatDayAndMonth(lastDay)}`;
}

/**
 * The closure a court is in on a day, of those given: the one that ends last, and of those the one that began first,
 * as the API picks for a week (`CourtClosure.On`).
 */
export function closureOn<C extends Closure>(closures: readonly C[], date: string): C | null {
  const ends = (closure: Closure): string => closure.lastDay ?? "9999-12-31";
  const on = closures.filter((closure) => closure.firstDay <= date && date <= ends(closure));
  return on.sort((a, b) => ends(b).localeCompare(ends(a)) || a.firstDay.localeCompare(b.firstDay))[0] ?? null;
}

export function describeClash(court: { id: string; number: number }, clashes: readonly CourtClash[]): string | null {
  const socials = clashes.filter((clash) => clash.courtId === court.id).map((clash) => clash.socialName);
  return socials.length === 0 ? null : socialCourtWords.clash({ socials, court: court.number });
}

/** In the order a form offers them, which is the words' own. */
const optionsOf = <Value extends string, Words>(words: Record<Value, Words>): (Words & { value: Value })[] =>
  (Object.keys(words) as Value[]).map((value) => ({ value, ...words[value] }));

export const SOCIAL_FORMATS = optionsOf(formatWords);
export const RIVER_STARTS = optionsOf(riverStartWords);
export const SOCIAL_SINGLES = optionsOf(singlesWords);
export const SOCIAL_RATING_WEIGHTS = optionsOf(ratingWeightWords);
export const SOCIAL_GENDERS = (["", "Female", "Male"] as const).map((value) => ({ value, label: whoForWords.genders[value] }));

export function describeFormat(format: SocialFormat, riverStart: RiverStart | null): string {
  const { label } = formatWords[format];
  return format === "UpAndDownTheRiver" && riverStart ? `${label}, ${riverStartWords[riverStart].label.toLowerCase()}` : label;
}

export const describeSingles = (singles: SocialSingles): string => singlesWords[singles].described;

/**
 * Who a Social is for: "Levels 3–5 · Women", "Level 2 · Men" or "Anyone"; one that's invitation only is "Invited
 * members" to its managers and "Private" to members, the owner's word for what members see.
 */
export function describeWhoFor(
  social: {
    minLevel: number | null;
    maxLevel: number | null;
    gender: SocialGender | null;
    invitationOnly: boolean;
  },
  reader: "manager" | "member",
): string {
  // Its invitations override its limits.
  if (social.invitationOnly) return whoForWords.invited[reader];
  const gender = social.gender && whoForWords.genders[social.gender];
  return [describeLevels(social), gender].filter(Boolean).join(" · ") || whoForWords.anyone;
}

export const describeWhen = (weekday: Weekday, startTime: string, endTime: string): string =>
  socialWords.when({ weekday, start: hhmm(startTime), end: hhmm(endTime) });

const minutesOf = (time: string): number | null =>
  /^\d{2}:\d{2}/.test(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null;

export function roundsIn(startTime: string, endTime: string, roundMinutes: number): number {
  const from = minutesOf(startTime);
  const to = minutesOf(endTime);
  return from !== null && to !== null && to > from && roundMinutes > 0 ? Math.floor((to - from) / roundMinutes) : 0;
}

/**
 * By its number at the Club. The draw's court 1, the top court, is the week's
 * first pick, and a singles court comes after the doubles.
 */
export const courtLabel = (game: { courtNumber?: number | null }): string =>
  game.courtNumber === null || game.courtNumber === undefined ? socialCourtWords.gone : courtName(game.courtNumber);

export const WEEK_STATUS: Record<SocialWeekStatus, { label: string; tone: "neutral" | "success" | "warning" | "info" }> = {
  Upcoming: { label: socialWords.status.Upcoming, tone: "neutral" },
  Open: { label: socialWords.status.Open, tone: "success" },
  Started: { label: socialWords.status.Started, tone: "info" },
  Ended: { label: socialWords.status.Ended, tone: "neutral" },
  Cancelled: { label: socialWords.status.Cancelled, tone: "warning" },
};

/** As the API pages them by default (`GetSocialSessions.DefaultLimit`). */
export const WEEKS_A_PAGE = 10;

/**
 * The most a Social has: four weeks past today, as the API runs them
 * (`Social.WeeksAhead`), and today's too on its own weekday.
 */
export const WEEKS_TO_COME = 5;

export const weeksOffset = (value: string | string[] | undefined): number =>
  typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : 0;

export function pastWeeksPager(basePath: string, offset: number, total: number): { previousHref?: string; nextHref?: string } {
  const href = (to: number): string => (to > 0 ? `${basePath}?past=${to}` : basePath);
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

export const isWeekDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * As the API cuts them (`Domain/SocialPlaces.cs`), for a list its managers can
 * sort. With singles allowed, exactly two left over with a court free take it
 * for singles, if at least two of the Ins ticked "Happy to play singles",
 * anywhere on the list: the draw puts those who ticked on it in turns.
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

export type SocialAnswer = NonNullable<Schemas["SocialAnswer"]>;
export type SocialLimit = NonNullable<Schemas["SocialLimit"]>;
type SessionList = Schemas["SocialSessionList"];
type ListEntry = Schemas["SocialListEntry"];
export type SocialDraw = Schemas["SocialSessionDraw"];
export type DrawPlace = Schemas["SocialGamePlace"];

/**
 * A round with a score keeps who played it, so a place's holder can differ from
 * one round to the next: the row follows the person.
 */
export const drawPlaceKey = (place: DrawPlace): string =>
  place.empty
    ? `empty:${place.place}`
    : place.playerId
      ? `player:${place.playerId}`
      : place.entryId
        ? `entry:${place.entryId}`
        : `guest:${place.name}:${place.place}`;

const byName = new Intl.Collator("en-GB").compare;

export const compareDrawNames = (a: Pick<DrawPlace, "name">, b: Pick<DrawPlace, "name">): number => byName(a.name ?? "", b.name ?? "");

export type PlayerRound = Schemas["SocialPlayerRound"];

export type GameScore = Schemas["SocialGameScore"];

/**
 * A round with a score keeps who played it, so someone who left after it is in
 * that round but holds no place.
 */
function drawHolders(draw: SocialDraw): Set<string> {
  return new Set(draw.places.flatMap((place) => (place.entryId ? [place.entryId] : [])));
}

export function drawPlaces(draw: SocialDraw): { places: number; empty: number } {
  return { places: draw.places.length, empty: draw.places.filter((place) => place.empty).length };
}

export const scoreText = (score: Pick<GameScore, "side1" | "side2">): string => `${score.side1}–${score.side2}`;

export const sideNames = (side: readonly DrawPlace[]): string => side.map(nameInDraw).join(" & ");

export function resultFor(score: Pick<GameScore, "side1" | "side2">, side: number): string {
  const [own, theirs] = side === 1 ? [score.side1, score.side2] : [score.side2, score.side1];
  const result = own > theirs ? socialScoreWords.won : own < theirs ? socialScoreWords.lost : socialScoreWords.drew;
  return `${result} ${own}–${theirs}`;
}

/** Whether a game is on a court of the river, not the singles court beside it: there it can't end level. */
export const inTheRiver = (draw: Pick<SocialDraw, "format" | "doublesCourts" | "singlesCourts">, court: number): boolean =>
  draw.format === "UpAndDownTheRiver" && court <= (draw.doublesCourts > 0 ? draw.doublesCourts : draw.singlesCourts);

/** Every court has its game and its score: a round of the river can be short of a game, added as it's played. */
export const roundFinished = (draw: Pick<SocialDraw, "doublesCourts" | "singlesCourts">, round: SocialDraw["rounds"][number]): boolean =>
  round.games.length === draw.doublesCourts + draw.singlesCourts && round.games.every((game) => game.score);

/**
 * Who's waiting for a place in a week's draw: the Ins holding none, in list order. Once there's a draw it says who
 * plays, not the list's cut by the courts: after someone leaves, their place is empty until a manager fills it, so a
 * name the list cuts can still hold one, and one it places can wait.
 */
export function waitingForDraw(list: SessionList, draw: SocialDraw): ListEntry[] {
  const held = drawHolders(draw);
  return [...list.playing, ...list.waiting].filter((entry) => !held.has(entry.id));
}

export const nameInDraw = (place: DrawPlace): string => (place.empty || !place.name ? socialDrawWords.anEmpty : place.name);

type DrawnWeek = { format: SocialFormat; riverStart: RiverStart | null; startTime: string; endTime: string; roundMinutes: number };

/**
 * What a draw made now would do differently, as the API compares them
 * (`SocialDraw.OutOfDate`).
 */
export function whyOutOfDate(week: DrawnWeek, list: SessionList, draw: SocialDraw): string[] {
  const reasons: string[] = [];
  const then = describeFormat(draw.format, draw.riverStart);
  const now = describeFormat(week.format, week.riverStart);
  if (then !== now) reasons.push(outOfDateWords.format({ then, now }));
  const rounds = roundsIn(week.startTime, week.endTime, week.roundMinutes);
  if (rounds !== draw.roundCount) reasons.push(outOfDateWords.rounds({ then: draw.roundCount, now: rounds }));
  const filled = { doublesCourts: list.doublesCourts, singlesCourts: list.singlesCourts };
  const drawn = { doublesCourts: draw.doublesCourts, singlesCourts: draw.singlesCourts };
  if (filled.doublesCourts !== drawn.doublesCourts || filled.singlesCourts !== drawn.singlesCourts) {
    reasons.push(outOfDateWords.courts({ then: describeCourtsFilled(drawn), now: describeCourtsFilled(filled) }));
  }
  return reasons.length > 0 ? reasons : [outOfDateWords.other];
}

export function whoMovesIfRedrawn(draw: Pick<SocialDraw, "nowIn" | "nowOut">): string | null {
  const names = (entries: SocialDraw["nowIn"]): string | null => (entries.length > 0 ? andList(entries.map((entry) => entry.name)) : null);
  const gain = names(draw.nowIn);
  const wait = names(draw.nowOut);
  return gain || wait ? outOfDateWords.moves({ gain, wait }) : null;
}

export const SOCIAL_ANSWERS: SocialAnswer[] = ["In", "Maybe", "Out"];

/**
 * `waiting` is In with every place taken; `played` if they had a place earlier
 * in the night, in a round with a score. `filling` is In with a court still
 * free but too few in to fill it, so nobody plays on it yet.
 */
type SocialPlace =
  | { kind: "playing" }
  | { kind: "waiting"; line: number; played: boolean }
  | { kind: "filling" }
  | { kind: "maybe" }
  | { kind: "out" }
  | { kind: "none" };

/**
 * Once there's a draw, the draw says it: anyone In without a place in it waits,
 * even with a place empty: only a manager fills one. Before it, the list's cut
 * by the courts says it.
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
    if (draw.places.some((place) => place.playerId === player.playerId)) return { kind: "playing" };
    const line = waitingForDraw(list, draw).findIndex((entry) => entry.playerId === player.playerId);
    // A round with a score keeps who played it, so someone taken off since can have rounds and no place.
    return line >= 0 ? { kind: "waiting", line: line + 1, played: player.rounds.length > 0 } : { kind: "filling" };
  }
  if (list.playing.some((entry) => entry.playerId === player.playerId)) return { kind: "playing" };
  const full = list.doublesCourts + list.singlesCourts >= week.courts.length;
  const line = list.waiting.findIndex((entry) => entry.playerId === player.playerId);
  return full && line >= 0 ? { kind: "waiting", line: line + 1, played: false } : { kind: "filling" };
}

type PlaceTone = "neutral" | "accent" | "success" | "warning" | "info";

/**
 * Said as the week stands: once it's been played, who played and who didn't get
 * a place; on a week that's off, nobody plays or waits, though the list is kept
 * for its coming back; and no reply is no longer "yet" once replies have
 * closed.
 */
export function describePlace(place: SocialPlace, status: SocialWeekStatus): { label: string; tone: PlaceTone } {
  const played = status === "Ended";
  if (status === "Cancelled" && (place.kind === "playing" || place.kind === "waiting" || place.kind === "filling")) {
    return { label: words.off, tone: "neutral" };
  }
  switch (place.kind) {
    case "playing":
      return played ? { label: words.played, tone: "success" } : { label: words.playing, tone: "success" };
    case "waiting":
      if (played && place.played) return { label: words.played, tone: "success" };
      return played ? { label: words.missed, tone: "neutral" } : { label: words.waiting(place.line), tone: "warning" };
    case "filling":
      return played ? { label: words.missed, tone: "neutral" } : { label: words.filling, tone: "accent" };
    case "maybe":
      return { label: words.maybe, tone: "info" };
    case "out":
      return { label: words.out, tone: "neutral" };
    case "none":
      return { label: status === "Open" || status === "Upcoming" ? words.yet : words.none, tone: "neutral" };
  }
}

/**
 * Replies are closed, so nothing on its list is "yet", though its managers may
 * still change it under way.
 */
export const isOver = (status: SocialWeekStatus): boolean => status === "Started" || status === "Ended";

/** A place or a round of a draw, as an action is sent one. */
export const isPlace = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000;
