import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

/**
 * A Score's rules, mirrored from the API's `ScoreRules`: the entry
 * screen's hints use them, and the API stays the authority. Change both
 * together (ScoreRulesTests pins the API's). Both name what's wrong by the
 * same codes, which `describeFieldError` has the words for.
 */

export type ScoreFormat = Schemas["ScoreFormat"];

/**
 * Side 1's games first. A Set won on a tiebreak is 6–5 (or 9–8) with both
 * Sides' points; a Match Tiebreak's games are its points.
 */
export interface ScoreSet {
  first: number;
  second: number;
  firstTiebreak: number | null;
  secondTiebreak: number | null;
}

export type Side = 1 | 2;

type ScoreError = Pick<Schemas["FieldError"], "code" | "limit">;

type ScoreCheck = { ok: true; winner: Side } | { ok: false; field: string; error: ScoreError };

type SetResult = { state: "won"; winner: Side } | { state: "unfinished"; error: ScoreError } | { state: "impossible"; error: ScoreError };

const TIEBREAK_POINTS = 7;
const MATCH_TIEBREAK_POINTS = 10;

/** Whether the Set at `index` (0 for the first) is played as a Match Tiebreak. */
export const isMatchTiebreak = (format: ScoreFormat, index: number): boolean =>
  format.matchTiebreakDecider && format.setsPerGame === 3 && index === 2;

type NotWon = Exclude<SetResult, { state: "won" }>;

function race(high: number, low: number, kind: "tiebreak" | "match-tiebreak"): NotWon | null {
  const target = kind === "tiebreak" ? TIEBREAK_POINTS : MATCH_TIEBREAK_POINTS;
  if (high < target) {
    return { state: "unfinished", error: { code: `${kind}-too-short`, limit: target } };
  }
  if (high > target && high - low > 2) {
    return { state: "impossible", error: { code: `${kind}-too-long`, limit: target } };
  }
  return high - low < 2 ? { state: "unfinished", error: { code: `${kind}-too-close`, limit: target } } : null;
}

export function checkSet(format: ScoreFormat, set: ScoreSet, matchTiebreak: boolean): SetResult {
  const high = Math.max(set.first, set.second);
  const low = Math.min(set.first, set.second);
  const leader: Side = set.first > set.second ? 1 : 2;
  const hasPoints = set.firstTiebreak !== null || set.secondTiebreak !== null;
  if (matchTiebreak) {
    if (hasPoints) {
      return { state: "impossible", error: { code: "match-tiebreak-has-points" } };
    }
    return race(high, low, "match-tiebreak") ?? { state: "won", winner: leader };
  }

  const games = format.gamesPerSet;
  if (high > games) {
    return { state: "impossible", error: { code: "set-too-long", limit: games } };
  }

  if (high === games && low === games - 1) {
    if (set.firstTiebreak === null || set.secondTiebreak === null) {
      return {
        state: "impossible",
        error: { code: "tiebreak-missing", limit: games },
      };
    }
    const problem = race(Math.max(set.firstTiebreak, set.secondTiebreak), Math.min(set.firstTiebreak, set.secondTiebreak), "tiebreak");
    if (problem) {
      // Unfinished points can't have won the Set.
      return { state: "impossible", error: problem.error };
    }
    return (set.firstTiebreak > set.secondTiebreak ? 1 : 2) === leader
      ? { state: "won", winner: leader }
      : { state: "impossible", error: { code: "tiebreak-lost" } };
  }

  if (high === games - 1 && low === games - 1) {
    if (!hasPoints) {
      return { state: "unfinished", error: { code: "tiebreak-to-play", limit: games } };
    }
    if (set.firstTiebreak === null || set.secondTiebreak === null) {
      return { state: "impossible", error: { code: "tiebreak-half-missing" } };
    }
    // A tiebreak still being played, in a Retirement; a finished one wins the Set.
    return (
      race(Math.max(set.firstTiebreak, set.secondTiebreak), Math.min(set.firstTiebreak, set.secondTiebreak), "tiebreak") ?? {
        state: "impossible",
        error: { code: "tiebreak-finished", limit: games },
      }
    );
  }

  if (hasPoints) {
    return { state: "impossible", error: { code: "tiebreak-not-played", limit: games } };
  }
  if (high === games) {
    return low <= games - 2 ? { state: "won", winner: leader } : { state: "impossible", error: { code: "set-won-by-both", limit: games } };
  }
  return { state: "unfinished", error: { code: "set-unfinished", limit: games } };
}

/** `retirementWinner` is null for a Game played out. */
export function checkScore(format: ScoreFormat, sets: ScoreSet[], retirementWinner: Side | null): ScoreCheck {
  if (sets.length === 0) {
    return { ok: false, field: "sets", error: { code: "no-sets" } };
  }
  if (sets.length > format.setsPerGame) {
    return {
      ok: false,
      field: "sets",
      error: { code: "too-many-sets", limit: format.setsPerGame },
    };
  }

  const toWin = format.setsPerGame === 1 ? 1 : 2;
  const won = [0, 0];
  for (let index = 0; index < sets.length; index++) {
    if (Math.max(...won) === toWin) {
      return { ok: false, field: `sets[${index}]`, error: { code: "game-already-won" } };
    }
    const set = checkSet(format, sets[index], isMatchTiebreak(format, index));
    const lastOfRetirement = retirementWinner !== null && index === sets.length - 1;
    if (set.state === "won") {
      won[set.winner - 1]++;
    } else if (!(set.state === "unfinished" && lastOfRetirement)) {
      return { ok: false, field: `sets[${index}]`, error: set.error };
    }
  }

  const finished = Math.max(...won) === toWin;
  if (retirementWinner !== null) {
    return finished ? { ok: false, field: "sets", error: { code: "not-a-retirement" } } : { ok: true, winner: retirementWinner };
  }
  return finished ? { ok: true, winner: won[0] === toWin ? 1 : 2 } : { ok: false, field: "sets", error: { code: "game-unfinished" } };
}

/** A Set as the app shows it: 6–4, 6–5(4) with the loser's tiebreak points, [10–7] for a Match Tiebreak. */
export function formatSet(
  set: Pick<Schemas["SetScore"], "first" | "second" | "firstTiebreak" | "secondTiebreak" | "matchTiebreak">,
): string {
  const games = `${set.first}–${set.second}`;
  if (set.matchTiebreak) {
    return `[${games}]`;
  }
  if (set.firstTiebreak === null || set.secondTiebreak === null || set.firstTiebreak === undefined || set.secondTiebreak === undefined) {
    return games;
  }
  return `${games}(${Math.min(set.firstTiebreak, set.secondTiebreak)})`;
}

const flipSet = <T extends Pick<Schemas["SetScore"], "first" | "second" | "firstTiebreak" | "secondTiebreak">>(set: T): T => ({
  ...set,
  first: set.second,
  second: set.first,
  firstTiebreak: set.secondTiebreak,
  secondTiebreak: set.firstTiebreak,
});

/** Side 1's games first unless the line names Side 2 first. */
export const formatSets = (sets: Schemas["SetScore"][], side: 1 | 2 = 1): string =>
  sets.map((set) => formatSet(side === 1 ? set : flipSet(set))).join(" ");

/**
 * As it was played: at the tiebreak score the games stay level (5–5) and the
 * points are entered beside them.
 */
export interface SetEntry {
  first: number;
  second: number;
  firstPoints: number;
  secondPoints: number;
}

export const emptySet = (): SetEntry => ({ first: 0, second: 0, firstPoints: 0, secondPoints: 0 });

/**
 * 5–5 as played, or 6–5 either way as it's recorded, which is how a Player
 * stepping up to the final score gets there.
 */
export function atTiebreak(format: ScoreFormat, entry: SetEntry, index: number): boolean {
  const games = format.gamesPerSet;
  const high = Math.max(entry.first, entry.second);
  const low = Math.min(entry.first, entry.second);
  return !isMatchTiebreak(format, index) && low === games - 1 && (high === games - 1 || high === games);
}

/**
 * A finished tiebreak at 5–5 makes the Set 6–5 to its winner; an unfinished one
 * keeps 5–5 and any points so far. At 6–5 the points go as they are, and the
 * rules say whether the tiebreak's winner won the Set.
 */
export function recordedSet(format: ScoreFormat, entry: SetEntry, index: number): ScoreSet {
  if (!atTiebreak(format, entry, index)) {
    return { first: entry.first, second: entry.second, firstTiebreak: null, secondTiebreak: null };
  }
  const { firstPoints, secondPoints } = entry;
  if (firstPoints === 0 && secondPoints === 0) {
    return { first: entry.first, second: entry.second, firstTiebreak: null, secondTiebreak: null };
  }
  if (entry.first !== entry.second) {
    return { first: entry.first, second: entry.second, firstTiebreak: firstPoints, secondTiebreak: secondPoints };
  }
  const finished = race(Math.max(firstPoints, secondPoints), Math.min(firstPoints, secondPoints), "tiebreak") === null;
  const games = format.gamesPerSet;
  return finished
    ? {
        first: firstPoints > secondPoints ? games : games - 1,
        second: firstPoints > secondPoints ? games - 1 : games,
        firstTiebreak: firstPoints,
        secondTiebreak: secondPoints,
      }
    : { first: entry.first, second: entry.second, firstTiebreak: firstPoints, secondTiebreak: secondPoints };
}

const isEmpty = (set: ScoreSet): boolean =>
  set.first === 0 && set.second === 0 && set.firstTiebreak === null && set.secondTiebreak === null;

/** In best of three, the third only at one set all. */
export function shownSets(format: ScoreFormat, entries: SetEntry[]): number {
  if (format.setsPerGame === 1) {
    return 1;
  }
  const winners = [0, 1].map((index) => {
    const result = checkSet(format, recordedSet(format, entries[index], index), false);
    return result.state === "won" ? result.winner : null;
  });
  return winners[0] && winners[1] && winners[0] !== winners[1] ? 3 : 2;
}

export function setsToSend(format: ScoreFormat, entries: SetEntry[]): ScoreSet[] {
  const sets = entries.slice(0, shownSets(format, entries)).map((entry, index) => recordedSet(format, entry, index));
  while (sets.length > 1 && isEmpty(sets[sets.length - 1])) {
    sets.pop();
  }
  return sets;
}

/** At 6–5 with its points included, which `recordedSet` keeps as they are. */
export const entryOf = (set: Pick<Schemas["SetScore"], "first" | "second" | "firstTiebreak" | "secondTiebreak">): SetEntry => ({
  first: set.first,
  second: set.second,
  firstPoints: set.firstTiebreak ?? 0,
  secondPoints: set.secondTiebreak ?? 0,
});
