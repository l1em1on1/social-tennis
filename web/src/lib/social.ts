import type { components } from "@/lib/api/schema";
import { hhmm, type Weekday } from "@/lib/times";

type Schemas = components["schemas"];

export type SocialFormat = Schemas["SocialFormat"];
export type RiverStart = NonNullable<Schemas["RiverStart"]>;
export type SocialSingles = Schemas["SocialSingles"];
export type SocialGender = NonNullable<Schemas["PlayerGender"]>;
export type SocialWeekStatus = Schemas["SocialSessionStatus"];

/** The API's limits (Social.NameMaxLength, MinCourts, MaxCourts, MinRoundMinutes, MaxRoundMinutes, SocialSession.NoteMaxLength). */
export const SOCIAL_LIMITS = {
  name: 200,
  courts: { min: 1, max: 30 },
  roundMinutes: { min: 5, max: 180 },
  note: 500,
  /** A guest's name: Player.NameMaxLength. */
  guestName: 100,
  rating: { min: 1, max: 10_000 },
} as const;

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
    rule: "Two left over get a court of their own if both tick “Happy to play singles”.",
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

/** Weeks a page on a Social's page, as the API pages them by default (ADR-0012). */
export const WEEKS_A_PAGE = 10;

/** An offset into a Social's weeks, from its page's URL: a whole number, or the first page. */
export const weeksOffset = (value: string | string[] | undefined) =>
  typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : 0;

/**
 * The pager's links for one of a Social's lists of weeks (`?upcoming=` or `?past=`) on its page at `basePath`,
 * keeping the other list where it is.
 */
export function weeksPager(
  basePath: string,
  offsets: { upcoming: number; past: number },
  key: "upcoming" | "past",
  total: number,
): { previousHref?: string; nextHref?: string } {
  const href = (offset: number) => {
    const search = new URLSearchParams();
    const other = key === "upcoming" ? "past" : "upcoming";
    if (offset > 0) search.set(key, String(offset));
    if (offsets[other] > 0) search.set(other, String(offsets[other]));
    const text = search.toString();
    return `${basePath}${text ? `?${text}` : ""}`;
  };
  const offset = offsets[key];
  return {
    previousHref: offset > 0 ? href(Math.max(0, offset - WEEKS_A_PAGE)) : undefined,
    nextHref: offset + WEEKS_A_PAGE < total ? href(offset + WEEKS_A_PAGE) : undefined,
  };
}

/** A week's date, as the API names a week in its path: YYYY-MM-DD. */
export const isWeekDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * The places on a week (#15, #16 "Numbers"), as the API cuts them (`Domain/SocialPlaces.cs`), for the list its manager
 * is sorting: how many from the top play, on how many courts of each kind. The rest wait.
 * - Singles only: two a court, as many courts as the list fills.
 * - Otherwise doubles courts first, four a court, as many as the list fills; with singles allowed, exactly two left
 *   over with a court free take it for singles, if both ticked "Happy to play singles".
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
  if (
    singles === "Allowed" &&
    doublesCourts < courts &&
    count - placed === 2 &&
    happyToPlaySingles[placed] &&
    happyToPlaySingles[placed + 1]
  ) {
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
 * Where one of a member's Players stands on a week (#15), from the API's list as it is, its places cut by the courts:
 * - `playing`: given a place;
 * - `waiting`: In with every court full, so in line for a place, counted from the first one waiting;
 * - `filling`: In with a court still free but too few in to fill it (fewer than four on a week of doubles), so nobody
 *   plays on it yet;
 * - `maybe`, `out`, or `none` for no reply yet.
 */
export type SocialPlace =
  { kind: "playing" } | { kind: "waiting"; line: number } | { kind: "filling" } | { kind: "maybe" } | { kind: "out" } | { kind: "none" };

export function placeOf(
  list: SessionList,
  courts: number | string,
  player: { playerId: string; answer: SocialAnswer | null },
): SocialPlace {
  if (player.answer === "Maybe") return { kind: "maybe" };
  if (player.answer === "Out") return { kind: "out" };
  if (player.answer !== "In") return { kind: "none" };
  if (list.playing.some((entry) => entry.playerId === player.playerId)) return { kind: "playing" };
  const full = Number(list.doublesCourts) + Number(list.singlesCourts) >= Number(courts);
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

/** A week under way or played: its list stays as it is. */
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
