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
 * What a refusal on a Social's managers' screens means, by the API's 409 type (#15, PRs 2 and 3), in the club-mate
 * voice. The limits' three (`outside-levels`, `no-level`, `other-gender`) refuse only a member's own reply, which is
 * PR 4b's screen: a manager's add skips the limits.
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
};

/** A refusal's words, by its type, or the page's own for one it doesn't know. */
export const socialRefusal = (type: unknown) =>
  typeof type === "string" && type in SOCIAL_REFUSALS
    ? SOCIAL_REFUSALS[type]
    : { title: "That didn't save", description: "Things moved while you were looking. Have a look and try again." };
