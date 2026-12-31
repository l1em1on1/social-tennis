import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/dates";
import { NOT_OFFERED } from "@/words/writes";

type FieldError = components["schemas"]["FieldError"];

interface Values {
  limit: number;
  stage: number;
  stageStart: string;
}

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
};

/** A code newer than this web, during a release, reads as `invalid`. */
export function describeFieldError({ code, limit, stage, stageStart }: FieldError): string {
  const words = code in fieldErrorWords ? fieldErrorWords[code] : fieldErrorWords.invalid;
  return typeof words === "string" ? words : words({ limit: limit ?? 0, stage: stage ?? 0, stageStart: stageStart ?? "" });
}
