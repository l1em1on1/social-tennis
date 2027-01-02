import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/dates";
import { NOT_OFFERED } from "@/words/writes";

type FieldError = components["schemas"]["FieldError"];

type Values = { [Value in Exclude<keyof FieldError, "code">]-?: NonNullable<FieldError[Value]> };

const beforeTiebreak = (games: number): string => `${games - 1}–${games - 1}`;
const onTiebreak = (games: number): string => `${games}–${games - 1}`;

const raceWords = {
  short: (name: string, target: number) => `A ${name} is first to ${target} points.`,
  close: (name: string, target: number) => `A ${name} needs a 2-point lead, like ${target}–${target - 2} or ${target + 1}–${target - 1}.`,
  long: (name: string, target: number) => `Past ${target}, a ${name} ends as soon as someone is 2 points clear.`,
};

/** What `limit` is for each code: the API's `FieldErrorCode`. */
const fieldErrorWords: Record<FieldError["code"], string | ((values: Values) => string)> = {
  invalid: NOT_OFFERED.values,

  "no-sets": "Enter the score of each set.",
  "too-many-sets": ({ limit }) => (limit === 1 ? "This league plays one set." : "This league plays best of three sets."),
  "game-already-won": "The game was already won: there's no set after that.",
  "game-unfinished": "The game isn't finished: enter the rest of the sets, or record a retirement.",
  "not-a-retirement": "These sets finish the game, so it wasn't a retirement.",
  "games-out-of-range": ({ limit }) => `Games and points are whole numbers from 0 to ${limit}.`,

  "set-too-long": ({ limit }) => `A set ends at ${limit} games.`,
  "set-unfinished": ({ limit }) => `A set ends at ${limit} games, or ${onTiebreak(limit)} on a tiebreak.`,
  "set-won-by-both": ({ limit }) => `${limit}–${limit} can't happen: at ${beforeTiebreak(limit)} the set goes to a tiebreak.`,
  "tiebreak-to-play": ({ limit }) => `At ${beforeTiebreak(limit)} the set goes to a tiebreak: enter its points.`,
  "tiebreak-missing": ({ limit }) => `A ${onTiebreak(limit)} set was won on a tiebreak at ${beforeTiebreak(limit)}: enter its points.`,
  "tiebreak-half-missing": "Enter both sides' tiebreak points.",
  "tiebreak-lost": "The side that won the tiebreak wins the set.",
  "tiebreak-finished": ({ limit }) => `A finished tiebreak wins the set ${onTiebreak(limit)}.`,
  "tiebreak-not-played": ({ limit }) => `Only a set won ${onTiebreak(limit)} has tiebreak points.`,

  "tiebreak-too-short": ({ limit }) => raceWords.short("tiebreak", limit),
  "tiebreak-too-close": ({ limit }) => raceWords.close("tiebreak", limit),
  "tiebreak-too-long": ({ limit }) => raceWords.long("tiebreak", limit),
  "match-tiebreak-too-short": ({ limit }) => raceWords.short("match tiebreak", limit),
  "match-tiebreak-too-close": ({ limit }) => raceWords.close("match tiebreak", limit),
  "match-tiebreak-too-long": ({ limit }) => raceWords.long("match tiebreak", limit),
  "match-tiebreak-has-points": "A match tiebreak's points are its score: it has no tiebreak of its own.",

  "played-before-stage": ({ stage, stageStart }) =>
    `Stage ${stage} started on ${formatDate(stageStart)}: the game can't have been played before that.`,
  "played-in-future": "The date played can't be in the future.",
  "same-score": "That's the score they entered. If it's right, confirm it.",
  "note-too-long": ({ limit }) => `Keep the note to ${limit} characters.`,

  "name-missing": "Give it a name.",
  "name-too-long": ({ limit }) => `A name can be at most ${limit} characters.`,
  "text-too-long": ({ limit }) => `The most is ${limit} characters.`,
  "odd-characters": "Use letters, numbers, spaces and punctuation only.",

  "level-range-half-given": "Give a level range both ends, or neither for any level.",
  "level-out-of-range": ({ min, limit }) => `Levels go from ${min} to ${limit}.`,
  "level-range-upside-down": "The top of the level range can't be below its bottom.",

  "league-ends-too-soon": "The League has to end after it starts.",
  "stage-length-out-of-range": ({ min, limit }) => `A Stage lasts from ${min} to ${limit} weeks or months.`,
  "division-size-out-of-range": ({ min, limit }) => `A Division holds from ${min} to ${limit} Teams.`,

  "social-ends-too-soon": "A social ends after it starts, on the same day.",
  "no-courts": "Pick a court at least.",
  "too-many-courts": ({ limit }) => `Pick ${limit} courts at most.`,
  "court-not-the-clubs": "Pick from this club's courts.",
  "round-length-out-of-range": ({ min, limit }) => `A round lasts from ${min} to ${limit} minutes.`,
  "round-longer-than-social": "A round can't be longer than the social.",
  "week-shorter-than-round": ({ date }) =>
    `The week of ${formatDate(date)} is shorter than a round. Change that week first, or pick a shorter round.`,
  "later-week-shorter-than-round": ({ date, changesFrom }) =>
    `The week of ${formatDate(date)} is shorter than a round. It can change from ${formatDate(changesFrom)}, four weeks before: until then, pick a shorter round.`,
  "start-time-gone": "That time has gone already. Pick one still to come.",
  "shorter-than-round": ({ min }) => `A social lasts a round at least: ${min} minutes.`,

  "date-gone": "That day has gone already. Pick one still to come.",
  "date-too-far-ahead": ({ limit }) => `Pick a day in the next ${limit} days.`,

  "last-stage": "This is the League's last Stage: closing it ends the League.",
  "next-stage-undated": "Give the next Stage its dates.",
  "next-stage-half-dated": "Give the next Stage both its dates.",
  "next-stage-ends-too-soon": "The next Stage ends on or after the day it starts.",
  "next-stage-too-soon": ({ date }) => `The next Stage starts after this one ends: on ${formatDate(date)} or later.`,
  "next-stage-ends-after-league": ({ date }) => `The League ends on ${formatDate(date)}.`,
  "replacements-dont-fit": "Replace only a Team that has withdrawn, each once, and with a different Team each time.",
  "foursomes-replacement-missing": "A Foursomes Division is always 4: name a replacement for each Player who has withdrawn.",
  "division-left-empty": ({ division }) =>
    `Division ${division} would be left with no Teams: name replacements for the Teams that have withdrawn.`,
  "division-left-with-one": ({ division }) =>
    `Division ${division} would be left with one Team: name a replacement for a Team that has withdrawn.`,
};

const NO_VALUES: Values = { limit: 0, min: 0, stage: 0, stageStart: "", date: "", changesFrom: "", division: 0 };

/** A code newer than this web, during a release, reads as `invalid`. */
export function describeFieldError({ code, ...values }: FieldError): string {
  const words = code in fieldErrorWords ? fieldErrorWords[code] : fieldErrorWords.invalid;
  return typeof words === "string" ? words : words({ ...NO_VALUES, ...values } as Values);
}
